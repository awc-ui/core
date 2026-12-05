using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Tests.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Awc.Blazor.Tests.Diagnostics;

// The port throws in Development for descriptors that throw in Development and logs everything
// else; arity and kind checks run first (FR-13, AD-17).
public sealed class DevelopmentThrowTests
{
    private static ServiceProvider Host(LogCapture capture, bool development, LogLevel? awcLevel = null) =>
        new ServiceCollection()
            .AddLogging(builder =>
            {
                if (awcLevel is { } level) builder.AddFilter("Awc.Blazor", level);
                builder.AddProvider(capture);
            })
            .AddScoped<IAwcEnvironment>(_ => new AwcEnvironment(development))
            .AddAwcDiagnostics()
            .BuildServiceProvider();

    private static string Formatted(string component, string parameter) =>
        AwcDiagnosticDescriptors.ImmutableParameterChanged.Message
            .Replace("{component}", component, StringComparison.Ordinal)
            .Replace("{parameter}", parameter, StringComparison.Ordinal);

    [Fact]
    public void ThrowingDescriptorThrowsTheFormattedMessageInDevelopmentAndLogsNothing()
    {
        var capture = new LogCapture();
        using var provider = Host(capture, development: true);
        using var scope = provider.CreateScope();
        var diagnostics = scope.ServiceProvider.GetRequiredService<IAwcDiagnostics>();

        var error = Assert.Throws<InvalidOperationException>(() => diagnostics.ImmutableParameterChanged("MdTextField", "Label"));

        Assert.Equal(Formatted("MdTextField", "Label"), error.Message);
        Assert.StartsWith("AWC1001: MdTextField.Label ", error.Message, StringComparison.Ordinal);
        Assert.Empty(capture.Entries);
    }

    [Fact]
    public void ThrowsInDevelopmentEvenWhenTheCategoryIsFilteredOut()
    {
        var capture = new LogCapture();
        using var provider = Host(capture, development: true, LogLevel.None);
        using var scope = provider.CreateScope();

        Assert.Throws<InvalidOperationException>(() => scope.ServiceProvider.GetRequiredService<IAwcDiagnostics>().ImmutableParameterChanged("MdTextField", "Label"));
        Assert.Empty(capture.Entries);
    }

    [Fact]
    public void ArityAndKindChecksRunBeforeTheDevelopmentThrow()
    {
        var capture = new LogCapture();
        using var provider = Host(capture, development: true);
        using var scope = provider.CreateScope();
        var diagnostics = scope.ServiceProvider.GetRequiredService<IAwcDiagnostics>();
        var immutable = AwcDiagnosticDescriptors.ImmutableParameterChanged;

        Assert.Throws<ArgumentException>("args", () => diagnostics.Report(immutable, "MdTextField"));
        Assert.Throws<ArgumentException>("args", () => diagnostics.Report(immutable, "MdTextField", 5));
        Assert.Empty(capture.Entries);
    }

    [Fact]
    public void NonThrowingDescriptorIsLoggedNotThrownInDevelopment()
    {
        var capture = new LogCapture();
        using var provider = Host(capture, development: true);
        using var scope = provider.CreateScope();

        scope.ServiceProvider.GetRequiredService<IAwcDiagnostics>().ProtocolMessageRejected("value.revision");

        var entry = Assert.Single(capture.Entries);
        Assert.Equal("Awc.Blazor.Interop", entry.Category);
        Assert.Equal("AWC1002", entry.EventId.Name);
        Assert.Equal(LogLevel.Warning, entry.Level);
    }

    [Fact]
    public void ProductionLogsTheThrowingDescriptor()
    {
        var capture = new LogCapture();
        using var provider = Host(capture, development: false);
        using var scope = provider.CreateScope();

        scope.ServiceProvider.GetRequiredService<IAwcDiagnostics>().ImmutableParameterChanged("MdTextField", "Label");

        var entry = Assert.Single(capture.Entries);
        Assert.Equal("Awc.Blazor.Components", entry.Category);
        Assert.Equal(1001, entry.EventId.Id);
        Assert.Equal(Formatted("MdTextField", "Label"), entry.Message);
    }

    [Fact]
    public void AddAwcDiagnosticsRegistersAScopedProductionDefaultAndKeepsAnExistingEnvironment()
    {
        var services = new ServiceCollection().AddLogging().AddAwcDiagnostics().AddAwcDiagnostics();
        Assert.Equal(ServiceLifetime.Scoped, Assert.Single(services, descriptor => descriptor.ServiceType == typeof(IAwcEnvironment)).Lifetime);
        using (var provider = services.BuildServiceProvider())
        using (var scope = provider.CreateScope())
        {
            Assert.False(scope.ServiceProvider.GetRequiredService<IAwcEnvironment>().IsDevelopment);
        }

        var development = new ServiceCollection().AddLogging().AddScoped<IAwcEnvironment>(_ => new AwcEnvironment(true)).AddAwcDiagnostics();
        using var custom = development.BuildServiceProvider();
        using var customScope = custom.CreateScope();
        Assert.True(customScope.ServiceProvider.GetRequiredService<IAwcEnvironment>().IsDevelopment);
        Assert.Throws<InvalidOperationException>(() => customScope.ServiceProvider.GetRequiredService<IAwcDiagnostics>().ImmutableParameterChanged("MdTextField", "Label"));
    }
}
