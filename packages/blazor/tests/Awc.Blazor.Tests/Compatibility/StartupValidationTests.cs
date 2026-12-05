using System.Text;
using Awc.Blazor.Internal.Compatibility;
using Awc.Blazor.Internal.Diagnostics;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Xunit;

namespace Awc.Blazor.Tests.Compatibility;

// AD-10, FR-50, AD-17: when the host starts, before it serves its first response, the embedded
// version file is compared with the running assembly. A mismatch or a bad file is logged under
// Awc.Blazor.Compatibility and never throws or blocks start.
public sealed class StartupValidationTests
{
    private const string Category = "Awc.Blazor.Compatibility";

    private sealed record Entry(string Category, EventId EventId, LogLevel Level, string Message, IReadOnlyList<KeyValuePair<string, object?>> State, bool ServerStarted);

    private sealed class CaptureProvider : ILoggerProvider
    {
        public List<Entry> Entries { get; } = [];

        // Reports whether the server had started (ApplicationStarted fired) when an entry was logged.
        public Func<bool> ServerStarted { get; set; } = static () => false;

        public ILogger CreateLogger(string categoryName) => new CaptureLogger(categoryName, this);

        public void Dispose()
        {
        }
    }

    private sealed class CaptureLogger(string category, CaptureProvider owner) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            if (category != Category) return;
            lock (owner.Entries)
            {
                owner.Entries.Add(new Entry(category, eventId, logLevel, formatter(state, exception),
                    state as IReadOnlyList<KeyValuePair<string, object?>> ?? [], owner.ServerStarted()));
            }
        }
    }

    private sealed class FixedSource(byte[]? bytes) : IAwcVersionFileSource
    {
        public byte[]? Read() => bytes;
    }

    private sealed class ThrowingSource : IAwcVersionFileSource
    {
        public byte[]? Read() => throw new IOException("unreadable");
    }

    private sealed class ThrowingDiagnostics : IAwcDiagnostics
    {
        public void Report(AwcDiagnosticDescriptor descriptor, params object[] args) => throw new InvalidOperationException("report failed");
    }

    // A logging provider that fails for the Compatibility category only, so the host itself still logs.
    private sealed class ThrowingProvider : ILoggerProvider
    {
        public ILogger CreateLogger(string categoryName) => new ThrowingLogger(categoryName);

        public void Dispose()
        {
        }

        private sealed class ThrowingLogger(string category) : ILogger
        {
            public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

            public bool IsEnabled(LogLevel logLevel) => true;

            public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
            {
                if (category == Category) throw new InvalidOperationException("provider failed");
            }
        }
    }

    private static readonly (string Library, int Protocol) Expected = AwcCompatibilitySet.Expected(typeof(AwcCompatibilitySet).Assembly);

    /// <summary>Starts a Development WebApplication on 127.0.0.1:0, checks it serves, and stops it.</summary>
    private static async Task<List<Entry>> StartHost(IAwcVersionFileSource? source, Action<IServiceCollection>? configure = null)
    {
        var capture = new CaptureProvider();
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = Environments.Development });
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.Logging.ClearProviders().AddProvider(capture);
        if (source is not null) builder.Services.AddSingleton(source);
        configure?.Invoke(builder.Services);
        builder.Services.AddAwcCompatibility();

        await using var app = builder.Build();
        app.MapGet("/", () => "served");
        var lifetime = app.Services.GetRequiredService<IHostApplicationLifetime>();
        capture.ServerStarted = () => lifetime.ApplicationStarted.IsCancellationRequested;

        await app.StartAsync(TestContext.Current.CancellationToken);
        List<Entry> logged;
        lock (capture.Entries) logged = [.. capture.Entries];

        // The host keeps running and serves.
        using var client = new HttpClient { BaseAddress = new Uri(app.Urls.Single()) };
        Assert.Equal("served", await client.GetStringAsync("/", TestContext.Current.CancellationToken));
        await app.StopAsync(TestContext.Current.CancellationToken);

        Assert.All(logged, entry => Assert.False(entry.ServerStarted, "logged after the server started"));
        return logged;
    }

    private static byte[] VersionFile(string library, string core, int protocol) =>
        Encoding.UTF8.GetBytes($"{{\"library\":\"{library}\",\"core\":\"{core}\",\"protocol\":{protocol}}}\n");

    [Fact]
    public async Task AMatchedRealFileLogsNothing()
    {
        Assert.Empty(await StartHost(source: null));
    }

    private static int PreviousProtocol => Expected.Protocol == 1 ? 2 : 1;

    public static TheoryData<string, string, string, int> Mismatches => new()
    {
        { "library", "9.9.9", Expected.Library, Expected.Protocol },
        { "core", Expected.Library, "1.0.0", Expected.Protocol },
        { "protocol", Expected.Library, Expected.Library, PreviousProtocol },
    };

    [Theory]
    [MemberData(nameof(Mismatches))]
    public async Task AMismatchLogsOneErrorForTheMember(string member, string library, string core, int protocol)
    {
        var entry = Assert.Single(await StartHost(new FixedSource(VersionFile(library, core, protocol))));

        Assert.Equal(Category, entry.Category);
        Assert.Equal(AwcDiagnosticIds.CompatibilitySetMismatch, entry.EventId.Name);
        Assert.Equal(LogLevel.Error, entry.Level);
        Assert.Equal(["member", "actualVersion", "expectedVersion", "{OriginalFormat}"], entry.State.Select(pair => pair.Key).ToArray());
        var (actual, expected) = member switch
        {
            "library" => ("9.9.9", Expected.Library),
            "core" => ("1.0.0", Expected.Library),
            _ => (PreviousProtocol.ToString(System.Globalization.CultureInfo.InvariantCulture), Expected.Protocol.ToString(System.Globalization.CultureInfo.InvariantCulture)),
        };
        Assert.Equal(member, entry.State[0].Value);
        Assert.Equal(actual, entry.State[1].Value);
        Assert.Equal(expected, entry.State[2].Value);
        Assert.StartsWith(AwcDiagnosticIds.CompatibilitySetMismatch + ": The version file embedded in Awc.Blazor records Compatibility-set member " + member + " as " + actual + ", but the assembly was built as " + expected + ",", entry.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task EveryMismatchedMemberIsReported()
    {
        var entries = await StartHost(new FixedSource(VersionFile("9.9.9", "1.0.0", PreviousProtocol)));
        Assert.Equal(["library", "core", "protocol"], entries.Select(entry => (string)entry.State[0].Value!).ToArray());
        Assert.All(entries, entry => Assert.Equal(AwcDiagnosticIds.CompatibilitySetMismatch, entry.EventId.Name));
    }

    public static TheoryData<string> BadFiles => new()
    {
        string.Empty,
        "zz-marker",
        "{\"library\":\"zz-marker\",\"core\":\"1.1.0\",\"protocol\":1}",
        "{\"library\":\"1.1.0\",\"core\":\"1.1.0\"}",
        "{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":1,\"zz-marker\":1}",
        "{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":\"zz-marker\"}",
        "{\"library\":1,\"core\":\"1.1.0\",\"protocol\":1}",
    };

    [Theory]
    [MemberData(nameof(BadFiles))]
    public async Task ABadFileLogsOneInvalidFileError(string content)
    {
        AssertInvalid(await StartHost(new FixedSource(Encoding.UTF8.GetBytes(content))));
    }

    [Fact]
    public async Task AMissingOrUnreadableFileLogsOneInvalidFileError()
    {
        AssertInvalid(await StartHost(new FixedSource(null)));
        AssertInvalid(await StartHost(new ThrowingSource()));
    }

    private static void AssertInvalid(List<Entry> entries)
    {
        var entry = Assert.Single(entries);
        Assert.Equal(Category, entry.Category);
        Assert.Equal(AwcDiagnosticIds.VersionFileInvalid, entry.EventId.Name);
        Assert.Equal(LogLevel.Error, entry.Level);
        // No file content: the state holds only the template.
        Assert.Equal(["{OriginalFormat}"], entry.State.Select(pair => pair.Key).ToArray());
        Assert.DoesNotContain("zz-marker", entry.Message, StringComparison.Ordinal);
        Assert.DoesNotContain("unreadable", entry.Message, StringComparison.Ordinal);
    }

    public static TheoryData<string> Failures => new() { "resolution", "report", "provider" };

    // E8: whatever fails while reporting, the check returns success and the host starts and serves.
    [Theory]
    [MemberData(nameof(Failures))]
    public async Task AFailingDiagnosticsPathNeverBlocksStart(string failure)
    {
        var entries = await StartHost(new FixedSource(VersionFile("9.9.9", "1.0.0", PreviousProtocol)), services =>
        {
            switch (failure)
            {
                case "resolution":
                    services.AddScoped<IAwcDiagnostics>(static _ => throw new InvalidOperationException("resolution failed"));
                    break;
                case "report":
                    services.AddScoped<IAwcDiagnostics, ThrowingDiagnostics>();
                    break;
                default:
                    services.AddSingleton<ILoggerProvider>(new ThrowingProvider());
                    break;
            }
        });
        Assert.All(entries, entry => Assert.Equal(AwcDiagnosticIds.CompatibilitySetMismatch, entry.EventId.Name));
    }

    [Fact]
    public void ANamedOptionsInstanceIsSkipped()
    {
        using var provider = new ServiceCollection().AddLogging().AddAwcDiagnostics().BuildServiceProvider();
        var validator = new AwcCompatibilityStartupValidator(provider.GetRequiredService<IServiceScopeFactory>(), new ThrowingSource());

        Assert.True(validator.Validate("other", new AwcCompatibilityStartup()).Skipped);
        Assert.True(validator.Validate(Options.DefaultName, new AwcCompatibilityStartup()).Succeeded);
    }

    [Fact]
    public void AddAwcCompatibilityIsIdempotentAndKeepsAnExistingSource()
    {
        var source = new FixedSource(null);
        var services = new ServiceCollection().AddSingleton<IAwcVersionFileSource>(source).AddAwcCompatibility().AddAwcCompatibility();

        Assert.Single(services, descriptor => descriptor.ServiceType == typeof(IValidateOptions<AwcCompatibilityStartup>));
        Assert.Same(source, Assert.Single(services, descriptor => descriptor.ServiceType == typeof(IAwcVersionFileSource)).ImplementationInstance);
        Assert.Contains(services, descriptor => descriptor.ServiceType == typeof(IAwcDiagnostics));
        Assert.Single(services, descriptor => descriptor.ServiceType == typeof(IStartupValidator));
    }
}
