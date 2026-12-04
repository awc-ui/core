using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Awc.Blazor.Internal.Diagnostics;

internal static class AwcDiagnosticsServiceCollectionExtensions
{
    /// <summary>
    /// Registers the logger-backed diagnostics port and, unless one is already registered,
    /// a Production <see cref="IAwcEnvironment"/>. Called by the Library's own setup (Story 1.9),
    /// which registers the host's real environment.
    /// </summary>
    internal static IServiceCollection AddAwcDiagnostics(this IServiceCollection services)
    {
        ArgumentNullException.ThrowIfNull(services);
        services.TryAddScoped<IAwcEnvironment>(static _ => new AwcEnvironment(isDevelopment: false));
        services.TryAddScoped<IAwcDiagnostics, LoggingAwcDiagnostics>();
        return services;
    }
}
