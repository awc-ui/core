using Awc.Blazor.Components;
using Awc.Blazor.Internal.Identity;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Compatibility;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Prerendering;
using Awc.Blazor.Prerendering;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;

namespace Microsoft.Extensions.DependencyInjection;

/// <summary>Registers Awc.Blazor in an app's services (FR-3).</summary>
public static class AwcBlazorServiceCollectionExtensions
{
    /// <summary>
    /// Registers the Library's services: its options, the host environment as the Library reads it,
    /// the diagnostics port, scoped Control identity, the Compatibility-set startup check, scoped browser module access, and the Browser-only prerender port.
    /// Call it once in each project that renders Md components (the server and, for WebAssembly or
    /// Auto, the client).
    /// </summary>
    /// <remarks>
    /// <para>
    /// It only configures options and adds services; it never configures authentication, Data
    /// Protection, the environment, the transport, a Content Security Policy, or middleware (FR-5).
    /// Every service is added only when none is registered, so a service registered before the call
    /// is kept, and one replaced after it is the one used. Calling it again adds only the new
    /// <paramref name="configure"/> delegate.
    /// </para>
    /// <para>
    /// The Browser-only prerender port performs no I/O and renders an empty Core host inside each
    /// component's Shell. An SSR provider replaces it.
    /// </para>
    /// <para>
    /// The Library follows the environment reported by <see cref="IHostEnvironment"/> when
    /// the host registers that service. Other hosts can set the <c>environment</c> configuration
    /// key. Without either source, the Library uses Production diagnostics.
    /// </para>
    /// </remarks>
    /// <param name="services">The app's services.</param>
    /// <param name="configure">Configures <see cref="AwcBlazorOptions"/>; it runs when the options are first resolved, which a host does when it starts, so a value an option rejects fails start.</param>
    /// <returns><paramref name="services"/>, for chaining.</returns>
    /// <exception cref="ArgumentNullException"><paramref name="services"/> is <see langword="null"/>.</exception>
    public static IServiceCollection AddAwcBlazor(this IServiceCollection services, Action<AwcBlazorOptions>? configure = null)
    {
        ArgumentNullException.ThrowIfNull(services);

        // Story 1.11 (review B7): the options resolve at host start, so a value a setter rejects in
        // configure fails start instead of every render. ValidateOnStart adds its start hook on each
        // call, and the Compatibility check, registered once below, marks a call that already added it.
        var options = services.AddOptions<AwcBlazorOptions>();
        if (!services.Any(static descriptor => descriptor.ServiceType == typeof(Microsoft.Extensions.Options.IValidateOptions<AwcCompatibilityStartup>)))
        {
            options.ValidateOnStart();
        }

        if (configure is not null)
        {
            options.Configure(configure);
        }

        services.TryAddScoped<IAwcEnvironment>(static provider => new AwcEnvironment(IsDevelopment(provider)));
        services.AddAwcDiagnostics();
        services.AddAwcControlIdentity();
        services.AddAwcCompatibility();
        // Resolve renderer services only when an interactive component requests the module.
        services.TryAddScoped<AwcLibraryModule>();
        services.TryAddScoped<IAwcPrerenderer, BrowserOnlyPrerenderer>();
        return services;
    }

    private static bool IsDevelopment(IServiceProvider services) =>
        services.GetService<IHostEnvironment>() is { } environment
            ? environment.IsDevelopment()
            : string.Equals(services.GetService<IConfiguration>()?[HostDefaults.EnvironmentKey],
                Environments.Development, StringComparison.OrdinalIgnoreCase);
}
