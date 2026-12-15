using System.Collections.Concurrent;
using System.Diagnostics.Metrics;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using Awc.Blazor.Components;
using Awc.Blazor.Prerendering;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Awc.Blazor.Ssr.Tests;

public sealed class SsrRequestAbortTests
{
    [Theory]
    [InlineData(false, true)]
    [InlineData(true, true)]
    [InlineData(true, false)]
    public async Task ActiveNodeRenderIsCancelledByDisconnectOrExplicitToken(bool passExplicitToken, bool disconnect)
    {
        if (OperatingSystem.IsWindows())
        {
            Assert.Skip("The controlled worker uses an executable Unix wrapper for the configured Node path.");
            return;
        }

        using var budget = CancellationTokenSource.CreateLinkedTokenSource(TestContext.Current.CancellationToken);
        budget.CancelAfter(TimeSpan.FromSeconds(15));
        var cancellation = budget.Token;
        using var explicitCancellation = new CancellationTokenSource();
        var directory = Directory.CreateTempSubdirectory("awc-ssr-http-abort-");
        try
        {
            var entered = Path.Combine(directory.FullName, "entered");
            var wrapper = await WriteControlledWorker(directory.FullName, entered, cancellation);
            var builder = WebApplication.CreateBuilder();
            builder.WebHost.UseUrls("http://127.0.0.1:0");
            builder.Services.AddAwcBlazorSsr(options => options.NodePath = wrapper,
                options => options.ServerRenderCeiling = TimeSpan.FromSeconds(30));

            await using var app = builder.Build();
            var aborted = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            var finished = new TaskCompletionSource<AwcPrerenderResult>(TaskCreationOptions.RunContinuationsAsynchronously);
            app.MapGet("/render", async (HttpContext context, IAwcPrerenderer port) =>
            {
                using var registration = context.RequestAborted.Register(() => aborted.TrySetResult());
                var result = await port.RenderAsync(new MdTextFieldPrerenderRequest { Value = "stall" },
                    passExplicitToken ? explicitCancellation.Token : CancellationToken.None);
                finished.TrySetResult(result);
                return result.Html;
            });

            var outcome = new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
            using var listener = ObserveRenderOutcomes(app, (_, value) => outcome.TrySetResult(value));

            await app.StartAsync(cancellation);
            try
            {
                await using var scope = app.Services.CreateAsyncScope();
                var port = scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>();
                var ready = new MdTextFieldPrerenderRequest();
                while ((await port.RenderAsync(ready, cancellation)).Kind != AwcPrerenderResultKind.Host)
                    await Task.Delay(20, cancellation);

                listener.Start();
                using var client = new TcpClient();
                var address = new Uri(app.Urls.Single());
                await client.ConnectAsync(IPAddress.Loopback, address.Port, cancellation);
                await client.GetStream().WriteAsync("GET /render HTTP/1.1\r\nHost: localhost\r\n\r\n"u8.ToArray(), cancellation);
                while (!File.Exists(entered))
                    await Task.Delay(20, cancellation);
                Assert.False(finished.Task.IsCompleted);

                if (disconnect)
                {
                    client.LingerState = new LingerOption(true, 0);
                    client.Close();
                    await aborted.Task.WaitAsync(TimeSpan.FromSeconds(4), cancellation);
                    Assert.False(explicitCancellation.IsCancellationRequested);
                }
                else
                {
                    await explicitCancellation.CancelAsync();
                }

                var result = await finished.Task.WaitAsync(TimeSpan.FromSeconds(4), cancellation);
                Assert.Equal("Cancelled", await outcome.Task.WaitAsync(cancellation));
                Assert.Equal(AwcPrerenderResultKind.Placeholder, result.Kind);
                if (!disconnect)
                    Assert.False(aborted.Task.IsCompleted);
            }
            finally
            {
                using var stop = new CancellationTokenSource(TimeSpan.FromSeconds(3));
                await app.StopAsync(stop.Token);
            }
        }
        finally
        {
            directory.Delete(recursive: true);
        }
    }

    [Fact]
    public async Task LiveHttpRequestRetainsBrowserFallbackAndHostAccessorWhenNodeIsUnavailable()
    {
        var cancellation = TestContext.Current.CancellationToken;
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        var accessor = new HttpContextAccessor();
        builder.Services.AddSingleton<IHttpContextAccessor>(accessor);
        builder.Services.AddAwcBlazorSsr(options =>
            options.NodePath = Path.Combine(Path.GetTempPath(), Guid.NewGuid().ToString("N"), "node"));

        await using var app = builder.Build();
        Assert.Same(accessor, Assert.Single(app.Services.GetServices<IHttpContextAccessor>()));
        app.MapGet("/render", async (IAwcPrerenderer port) =>
        {
            var result = await port.RenderAsync(new MdTextFieldPrerenderRequest { Label = "Degraded <field>" });
            return Results.Text(result.Html, "text/html", statusCode: StatusCodes.Status503ServiceUnavailable);
        });
        await app.StartAsync(cancellation);
        try
        {
            using var client = new HttpClient { BaseAddress = new Uri(app.Urls.Single()) };
            using var response = await client.GetAsync("/render", cancellation);
            Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
            var html = await response.Content.ReadAsStringAsync(cancellation);
            Assert.Contains("Degraded &lt;field&gt;", html);
            Assert.DoesNotContain("shadowrootmode", html);
        }
        finally
        {
            await app.StopAsync(cancellation);
        }
    }

