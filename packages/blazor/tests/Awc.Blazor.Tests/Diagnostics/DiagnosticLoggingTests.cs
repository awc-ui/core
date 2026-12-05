using System.Text.RegularExpressions;
using Awc.Blazor.Internal.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Awc.Blazor.Tests.Diagnostics;

public sealed partial class DiagnosticLoggingTests
{
    private sealed record Entry(string Category, EventId EventId, LogLevel Level, string Message, IReadOnlyList<KeyValuePair<string, object?>> State);

    private sealed class CaptureProvider(List<Entry> entries) : ILoggerProvider
    {
        public int Formatted { get; set; }

        public ILogger CreateLogger(string categoryName) => new CaptureLogger(categoryName, entries, this);

        public void Dispose()
        {
        }
    }

    private sealed class CaptureLogger(string category, List<Entry> entries, CaptureProvider owner) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            Assert.Null(exception);
            owner.Formatted++;
            entries.Add(new Entry(category, eventId, logLevel, formatter(state, exception), (IReadOnlyList<KeyValuePair<string, object?>>)state!));
        }
    }

    // Stands in for the Consumer app: a real host whose filters come from appsettings-shaped configuration.
    private static ServiceProvider Host(List<Entry> entries, params (string Key, string Value)[] logging) =>
        Host(entries, new CaptureProvider(entries), logging);

    private static ServiceProvider Host(List<Entry> entries, CaptureProvider capture, params (string Key, string Value)[] logging)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(logging.Select(item => new KeyValuePair<string, string?>(item.Key, item.Value)))
            .Build();
        return new ServiceCollection()
            .AddLogging(builder => builder.AddConfiguration(configuration.GetSection("Logging")).AddProvider(capture))
            .AddAwcDiagnostics()
            .BuildServiceProvider();
    }

    [Fact]
    public void LogsUnderCategoryWithIdAsEventIdAndOnlyIdentifierState()
    {
        var entries = new List<Entry>();
        using var provider = Host(entries, ("Logging:LogLevel:Awc.Blazor.Components", "Warning"));
        using var scope = provider.CreateScope();

        scope.ServiceProvider.GetRequiredService<IAwcDiagnostics>().ImmutableParameterChanged("MdTextField", "Label");

        var entry = Assert.Single(entries);
        Assert.Equal("Awc.Blazor.Components", entry.Category);
        Assert.Equal(1001, entry.EventId.Id);
        Assert.Equal("AWC1001", entry.EventId.Name);
        Assert.Equal(LogLevel.Warning, entry.Level);
        Assert.StartsWith("AWC1001: MdTextField.Label ", entry.Message);
        Assert.Equal(["component", "parameter", "{OriginalFormat}"], entry.State.Select(pair => pair.Key).ToArray());
        Assert.Equal("MdTextField", entry.State.Single(pair => pair.Key == "component").Value);
        Assert.Equal("Label", entry.State.Single(pair => pair.Key == "parameter").Value);
    }

    [Theory]
    [InlineData("Error")]
    [InlineData("None")]
    public void FilteredCategoryLogsAndFormatsNothing(string level)
    {
        var entries = new List<Entry>();
        var capture = new CaptureProvider(entries);
        using var provider = Host(entries, capture, ("Logging:LogLevel:Awc.Blazor", level));
        using var scope = provider.CreateScope();

        scope.ServiceProvider.GetRequiredService<IAwcDiagnostics>().ImmutableParameterChanged("MdTextField", "Label");

        Assert.Empty(entries);
        Assert.Equal(0, capture.Formatted);
    }

    [Fact]
    public void WrongTypedOrNullArgsThrowEvenWhenFiltered()
    {
        var entries = new List<Entry>();
        using var provider = Host(entries, ("Logging:LogLevel:Awc.Blazor", "None"));
        using var scope = provider.CreateScope();
        var diagnostics = scope.ServiceProvider.GetRequiredService<IAwcDiagnostics>();
        var immutable = AwcDiagnosticDescriptors.ImmutableParameterChanged;
        var counted = new AwcDiagnosticDescriptor("AWC1999", "Probe", "Probe", LogLevel.Warning, "AWC1999: {count} items", [new("count", "count")], false);

        Assert.Throws<ArgumentException>("args", () => diagnostics.Report(immutable, "MdTextField", 5));
        Assert.Throws<ArgumentException>("args", () => diagnostics.Report(immutable, "MdTextField", null!));
        Assert.Throws<ArgumentException>("args", () => diagnostics.Report(counted, "5"));
        Assert.Throws<ArgumentException>("args", () => diagnostics.Report(counted, new object[] { null! }));
        diagnostics.Report(counted, 5);
        Assert.Empty(entries);
    }

    [Fact]
    public void WrongArityIsAProgrammerError()
    {
        var entries = new List<Entry>();
        using var provider = Host(entries);
        using var scope = provider.CreateScope();
        var diagnostics = scope.ServiceProvider.GetRequiredService<IAwcDiagnostics>();

        Assert.Throws<ArgumentException>(() => diagnostics.Report(AwcDiagnosticDescriptors.ImmutableParameterChanged, "MdTextField"));
        Assert.Throws<ArgumentException>(() => diagnostics.Report(AwcDiagnosticDescriptors.ImmutableParameterChanged, "a", "b", "c"));
        Assert.Empty(entries);
    }

    private sealed class FakeDiagnostics : IAwcDiagnostics
    {
        public void Report(AwcDiagnosticDescriptor descriptor, params object[] args)
        {
        }
    }

    [Fact]
    public void AddAwcDiagnosticsResolvesScopedAndKeepsAnExistingRegistration()
    {
        var services = new ServiceCollection().AddLogging().AddAwcDiagnostics().AddAwcDiagnostics();
        Assert.Equal(ServiceLifetime.Scoped, Assert.Single(services, descriptor => descriptor.ServiceType == typeof(IAwcDiagnostics)).Lifetime);

        var custom = new ServiceCollection().AddLogging().AddScoped<IAwcDiagnostics, FakeDiagnostics>().AddAwcDiagnostics();
        using var provider = custom.BuildServiceProvider();
        using var scope = provider.CreateScope();
        Assert.IsType<FakeDiagnostics>(scope.ServiceProvider.GetRequiredService<IAwcDiagnostics>());
    }

    [Fact]
    public void ValuesThatLookLikePlaceholdersAreNotSubstitutedTwice()
    {
        var entries = new List<Entry>();
        using var provider = Host(entries);

        using var scope = provider.CreateScope();
        scope.ServiceProvider.GetRequiredService<IAwcDiagnostics>().ImmutableParameterChanged("{parameter}", "X");

        Assert.StartsWith("AWC1001: {parameter}.X ", Assert.Single(entries).Message);
    }

    [Fact]
    public void FindReturnsScriptDiagnosticsOnly()
    {
        var script = AwcDiagnosticDescriptors.Find("AWC2001");
        Assert.NotNull(script);
        Assert.Equal("Awc.Blazor.Compatibility", script.Category);
        Assert.Null(AwcDiagnosticDescriptors.Find("AWC1001"));
        Assert.Null(AwcDiagnosticDescriptors.Find("AWC9999"));
    }

    [Fact]
    public void ReportsCountsWithTheInvariantCulture()
    {
        var entries = new List<Entry>();
        using var provider = Host(entries);
        var descriptor = new AwcDiagnosticDescriptor("AWC1999", "Probe", "Probe", LogLevel.Warning, "AWC1999: {count} items", [new("count", "count")], false);
        using var scope = provider.CreateScope();
        var diagnostics = scope.ServiceProvider.GetRequiredService<IAwcDiagnostics>();
        var previous = System.Globalization.CultureInfo.CurrentCulture;
        try
        {
            System.Globalization.CultureInfo.CurrentCulture = new System.Globalization.CultureInfo("sv-SE");
            diagnostics.Report(descriptor, -1234567);
        }
        finally
        {
            System.Globalization.CultureInfo.CurrentCulture = previous;
        }

        Assert.Equal("AWC1999: -1234567 items", Assert.Single(entries).Message);
        Assert.NotEqual("-", new System.Globalization.CultureInfo("sv-SE").NumberFormat.NegativeSign);
    }

    [Fact]
    public void EveryDescriptorFollowsTheRegistryConventions()
    {
        var descriptors = typeof(AwcDiagnosticDescriptors)
            .GetFields(System.Reflection.BindingFlags.Static | System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.NonPublic)
            .Where(field => field.FieldType == typeof(AwcDiagnosticDescriptor))
            .Select(field => (AwcDiagnosticDescriptor)field.GetValue(null)!)
            .ToArray();
        Assert.NotEmpty(descriptors);
        foreach (var descriptor in descriptors)
        {
            Assert.Equal("Awc.Blazor." + descriptor.Area, descriptor.Category);
            Assert.Equal(descriptor.Id, descriptor.EventId.Name);
            Assert.Equal(int.Parse(descriptor.Id[3..]), descriptor.EventId.Id);
            Assert.StartsWith(descriptor.Id + ": ", descriptor.Message);
            Assert.Equal(
                descriptor.Args.Select(arg => arg.Name).Order(StringComparer.Ordinal),
                Placeholder().Matches(descriptor.Message).Select(match => match.Groups[1].Value).Distinct().Order(StringComparer.Ordinal));
            if (descriptor.Id.StartsWith("AWC2", StringComparison.Ordinal))
            {
                Assert.Same(descriptor, AwcDiagnosticDescriptors.Find(descriptor.Id));
            }
        }
    }

    [GeneratedRegex(@"\{([^{}]+)\}")]
    private static partial Regex Placeholder();
}
