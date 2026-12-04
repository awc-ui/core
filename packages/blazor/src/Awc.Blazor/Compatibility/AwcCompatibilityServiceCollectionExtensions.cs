using Awc.Blazor.Internal.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;

namespace Awc.Blazor.Internal.Compatibility;

internal static class AwcCompatibilityServiceCollectionExtensions
{
    /// <summary>
    /// Registers the Compatibility-set startup check (AD-10, FR-50): options start-up validation,
    /// which the generic host runs before hosted services and the server start. Also registers
    /// the diagnostics port. Keeps an existing version-file source. Called by the Library's
    /// own setup (Story 1.9); calling it again changes nothing.
    /// </summary>
    internal static IServiceCollection AddAwcCompatibility(this IServiceCollection services)
    {
        ArgumentNullException.ThrowIfNull(services);
        services.AddAwcDiagnostics();
        services.TryAddSingleton<IAwcVersionFileSource, EmbeddedAwcVersionFileSource>();
        if (services.Any(static descriptor => descriptor.ServiceType == typeof(IValidateOptions<AwcCompatibilityStartup>)))
        {
            return services;
        }

        services.AddSingleton<IValidateOptions<AwcCompatibilityStartup>, AwcCompatibilityStartupValidator>();
        services.AddOptions<AwcCompatibilityStartup>().ValidateOnStart();
        return services;
    }
}
