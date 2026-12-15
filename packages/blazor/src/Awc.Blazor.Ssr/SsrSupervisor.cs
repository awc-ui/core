using System.Diagnostics;
using System.Diagnostics.Metrics;
using System.Text.Json;
using System.Threading.Channels;
using Awc.Blazor.Components;
using Awc.Blazor.Prerendering;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Awc.Blazor.Ssr;

internal sealed class SsrSupervisor(
    IOptions<AwcSsrOptions> options,
    IOptions<AwcBlazorOptions> blazorOptions,
    IServiceScopeFactory scopes,
    ILogger<SsrSupervisor> logger,
    SsrRendererHealthCheck? readiness = null) : BackgroundService
{
    private static readonly TimeSpan ProbeInterval = TimeSpan.FromSeconds(5);
    private static readonly TimeSpan MaximumProbeTime = TimeSpan.FromSeconds(2);
    private static readonly TextProps Probe = new("AWC SSR readiness", "", "", false, false, "", "filled");

    private sealed class Work(long id, byte[] payload, CancellationToken deadline, CancellationToken caller)
    {
        internal long Id { get; } = id;
        internal byte[] Payload { get; } = payload;
        internal CancellationToken Deadline { get; } = deadline;
        internal SsrOutcome CancellationOutcome => SsrSupervisor.CancellationOutcome(caller);
        internal TaskCompletionSource<SsrReply> Result { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        internal LinkedListNode<Work>? Node;
        internal long EnqueuedAt;
    }

    private readonly object _gate = new();
    private readonly LinkedList<Work> _queue = new();
    private readonly SemaphoreSlim _wake = new(0, 1);
    private enum DiagnosticKind { UnsuccessfulRender, WorkerRestart, WorkerStderr }
    private readonly record struct Diagnostic(DiagnosticKind Kind, SsrOutcome Outcome = default, int DelayMs = 0);

    private readonly Meter _meter = new("Awc.Blazor.Ssr");
    private readonly Channel<Diagnostic> _workerDiagnostics = Channel.CreateBounded<Diagnostic>(
        new BoundedChannelOptions(64)
        {
            SingleReader = true,
            FullMode = BoundedChannelFullMode.DropWrite,
            AllowSynchronousContinuations = false,
        });
    private Counter<long>? _outcomes;
    private Histogram<double>? _duration;
    private Histogram<double>? _queueResidence;
    private Histogram<double>? _workerExchange;
    private SsrWorker? _readyWorker;
    private int _admitted;
    private bool _stopped;
    private long _nextId;

    internal ValueTask<SsrReply> RenderAsync(TextProps props, CancellationToken cancellationToken) =>
        RenderAsync(props, SsrProtocol.Encode, cancellationToken);

    internal ValueTask<SsrReply> RenderAsync(CheckboxProps props, CancellationToken cancellationToken) =>
        RenderAsync(props, SsrProtocol.Encode, cancellationToken);

    internal ValueTask<SsrReply> RenderAsync(SelectProps props, CancellationToken cancellationToken) =>
        RenderAsync(props, SsrProtocol.Encode, cancellationToken);

    internal ValueTask<SsrReply> RenderAsync(ButtonProps props, CancellationToken cancellationToken) =>
        RenderAsync(props, SsrProtocol.Encode, cancellationToken);

    internal ValueTask<SsrReply> RenderAsync(CatalogProps props, CancellationToken cancellationToken) =>
        RenderAsync(props with { LoadingText = blazorOptions.Value.Strings.Slow }, SsrProtocol.Encode, cancellationToken);

    private ValueTask<SsrReply> RenderAsync<T>(T props, Func<long, T, byte[]> encode, CancellationToken cancellationToken)
        where T : ISsrProps
    {
        if (cancellationToken.IsCancellationRequested)
            return ValueTask.FromResult(new SsrReply(SsrOutcome.Cancelled));

        // Cap every string before admitting it for serialization.
        if (!props.Fits)
            return ValueTask.FromResult(new SsrReply(SsrOutcome.TooLarge));

        return AdmitAndRenderAsync(props, encode, cancellationToken);
    }

    private async ValueTask<SsrReply> AdmitAndRenderAsync<T>(
        T request, Func<long, T, byte[]> encode, CancellationToken cancellationToken)
    {
        SsrWorker worker;
        lock (_gate)
        {
            if (_readyWorker is not { } current || _stopped)
                return new(SsrOutcome.Unavailable);
            if (_admitted >= options.Value.QueueCapacity)
                return new(SsrOutcome.Overloaded);

            worker = current;
            // Both serialization and queued work use the same capacity. The
            // single in-flight exchange releases its slot when it leaves the queue.
            _admitted++;
        }

        CancellationTokenSource? deadline = null;
        var reserved = true;
        try
        {
            deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            deadline.CancelAfter(blazorOptions.Value.ServerRenderCeiling);
            if (deadline.IsCancellationRequested)
                return new(CancellationOutcome(cancellationToken));

            var id = Interlocked.Increment(ref _nextId);
            var payload = encode(id, request);
            if (deadline.IsCancellationRequested)
                return new(CancellationOutcome(cancellationToken));
            if (payload.Length > SsrProtocol.RequestLimit)
                return new(SsrOutcome.TooLarge);

            var work = new Work(id, payload, deadline.Token, cancellationToken);
            lock (_gate)
            {
                if (!ReferenceEquals(_readyWorker, worker) || _stopped)
                    return new(SsrOutcome.Unavailable);
                if (deadline.IsCancellationRequested)
                    return new(CancellationOutcome(cancellationToken));

                work.EnqueuedAt = Stopwatch.GetTimestamp();
                work.Node = _queue.AddLast(work);
                reserved = false;
                if (_wake.CurrentCount == 0)
                    _wake.Release();
            }

            using var registration = deadline.Token.Register(() => Cancel(work));
            return await work.Result.Task;
        }
        finally
        {
            if (reserved)
            {
                lock (_gate)
                    _admitted--;
            }
            deadline?.Dispose();
        }
    }

    private static SsrOutcome CancellationOutcome(CancellationToken caller) =>
        caller.IsCancellationRequested ? SsrOutcome.Cancelled : SsrOutcome.Timeout;

    internal void Record(SsrOutcome outcome, long started)
    {
        var tag = new KeyValuePair<string, object?>("outcome", outcome.ToString());
        try
        {
            _outcomes?.Add(1, tag);
        }
        catch (Exception) { /* Optional telemetry cannot discard a completed render. */ }

        RecordTiming(_duration, Stopwatch.GetElapsedTime(started), tag);

        if (outcome != SsrOutcome.Host)
            _workerDiagnostics.Writer.TryWrite(new(DiagnosticKind.UnsuccessfulRender, outcome));
    }

    private async Task ReportWorkerDiagnosticsAsync(CancellationToken stoppingToken)
    {
        try
        {
            await foreach (var diagnostic in _workerDiagnostics.Reader.ReadAllAsync(stoppingToken))
            {
                try
                {
                    switch (diagnostic.Kind)
                    {
                        case DiagnosticKind.UnsuccessfulRender:
                            logger.LogDebug("AWC3005: The Node SSR render ended with {outcome}.", diagnostic.Outcome);
                            break;
                        case DiagnosticKind.WorkerRestart:
                            logger.LogWarning("AWC3003: The Node SSR worker is unavailable. Restarting in {delayMs} ms.", diagnostic.DelayMs);
                            break;
                        case DiagnosticKind.WorkerStderr:
                            logger.LogWarning("AWC3004: The Node SSR worker emitted diagnostic output.");
                            break;
                    }
                }
                catch (Exception) { /* A host logger cannot interrupt rendering. */ }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { }
    }

    private long QueueDepth()
    {
        lock (_gate)
            return _queue.Count;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // The application can provide a synchronous logger. Keep it off the request path.
        _ = Task.Run(() => ReportWorkerDiagnosticsAsync(stoppingToken), CancellationToken.None);
        _outcomes = _meter.CreateCounter<long>("awc.ssr.renders");
        _duration = _meter.CreateHistogram<double>("awc.ssr.duration", "ms");
        _queueResidence = _meter.CreateHistogram<double>("awc.ssr.queue.residence", "ms");
        _workerExchange = _meter.CreateHistogram<double>("awc.ssr.exchange.duration", "ms");
        _meter.CreateObservableGauge("awc.ssr.queue", QueueDepth, description: "Number of SSR renders waiting for the worker.");
        try
        {
            using (var scope = scopes.CreateScope())
            {
                if (scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>() is not SsrPrerenderer)
                {
                    logger.LogWarning("AWC3001: The configured SSR provider is not the active prerenderer.");
                    return;
                }
            }

            var expectedCore = ReadExpectedCore();
            if (expectedCore is null)
            {
                LogStartupValidationFailure("the Library Core version");
                return;
            }

            var delayMs = 250;
            while (!stoppingToken.IsCancellationRequested)
            {
                var started = Stopwatch.GetTimestamp();
                try
                {
                    await using var worker = SsrWorker.Start(options.Value,
                        () => _workerDiagnostics.Writer.TryWrite(new(DiagnosticKind.WorkerStderr)));
                    try
                    {
                        using (var startup = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken))
                        {
                            startup.CancelAfter(options.Value.StartupTimeout);
                            await SsrProtocol.ReadHelloAsync(worker.Output, expectedCore, startup.Token);
                        }

                        var passed = readiness is null || await ProbeAsync(worker, stoppingToken);
                        if (passed)
                        {
                            lock (_gate)
                            {
                                if (_stopped)
                                    return;
                                _readyWorker = worker;
                                readiness?.MarkHealthy(worker);
                            }

                            await ServeAsync(worker, stoppingToken);
                        }
                    }
                    finally
                    {
                        SetUnavailable();
                    }
                }
                catch (SsrCompatibilityException error)
                {
                    LogStartupValidationFailure($"the Node worker's {error.Member}");
                    return;
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    return;
                }
                catch (Exception)
                {
                    // Failure details from processes and JSON are intentionally not logged.
                }

                if (!stoppingToken.IsCancellationRequested)
                {
                    if (Stopwatch.GetElapsedTime(started) >= TimeSpan.FromSeconds(30))
                        delayMs = 250;
                    _workerDiagnostics.Writer.TryWrite(new(DiagnosticKind.WorkerRestart, DelayMs: delayMs));
                    await Task.Delay(delayMs, stoppingToken);
                    delayMs = Math.Min(delayMs * 2, 30_000);
                }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { }
        catch (Exception)
        {
            LogStartupValidationFailure("the supervisor configuration");
        }
        finally
        {
            _workerDiagnostics.Writer.TryComplete();
            SetUnavailable();
        }
    }

    private void LogStartupValidationFailure(string member) =>
        logger.LogError("AWC3002: SSR is disabled because {member} could not be validated.", member);

    private async Task<bool> ProbeAsync(SsrWorker worker, CancellationToken stoppingToken)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
        var renderCeiling = blazorOptions.Value.ServerRenderCeiling;
        timeout.CancelAfter(renderCeiling < MaximumProbeTime ? renderCeiling : MaximumProbeTime);
        var id = Interlocked.Increment(ref _nextId);
        var reply = await ExchangeAsync(worker, id, SsrProtocol.Encode(id, Probe), timeout.Token);
        return reply is { Outcome: SsrOutcome.Host, Html: { } html } &&
            html.StartsWith("<awc-text-field", StringComparison.Ordinal) &&
            html.Contains("shadowrootmode=\"open\"", StringComparison.Ordinal);
    }

    private static async Task<SsrReply> ExchangeAsync(SsrWorker worker, long id, byte[] payload, CancellationToken cancellationToken)
    {
        await SsrProtocol.WriteAsync(worker.Input, payload, cancellationToken);
        return await SsrProtocol.ReadReplyAsync(worker.Output, id, cancellationToken);
    }

    private async Task ServeAsync(SsrWorker worker, CancellationToken stoppingToken)
    {
        var lastProbe = Stopwatch.GetTimestamp();
        while (!stoppingToken.IsCancellationRequested && !worker.Exited.IsCompleted)
        {
            // Probe between exchanges even when the user queue is full. The
            // probe neither enters that queue nor consumes an admission slot.
            if (readiness is not null && Stopwatch.GetElapsedTime(lastProbe) >= ProbeInterval)
            {
                if (!await ProbeAsync(worker, stoppingToken))
                    return;
                lock (_gate)
                {
                    if (_stopped)
                        return;
                    readiness.MarkHealthy(worker);
                }
                lastProbe = Stopwatch.GetTimestamp();
            }

            Work? work;
            long dequeuedAt;
            lock (_gate)
            {
                work = _queue.First?.Value;
                dequeuedAt = Stopwatch.GetTimestamp();
                if (work is not null)
                    Remove(work);
            }

            if (work is null)
            {
                using var idle = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
                var delay = readiness is null ? Timeout.InfiniteTimeSpan : ProbeInterval - Stopwatch.GetElapsedTime(lastProbe);
                if (readiness is not null && delay <= TimeSpan.Zero)
                    continue;
                var wake = _wake.WaitAsync(delay, idle.Token);
                if (await Task.WhenAny(wake, worker.Exited) == worker.Exited)
                {
                    await idle.CancelAsync();
                    return;
                }
                await wake;
                continue;
            }

            if (work.Deadline.IsCancellationRequested)
            {
                work.Result.TrySetResult(new(work.CancellationOutcome));
                continue;
            }

            using var exchange = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken, work.Deadline);
            var exchangeStarted = Stopwatch.GetTimestamp();
            SsrReply reply;
            try
            {
                reply = await ExchangeAsync(worker, work.Id, work.Payload, exchange.Token);
            }
            catch (OperationCanceledException) when (exchange.IsCancellationRequested)
            {
                work.Result.TrySetResult(new(work.Deadline.IsCancellationRequested
                    ? work.CancellationOutcome : SsrOutcome.Unavailable));
                // The next frame could be a partial or late response. Retire the pipe.
                return;
            }
            catch (IOException)
            {
                work.Result.TrySetResult(new(SsrOutcome.Unavailable));
                return;
            }
            catch (Exception)
            {
                work.Result.TrySetResult(new(SsrOutcome.Internal));
                return;
            }

            var exchangeFinished = Stopwatch.GetTimestamp();
            if (!work.Result.TrySetResult(reply))
                continue;

            var outcome = new KeyValuePair<string, object?>("outcome", reply.Outcome.ToString());
            RecordTiming(_queueResidence, Stopwatch.GetElapsedTime(work.EnqueuedAt, dequeuedAt), outcome);
            RecordTiming(_workerExchange, Stopwatch.GetElapsedTime(exchangeStarted, exchangeFinished), outcome);
        }
    }

    private static void RecordTiming(Histogram<double>? histogram, TimeSpan elapsed, KeyValuePair<string, object?> outcome)
    {
        // Listener callbacks are host code. Publish timing only after the
        // request's result won, outside the exception boundary for the pipe.
        try
        {
            histogram?.Record(elapsed.TotalMilliseconds, outcome);
        }
        catch (Exception) { /* Optional telemetry cannot retire the worker. */ }
    }

    private void Cancel(Work work)
    {
        lock (_gate)
        {
            Remove(work);
            work.Result.TrySetResult(new(work.CancellationOutcome));
        }
    }

    private void Remove(Work work)
    {
        if (work.Node is not { } node)
            return;

        _queue.Remove(node);
        work.Node = null;
        _admitted--;
    }

    private void SetUnavailable()
    {
        lock (_gate)
        {
            _readyWorker = null;
            readiness?.MarkUnavailable();
            while (_queue.First is { Value: var work })
            {
                Remove(work);
                work.Result.TrySetResult(new(SsrOutcome.Unavailable));
            }
        }
    }

    public override async Task StopAsync(CancellationToken cancellationToken)
    {
        lock (_gate)
        {
            _stopped = true;
            SetUnavailable();
        }
        await base.StopAsync(cancellationToken);
    }

    public override void Dispose()
    {
        base.Dispose();
        _meter.Dispose();
    }

    private static string? ReadExpectedCore()
    {
        using var stream = typeof(IAwcPrerenderer).Assembly.GetManifestResourceStream("Awc.Blazor.awc-version.json");
        if (stream is null || stream.Length is 0 or > 1024)
            return null;
        using var json = JsonDocument.Parse(stream);
        return json.RootElement.ValueKind == JsonValueKind.Object ? SsrProtocol.ReadString(json.RootElement, "core") : null;
    }
}
