using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Identity;
using Awc.Blazor.Internal.Prerendering;
using Awc.Blazor.Prerendering;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;

namespace Awc.Blazor.Tests.Components;

internal sealed record CapturedLog(string Category, EventId EventId, LogLevel Level, string Message);

/// <summary>Captures every log entry, at every level, in memory.</summary>
internal sealed class LogCapture : ILoggerProvider
{
    public List<CapturedLog> Entries { get; } = [];

    public ILogger CreateLogger(string categoryName) => new Logger(categoryName, Entries);

    public void Dispose()
    {
    }

    private sealed class Logger(string category, List<CapturedLog> entries) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            lock (entries)
            {
                entries.Add(new CapturedLog(category, eventId, logLevel, formatter(state, exception)));
            }
        }
    }
}

internal static class ComponentTestHost
{
    /// <summary>
    /// Registers the diagnostics port with a fixed environment (standing in for the host
    /// environment AddAwcBlazor reads), a logger factory that captures every entry, and, unless one
    /// is registered, the Browser-only prerender port the Md bases inject.
    /// </summary>
    internal static LogCapture AddAwcTestDiagnostics(this IServiceCollection services, bool development)
    {
        var capture = new LogCapture();
        services.AddSingleton<ILoggerFactory>(new LoggerFactory([capture]));
        services.AddScoped<IAwcEnvironment>(_ => new AwcEnvironment(development));
        services.AddAwcDiagnostics();
        services.AddAwcControlIdentity();
        services.TryAddScoped<IAwcPrerenderer, BrowserOnlyPrerenderer>();
        return capture;
    }
}
