using Awc.Blazor.Components;
using Awc.Blazor.Prerendering;
using Awc.Blazor.Ssr;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace Microsoft.Extensions.DependencyInjection;

/// <summary>Registers the optional SSR provider in an ASP.NET Core server.</summary>
public static class AwcSsrServiceCollectionExtensions
{
    /// <summary>Adds Awc.Blazor and one supervised Node renderer per application host.</summary>
    /// <param name="services">The application service collection.</param>
    /// <param name="configure">Optional settings for the Node supervisor.</param>
    /// <param name="configureBlazor">Optional settings for the Blazor library.</param>
    /// <returns>The application service collection.</returns>
    public static IServiceCollection AddAwcBlazorSsr(
        this IServiceCollection services,
        Action<AwcSsrOptions>? configure = null,
        Action<AwcBlazorOptions>? configureBlazor = null)
    {
        ArgumentNullException.ThrowIfNull(services);
        services.AddAwcBlazor(configureBlazor);

        var options = services.AddOptions<AwcSsrOptions>();
        if (configure is not null)
            options.Configure(configure);

        if (services.Any(descriptor => descriptor.ServiceType == typeof(SsrSupervisor)))
            return services;

        services.AddHttpContextAccessor();

        options.Validate(o => o.QueueCapacity is > 0 and <= 1024,
                "The SSR queue capacity must be between 1 and 1024.")
            .Validate(o => o.StartupTimeout > TimeSpan.Zero && o.StartupTimeout <= TimeSpan.FromSeconds(30),
                "The SSR startup timeout must be positive and at most 30 seconds.")
            .Validate(o => o.NodePath is null || !string.IsNullOrWhiteSpace(o.NodePath),
                "NodePath must name an executable when specified.")
            .ValidateOnStart();

        // Capture the existing port before replacing it, so degradation uses the
        // library's actual Browser-only behavior for the installed Core version.
        var fallback = services.Last(descriptor => descriptor.ServiceType == typeof(IAwcPrerenderer) && !descriptor.IsKeyedService);
        services.Remove(fallback);
        var fallbackKey = new object();
        services.Add(fallback.ImplementationInstance is { } instance
            ? ServiceDescriptor.KeyedSingleton(typeof(IAwcPrerenderer), fallbackKey, instance)
            : fallback.ImplementationFactory is { } factory
                ? ServiceDescriptor.DescribeKeyed(typeof(IAwcPrerenderer), fallbackKey,
                    (provider, _) => factory(provider), fallback.Lifetime)
                : ServiceDescriptor.DescribeKeyed(typeof(IAwcPrerenderer), fallbackKey,
                    fallback.ImplementationType!, fallback.Lifetime));
        services.AddScoped(provider => new SsrFallback(provider.GetRequiredKeyedService<IAwcPrerenderer>(fallbackKey)));
        services.AddScoped<IAwcPrerenderer, SsrPrerenderer>();
        services.AddSingleton<SsrSupervisor>();
        services.AddHostedService(provider => provider.GetRequiredService<SsrSupervisor>());
        return services;
    }

    /// <summary>Registers the opt-in renderer readiness check for a configured SSR provider.</summary>
    /// <remarks>
    /// Call after <see cref="AddAwcBlazorSsr"/>. Browser-only hosts add no entry.
    /// This registers the <c>awc-ssr</c> check with the <c>ready</c> tag. The host maps its own endpoints.
    /// </remarks>
    /// <param name="builder">The application's health check builder.</param>
    /// <param name="strict">Report unavailable SSR as unhealthy. The default reports degraded.</param>
    /// <returns>The health check builder.</returns>
    public static IHealthChecksBuilder AddAwcSsrReadiness(this IHealthChecksBuilder builder, bool strict = false)
    {
        ArgumentNullException.ThrowIfNull(builder);
        if (!builder.Services.Any(descriptor => descriptor.ServiceType == typeof(SsrSupervisor)))
            return builder;

        builder.Services.TryAddSingleton<SsrRendererHealthCheck>();
        return builder.AddCheck<SsrRendererHealthCheck>("awc-ssr",
            strict ? HealthStatus.Unhealthy : HealthStatus.Degraded, tags: ["ready"]);
    }
}
