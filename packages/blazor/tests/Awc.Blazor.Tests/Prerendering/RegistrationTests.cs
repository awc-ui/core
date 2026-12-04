using Awc.Blazor.Components;
using Awc.Blazor.Internal.Compatibility;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Prerendering;
using Awc.Blazor.Prerendering;
using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Xunit;

namespace Awc.Blazor.Tests.Prerendering;

// Story 1.9 (FR-3, FR-5, AD-2, AD-26): AddAwcBlazor only configures options and adds the Library's
// services, each only when none is registered.
public sealed class RegistrationTests
{
    private static ServiceDescriptor[] Descriptors(IServiceCollection services, Type type) =>
        [.. services.Where(descriptor => descriptor.ServiceType == type)];

    [Fact]
    public void TwoCallsRegisterOneScopedBrowserOnlyPortAndAddNothingTheSecondTime()
    {
        var services = new ServiceCollection();
        services.AddAwcBlazor();
        var count = services.Count;

        Assert.Same(services, services.AddAwcBlazor());

        Assert.Equal(count, services.Count);
        var port = Assert.Single(Descriptors(services, typeof(IAwcPrerenderer)));
        Assert.Equal(ServiceLifetime.Scoped, port.Lifetime);
        Assert.Equal(typeof(BrowserOnlyPrerenderer), port.ImplementationType);
        Assert.Throws<ArgumentNullException>("services", () => AwcBlazorServiceCollectionExtensions.AddAwcBlazor(null!));
    }

    [Fact]
    public void APortRegisteredBeforeIsKeptAndOneReplacedAfterIsTheOneUsed()
    {
        var earlier = new CapturingPrerenderer(AwcPrerenderResult.Placeholder(""));
        var services = new ServiceCollection().AddSingleton<IAwcPrerenderer>(earlier).AddAwcBlazor();
        Assert.Single(Descriptors(services, typeof(IAwcPrerenderer)));
        using (var provider = services.BuildServiceProvider())
        {
            Assert.Same(earlier, provider.GetRequiredService<IAwcPrerenderer>());
        }

        var replaced = new CapturingPrerenderer(AwcPrerenderResult.Placeholder(""));
        var later = new ServiceCollection().AddAwcBlazor().Replace(ServiceDescriptor.Scoped<IAwcPrerenderer>(_ => replaced));
        using var replacedProvider = later.BuildServiceProvider();
        using var scope = replacedProvider.CreateScope();
        Assert.Same(replaced, scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>());
    }

    [Fact]
    public void RegistersTheDiagnosticsPortAndTheCompatibilityStartupValidator()
    {
        var services = new ServiceCollection().AddAwcBlazor();

        Assert.Equal(typeof(LoggingAwcDiagnostics), Assert.Single(Descriptors(services, typeof(IAwcDiagnostics))).ImplementationType);
        Assert.Equal(typeof(AwcCompatibilityStartupValidator), Assert.Single(Descriptors(services, typeof(IValidateOptions<AwcCompatibilityStartup>))).ImplementationType);
        Assert.Single(Descriptors(services, typeof(IAwcEnvironment)));
        Assert.Single(Descriptors(services, typeof(IAwcVersionFileSource)));
    }

    [Fact]
    public void ConfigureRunsWhenTheOptionsResolveAndASecondCallAddsOnlyItsDelegate()
    {
        var calls = new List<string>();
        var services = new ServiceCollection().AddAwcBlazor(options => calls.Add("first"));
        var count = services.Count;

        services.AddAwcBlazor(options => calls.Add("second"));
        Assert.Equal(count + 1, services.Count);
        Assert.Equal(typeof(IConfigureOptions<AwcBlazorOptions>), services.Last().ServiceType);

        using var provider = services.BuildServiceProvider();
        Assert.Empty(calls);
        Assert.NotNull(provider.GetRequiredService<IOptions<AwcBlazorOptions>>().Value);
        Assert.Equal(new[] { "first", "second" }, calls);
    }

