using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace Awc.Blazor.Ssr;

// Requests read the cached worker instance and never start a render.
internal sealed class SsrRendererHealthCheck : IHealthCheck
{
    private SsrWorker? _healthyWorker;

    public SsrRendererHealthCheck() { }

    internal void MarkHealthy(SsrWorker worker) => Volatile.Write(ref _healthyWorker, worker);

    internal void MarkUnavailable() => Volatile.Write(ref _healthyWorker, null);

    public Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default)
    {
        var worker = Volatile.Read(ref _healthyWorker);
        return Task.FromResult(worker is not null && !worker.Exited.IsCompleted
            ? HealthCheckResult.Healthy("The SSR renderer passed its synthetic render.")
            : new HealthCheckResult(context.Registration.FailureStatus, "The SSR renderer is unavailable or has not passed its synthetic render."));
    }
}