    [Theory]
    [InlineData("malformed", "Malformed")]
    [InlineData("internal", "Internal")]
    [InlineData("unavailable", "Unavailable")]
    [InlineData("timeout", "Timeout")]
    [InlineData("overloaded", "Overloaded")]
    public async Task TypedWorkerFailureReturnsBrowserPlaceholderAndSanitizedDiagnostic(string scenario, string expectedOutcome)
    {
        if (OperatingSystem.IsWindows() && scenario != "unavailable")
        {
            Assert.Skip("The controlled worker uses an executable Unix wrapper for the configured Node path.");
            return;
        }

        using var budget = CancellationTokenSource.CreateLinkedTokenSource(TestContext.Current.CancellationToken);
        budget.CancelAfter(TimeSpan.FromSeconds(15));
        var cancellation = budget.Token;
        var directory = Directory.CreateTempSubdirectory("awc-ssr-http-failure-");
        try
        {
            var entered = Path.Combine(directory.FullName, "entered");
            var unavailable = scenario == "unavailable";
            var overload = scenario == "overloaded";
            var nodePath = unavailable
                ? Path.Combine(directory.FullName, "missing-node")
                : await WriteControlledWorker(directory.FullName, entered, cancellation);
            using var log = new RenderFailureLog();
            var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = Environments.Production });
            builder.WebHost.UseUrls("http://127.0.0.1:0");
            builder.Logging.AddFilter("Awc.Blazor.Ssr.SsrSupervisor", LogLevel.Debug);
            builder.Logging.AddProvider(log);
            builder.Services.AddRazorComponents();
            builder.Services.AddAwcBlazorSsr(options =>
            {
                options.NodePath = nodePath;
                if (overload)
                    options.QueueCapacity = 1;
            }, options =>
            {
                if (scenario == "timeout")
                    options.ServerRenderCeiling = TimeSpan.FromSeconds(1);
                else if (overload)
                    options.ServerRenderCeiling = TimeSpan.FromSeconds(30);
            });
            builder.Services.AddHealthChecks().AddAwcSsrReadiness();