    [Fact]
    public void AddsOnlyLibraryServicesAndOptionsPlumbing()
    {
        var services = new ServiceCollection().AddAwcBlazor(_ => { });
        var library = typeof(MdComponentBase).Assembly;
        var options = typeof(IOptions<>).Assembly;

        var foreign = services
            .Where(descriptor => descriptor.ServiceType.Assembly != library && descriptor.ServiceType.Assembly != options)
            .Select(descriptor => descriptor.ServiceType.FullName)
            .ToArray();

        Assert.Empty(foreign);
        Assert.All(
            services.Where(descriptor => descriptor.ServiceType.Assembly == options && descriptor.ServiceType.IsConstructedGenericType),
            descriptor => Assert.All(descriptor.ServiceType.GetGenericArguments(), argument => Assert.True(argument.Assembly == library || argument.Assembly == options, $"{descriptor.ServiceType} configures a foreign type")));
    }

    [Theory]
    [InlineData("Development", true)]
    [InlineData("development", true)]
    [InlineData("Production", false)]
    [InlineData("Staging", false)]
    [InlineData(null, false)]
    public void TheEnvironmentIsDevelopmentOnlyWhenTheConfigurationSaysSo(string? environment, bool development)
    {
        var values = new Dictionary<string, string?>();
        if (environment is not null) values["environment"] = environment;
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(values).Build();

        Assert.Equal(development, ResolveEnvironment(new ServiceCollection().AddSingleton<IConfiguration>(configuration)).IsDevelopment);
    }

    [Fact]
    public void WithoutConfigurationTheEnvironmentIsProduction()
    {
        Assert.False(ResolveEnvironment(new ServiceCollection()).IsDevelopment);
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public async Task UnderWebApplicationTheEnvironmentIsTheHostEnvironment(string environment)
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = environment });
        builder.Services.AddAwcBlazor();
        await using var app = builder.Build();
        await using var scope = app.Services.CreateAsyncScope();

        Assert.Equal(app.Environment.IsDevelopment(), scope.ServiceProvider.GetRequiredService<IAwcEnvironment>().IsDevelopment);
        Assert.Equal(environment == "Development", app.Environment.IsDevelopment());
    }

    [Theory]
    [InlineData("Production", "Development")]
    [InlineData("Development", "Production")]
    public async Task AConfigurationOverrideDoesNotChangeTheEffectiveHostEnvironment(string hostEnvironment, string configuredEnvironment)
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = hostEnvironment });
        builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?> { ["environment"] = configuredEnvironment });
        builder.Services.AddAwcBlazor();
        await using var app = builder.Build();
        await using var scope = app.Services.CreateAsyncScope();

        Assert.Equal(configuredEnvironment, app.Configuration["environment"]);
        Assert.Equal(hostEnvironment, app.Environment.EnvironmentName);
        Assert.Equal(hostEnvironment, scope.ServiceProvider.GetRequiredService<IHostEnvironment>().EnvironmentName);
        Assert.Equal(app.Environment.IsDevelopment(), scope.ServiceProvider.GetRequiredService<IAwcEnvironment>().IsDevelopment);
    }

    [Fact]
    public void AnEnvironmentRegisteredBeforeIsKept()
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["environment"] = "Production" }).Build();
        var services = new ServiceCollection()
            .AddSingleton<IConfiguration>(configuration)
            .AddScoped<IAwcEnvironment>(_ => new AwcEnvironment(isDevelopment: true));

        Assert.True(ResolveEnvironment(services).IsDevelopment);
        Assert.Single(Descriptors(services, typeof(IAwcEnvironment)));
    }

    private static IAwcEnvironment ResolveEnvironment(IServiceCollection services)
    {
        services.AddAwcBlazor();
        using var provider = services.BuildServiceProvider();
        using var scope = provider.CreateScope();
        return scope.ServiceProvider.GetRequiredService<IAwcEnvironment>();
    }
}
