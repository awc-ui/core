using System.Diagnostics;
using System.Diagnostics.Metrics;
using BenchmarkHost;
using Microsoft.AspNetCore.ResponseCompression;

var builder = WebApplication.CreateBuilder(args);
var ssr = builder.Configuration.GetValue<bool>("BenchmarkSsr");
if (ssr)
    builder.Services.AddAwcBlazorSsr(options => options.NodePath = builder.Configuration["BenchmarkNodePath"]);
else
    builder.Services.AddAwcBlazor();
builder.Services.AddRazorComponents().AddInteractiveServerComponents();
builder.Services.AddResponseCompression(options => options.Providers.Add<GzipCompressionProvider>());
var app = builder.Build();
using var metrics = new BenchmarkMetrics(ssr);
app.UseResponseCompression();
app.UseAntiforgery();
app.Use(async (context, next) =>
{
    var start = Stopwatch.GetTimestamp();
    context.Response.OnStarting(() =>
    {
        context.Response.Headers["Server-Timing"] = FormattableString.Invariant($"response;dur={Stopwatch.GetElapsedTime(start).TotalMilliseconds:F2}");
        return Task.CompletedTask;
    });
    await next(context);
});
app.MapGet("/benchmarks/health", () => new { ssr, runtime = Environment.Version.ToString() });
app.MapGet("/benchmarks/metrics", () => metrics.Take());
app.MapStaticAssets();
app.MapRazorComponents<BenchmarkApp>().AddInteractiveServerRenderMode();
app.Run();

internal sealed class BenchmarkMetrics : IDisposable
{
    private readonly MeterListener _listener = new();
    private readonly object _gate = new();
    private readonly List<(double Time, string Outcome)> _renders = [];
    private readonly List<double> _queueWaits = [];
    private readonly List<double> _exchangeDurations = [];
    private long _peak;
    private int _queueSamples;
    private readonly Timer? _queueSampler;
    private readonly object _observationGate = new();
    private bool _disposed;
    private const int QueueSamplingIntervalMs = 5;

    public BenchmarkMetrics(bool sampleQueue)
    {
        _listener.InstrumentPublished = (instrument, listener) =>
        {
            if (instrument.Meter.Name == "Awc.Blazor.Ssr" &&
                instrument.Name is "awc.ssr.duration" or "awc.ssr.queue" or "awc.ssr.queue.residence" or "awc.ssr.exchange.duration")
                listener.EnableMeasurementEvents(instrument);
        };
        _listener.SetMeasurementEventCallback<double>((instrument, measure, tags, _) =>
        {
            string? outcome = null;
            foreach (var tag in tags)
                if (tag.Key == "outcome") outcome = tag.Value as string;
            lock (_gate)
            {
                switch (instrument.Name)
                {
                    case "awc.ssr.duration":
                        _renders.Add((measure, outcome ?? "unknown"));
                        break;
                    case "awc.ssr.queue.residence" when outcome == "Host":
                        _queueWaits.Add(measure);
                        break;
                    case "awc.ssr.exchange.duration" when outcome == "Host":
                        _exchangeDurations.Add(measure);
                        break;
                }
            }
        });
        _listener.SetMeasurementEventCallback<long>((_, measure, _, _) =>
        {
            lock (_gate)
            {
                _peak = Math.Max(_peak, measure);
                _queueSamples++;
            }
        });
        _listener.Start();
        if (sampleQueue)
            _queueSampler = new Timer(_ => SampleQueue(), null, 0, QueueSamplingIntervalMs);
    }

    private void SampleQueue()
    {
        if (!Monitor.TryEnter(_observationGate)) return;
        try
        {
            if (!_disposed) _listener.RecordObservableInstruments();
        }
        finally
        {
            Monitor.Exit(_observationGate);
        }
    }

    public object Take()
    {
        lock (_gate)
        {
            var result = new
            {
                queuePeak = _peak,
                queueSamples = _queueSamples,
                queueSamplingIntervalMs = QueueSamplingIntervalMs,
                queueWaitMs = _queueWaits.ToArray(),
                workerExchangeMs = _exchangeDurations.ToArray(),
                samples = _renders.Select(sample => new { durationMs = sample.Time, outcome = sample.Outcome }).ToArray()
            };
            _renders.Clear();
            _queueWaits.Clear();
            _exchangeDurations.Clear();
            _peak = 0;
            _queueSamples = 0;
            return result;
        }
    }

    public void Dispose()
    {
        _queueSampler?.Dispose();
        lock (_observationGate)
        {
            if (_disposed) return;
            _disposed = true;
            _listener.Dispose();
        }
    }
}
