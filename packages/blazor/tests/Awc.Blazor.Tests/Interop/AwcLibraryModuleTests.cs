using System.Text.Json;
using Awc.Blazor.Internal.Compatibility;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Interop;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Interop;

public sealed class AwcLibraryModuleTests
{
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task ImportsOneCanonicalModuleUnderAppBaseAndDisposesItOnce(bool disposeFails)
    {
        var recorder = new RecordingModule
        {
            Fail = method => disposeFails && method == "dispose" ? new JSDisconnectedException("The renderer is gone.") : null,
        };
        var runtime = new RecordingLibraryRuntime(recorder);
        var (version, protocol) = AwcCompatibilitySet.Expected(typeof(AwcLibraryModule).Assembly);
        var source = new VersionSource(JsonSerializer.SerializeToUtf8Bytes(new { library = version, core = version, protocol }));
        await using var services = CreateProvider(runtime, source);
        await using var scope = services.CreateAsyncScope();
        var library = scope.ServiceProvider.GetRequiredService<AwcLibraryModule>();

        Assert.Same(await library.GetAsync(), await library.GetAsync());
        Assert.Equal("Production", library.EnvironmentName);
        Assert.Equal($"https://lab.example/sub/app/_content/Awc.Blazor/v/{version}/awc-bridge.js", Assert.Single(runtime.Imports));
        Assert.Equal(0, recorder.DisposeCalls);
        await library.DisposeAsync();
        await library.DisposeAsync();
        Assert.Equal(1, recorder.DisposeCalls);
    }

    [Fact]
    public async Task InvalidCompatibilityNeverImports()
    {
        var runtime = new RecordingLibraryRuntime(new RecordingModule());
        await using var services = CreateProvider(runtime, new VersionSource(null));
        await using var scope = services.CreateAsyncScope();
        var library = scope.ServiceProvider.GetRequiredService<AwcLibraryModule>();

        await Assert.ThrowsAsync<InvalidOperationException>(() => library.GetAsync().AsTask());
        Assert.Empty(runtime.Imports);
    }

    private static ServiceProvider CreateProvider(IJSRuntime runtime, IAwcVersionFileSource source) =>
        new ServiceCollection()
            .AddSingleton(runtime)
            .AddSingleton(source)
            .AddSingleton<NavigationManager, TestNavigation>()
            .AddSingleton<IAwcEnvironment>(new AwcEnvironment(false))
            .AddScoped<AwcLibraryModule>()
            .BuildServiceProvider();

    private sealed class VersionSource(byte[]? file) : IAwcVersionFileSource
    {
        public byte[]? Read() => file;
    }

    private sealed class TestNavigation : NavigationManager
    {
        public TestNavigation() => Initialize("https://lab.example/sub/app/", "https://lab.example/sub/app/server");
    }
}