            await using var app = builder.Build();
            app.MapGet("/render", () => new RazorComponentResult<MdTextField>(
                new { Label = $"Private <{scenario}>", Value = "Private <draft> & data" }));
            var outcomes = new ConcurrentQueue<(long Count, string Outcome)>();
            using var listener = ObserveRenderOutcomes(app, (count, outcome) => outcomes.Enqueue((count, outcome)));
            using var pressure = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
            await using var pressureScope = app.Services.CreateAsyncScope();
            var primingRenders = new List<Task<AwcPrerenderResult>>(2);
            await app.StartAsync(cancellation);
            try
            {
                if (unavailable)
                {
                    // Wait for a real failed launch and for the supervisor's meter to be initialized.
                    await log.WorkerUnavailable.Task.WaitAsync(cancellation);
                }
                else
                {
                    // Readiness uses a synthetic exchange and emits no user render outcome.
                    var health = app.Services.GetRequiredService<HealthCheckService>();
                    while ((await health.CheckHealthAsync(cancellationToken: cancellation)).Status != HealthStatus.Healthy)
                        await Task.Delay(20, cancellation);
                }

                if (overload)
                {
                    var port = pressureScope.ServiceProvider.GetRequiredService<IAwcPrerenderer>();
                    var active = port.RenderAsync(new MdTextFieldPrerenderRequest { Value = "stall" }, pressure.Token).AsTask();
                    primingRenders.Add(active);
                    while (!File.Exists(entered))
                        await Task.Delay(20, cancellation);

                    // Admission happens synchronously before the port returns the pending task.
                    var queued = port.RenderAsync(new MdTextFieldPrerenderRequest { Value = "queued" }, pressure.Token).AsTask();
                    primingRenders.Add(queued);
                    Assert.False(active.IsCompleted);
                    Assert.False(queued.IsCompleted);
                }

                listener.Start();
                using var client = new HttpClient { BaseAddress = new Uri(app.Urls.Single()) };
                using var response = await client.GetAsync("/render", cancellation);
                Assert.Equal(HttpStatusCode.OK, response.StatusCode);
                Assert.Equal("text/html", response.Content.Headers.ContentType?.MediaType);
                var html = await response.Content.ReadAsStringAsync(cancellation);
                Assert.Contains("<awc-shell", html);
                Assert.Contains("data-awc-browser-placeholder=\"awc-text-field\"", html);
                Assert.Contains($">Private &lt;{scenario}&gt;</span>", html);
                Assert.Contains(">Private &lt;draft&gt; &amp; data</span>", html);
                Assert.DoesNotContain("shadowrootmode", html);
                if (scenario == "timeout")
                    Assert.True(File.Exists(entered), "The worker must receive the request before the SSR deadline.");

                Assert.Equal((1L, expectedOutcome), Assert.Single(outcomes));
                var diagnostic = await log.Seen.Task.WaitAsync(cancellation);
                Assert.Equal(LogLevel.Debug, diagnostic.Level);
                Assert.Equal($"AWC3005: The Node SSR render ended with {expectedOutcome}.", diagnostic.Message);
                Assert.Null(diagnostic.Exception);
            }
            finally
            {
                using var stop = new CancellationTokenSource(TimeSpan.FromSeconds(3));
                try
                {
                    await pressure.CancelAsync();
                    await Task.WhenAll(primingRenders).WaitAsync(stop.Token);
                }
                finally
                {
                    await app.StopAsync(stop.Token);
                }
            }
        }
        finally
        {
            directory.Delete(recursive: true);
        }
    }

    private static MeterListener ObserveRenderOutcomes(WebApplication app, Action<long, string> observe)
    {
        var supervisor = app.Services.GetServices<IHostedService>()
            .Single(service => service.GetType().Name == "SsrSupervisor");
        var meter = Assert.IsType<Meter>(supervisor.GetType()
            .GetField("_meter", BindingFlags.Instance | BindingFlags.NonPublic)!.GetValue(supervisor));
        var listener = new MeterListener();
        listener.InstrumentPublished = (instrument, target) =>
        {
            if (ReferenceEquals(instrument.Meter, meter) && instrument.Name == "awc.ssr.renders")
                target.EnableMeasurementEvents(instrument);
        };
        listener.SetMeasurementEventCallback<long>((_, count, tags, _) =>
        {
            foreach (var tag in tags)
                if (tag.Key == "outcome" && tag.Value is string outcome)
                    observe(count, outcome);
        });
        return listener;
    }

    private sealed class RenderFailureLog : ILoggerProvider, ILogger
    {
        internal TaskCompletionSource<(LogLevel Level, string Message, Exception? Exception)> Seen { get; } =
            new(TaskCreationOptions.RunContinuationsAsynchronously);

        internal TaskCompletionSource WorkerUnavailable { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public ILogger CreateLogger(string categoryName) => this;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => logLevel is LogLevel.Debug or LogLevel.Warning;
        public void Dispose() { }

        public void Log<TState>(LogLevel level, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            var message = formatter(state, exception);
            if (message.StartsWith("AWC3005:", StringComparison.Ordinal))
                Seen.TrySetResult((level, message, exception));
            else if (message.StartsWith("AWC3003:", StringComparison.Ordinal))
                WorkerUnavailable.TrySetResult();
        }
    }

    private static async Task<string> WriteControlledWorker(string directory, string entered, CancellationToken cancellation)
    {
        var fixture = Path.Combine(directory, "worker.mjs");
        await File.WriteAllTextAsync(fixture, """
            import { readFile, writeFile } from 'node:fs/promises';
            import { pathToFileURL } from 'node:url';
            const worker = pathToFileURL(process.argv[2]);
            const { readFrames, writeFrame } = await import(new URL('framing.mjs', worker));
            const manifest = JSON.parse(await readFile(new URL('core-package.json', worker), 'utf8'));
            const send = (message) => writeFrame(process.stdout, JSON.stringify(message));
            await send({ type: 'hello', protocol: 1, nodeVersion: process.versions.node, coreVersion: manifest.version });
            for await (const frame of readFrames(process.stdin, 64 * 1024)) {
              const { id, request } = JSON.parse(frame);
              if (request.props.value === 'stall' || request.props.label === 'Private <timeout>') {
                await writeFile(process.argv[3], '');
                await new Promise(resolve => setTimeout(resolve, 60_000));
              }
              if (request.props.label === 'Private <malformed>' || request.props.label === 'Private <internal>') {
                const outcome = request.props.label === 'Private <malformed>' ? 'malformed' : 'internal';
                await send({ type: 'result', id, outcome });
                continue;
              }
              await send({ type: 'result', id, outcome: 'host',
                html: '<awc-text-field><template shadowrootmode="open"></template></awc-text-field>' });
            }
            """, cancellation);

        var wrapper = Path.Combine(directory, "node-wrapper");
        var node = Environment.GetEnvironmentVariable("AWC_SSR_TEST_NODE") ?? "node";
        await File.WriteAllTextAsync(wrapper,
            $"#!/bin/sh\nexec {ShellArgument(node)} {ShellArgument(fixture)} \"$@\" {ShellArgument(entered)}\n", cancellation);
        if (!OperatingSystem.IsWindows())
            File.SetUnixFileMode(wrapper, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
        return wrapper;
    }

    private static string ShellArgument(string value) => "'" + value.Replace("'", "'\"'\"'") + "'";
}
