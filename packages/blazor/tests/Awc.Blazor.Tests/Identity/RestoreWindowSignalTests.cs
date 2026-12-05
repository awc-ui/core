using System.Text.Json;
using System.Collections.Concurrent;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Identity;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Tests.Components;
using Awc.Blazor.Tests.Interop;
using Awc.Blazor.Tests.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Infrastructure;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Identity;

public sealed class RestoreWindowSignalTests
{
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(5);

    [Theory]
    [InlineData("Server", "server")]
    [InlineData("WebAssembly", "webAssembly")]
    public async Task CeilingReleasesAllDistinctMapIdsEvenAfterTheOnlyControlDisposes(string renderer, string runtime)
    {
        var clock = new ManualTime();
        var sent = new TaskCompletionSource<object?[]>(TaskCreationOptions.RunContinuationsAsynchronously);
        var module = new RecordingModule();
        module.Fail = name =>
        {
            if (name == "releaseRestoreWindow")
            {
                sent.TrySetResult(module.Calls[^1].Args);
            }

            return null;
        };
        var state = CreateState();
        await using var provider = CreateProvider(state, clock, new RecordingLibraryRuntime(module));
        var allocator = provider.GetRequiredService<ControlIdentityAllocator>();
        var key = IdentityKey.Create(typeof(MdTextField), new IdentityAttributes(), null);
        var claimed = Guid.NewGuid();
        var unclaimed = Guid.NewGuid();
        await Restore(state, runtime, new([new(key.Digest, claimed), new(key.Digest, unclaimed), new(key.Digest, unclaimed)]));
        var control = allocator.Claim(key, interactive: true, renderer, RenderMode.InteractiveAuto);
        Assert.Equal(claimed, control.Id);

        allocator.Release(control);
        var timer = clock.Next();
        timer.Fire();
        timer.Fire();
        var release = await sent.Task.WaitAsync(Timeout, TestContext.Current.CancellationToken);

        Assert.True(control.Verdict.IsCanceled);
        Assert.Equal([claimed.ToString("N"), unclaimed.ToString("N")], ReadRelease(runtime, release));
        Assert.Single(module.Calls);
    }

    [Fact]
    public async Task RenderedExhaustionEmitsOneReleaseAndDisarmsTheWindowTimer()
    {
        var clock = new ManualTime();
        var sent = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var module = new RecordingModule { Fail = _ => { sent.TrySetResult(); return null; } };
        var state = CreateState();
        await using var provider = CreateProvider(state, clock, new RecordingLibraryRuntime(module));
        var allocator = provider.GetRequiredService<ControlIdentityAllocator>();
        var key = IdentityKey.Create(typeof(MdTextField), new IdentityAttributes(), null);
        var id = Guid.NewGuid();
        await Restore(state, "server", new([new(key.Digest, id)]));
        var control = allocator.Claim(key, interactive: true, "Server", RenderMode.InteractiveServer);
        var timer = clock.Next();
        Assert.Empty(module.Calls);
        allocator.Rendered(control);
        timer.Fire();
        allocator.Rendered(control);
        await sent.Task.WaitAsync(Timeout, TestContext.Current.CancellationToken);

        Assert.Equal(ControlIdentityVerdict.Restored, await control.Verdict);
        var (name, args) = Assert.Single(module.Calls);
        Assert.Equal("releaseRestoreWindow", name);
        Assert.Equal([id.ToString("N")], ReadRelease("server", args));
    }

    [Fact]
    public async Task CancellingAnOpenWindowReleasesItsMapAndCancelsTheClaim()
    {
        var clock = new ManualTime();
        var sent = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var module = new RecordingModule { Fail = _ => { sent.TrySetResult(); return null; } };
        var state = CreateState();
        await using var provider = CreateProvider(state, clock, new RecordingLibraryRuntime(module));
        var allocator = provider.GetRequiredService<ControlIdentityAllocator>();
        var key = IdentityKey.Create(typeof(MdTextField), new IdentityAttributes(), null);
        var first = Guid.NewGuid();
        var second = Guid.NewGuid();
        await Restore(state, "server", new([new(key.Digest, first), new(key.Digest, second)]));
        var claim = allocator.Claim(key, interactive: true, "Server", RenderMode.InteractiveServer);

        var timer = clock.Next();
        allocator.Dispose();
        allocator.Dispose();
        timer.Fire();
        await sent.Task.WaitAsync(Timeout, TestContext.Current.CancellationToken);

        Assert.True(claim.Verdict.IsCanceled);
        var (_, args) = Assert.Single(module.Calls);
        Assert.Equal([first.ToString("N"), second.ToString("N")], ReadRelease("server", args));
    }

    [Fact]
    public async Task ExpiredReleaseWaitingForImportNeverInvokesTheLateModule()
    {
        var clock = new ManualTime();
        var state = CreateState();
        var module = new RecordingModule();
        var runtime = new PendingImportRuntime();
        await using var provider = CreateProvider(state, clock, runtime);
        var library = provider.GetRequiredService<AwcLibraryModule>();
        var release = library.ReleaseRestoreWindowAsync("webAssembly", [Guid.NewGuid().ToString("N")], Timeout, clock);

        try
        {
            await runtime.Requested.Task.WaitAsync(Timeout, TestContext.Current.CancellationToken);
            clock.Next().Fire();
            await release.WaitAsync(Timeout, TestContext.Current.CancellationToken);
        }
        finally
        {
            runtime.Complete.TrySetResult(module);
        }

        Assert.Same(module, await library.GetAsync());
        Assert.Empty(module.Calls);
    }

    [Fact]
    public async Task ScopeDisposalCancelsTheReleaseWithoutWaitingForImport()
    {
        var clock = new ManualTime();
        var releasedReference = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var module = new RecordingModule { DisposedSignal = releasedReference };
        var runtime = new PendingImportRuntime();
        var provider = CreateProvider(CreateState(), clock, runtime);
        var library = provider.GetRequiredService<AwcLibraryModule>();
        var release = library.ReleaseRestoreWindowAsync("server", [Guid.NewGuid().ToString("N")], Timeout, clock);

        try
        {
            await runtime.Requested.Task.WaitAsync(Timeout, TestContext.Current.CancellationToken);
            await provider.DisposeAsync().AsTask().WaitAsync(Timeout, TestContext.Current.CancellationToken);
            await release.WaitAsync(Timeout, TestContext.Current.CancellationToken);
            Assert.Empty(module.Calls);
        }
        finally
        {
            runtime.Complete.TrySetResult(module);
            await provider.DisposeAsync();
        }

        await releasedReference.Task.WaitAsync(Timeout, TestContext.Current.CancellationToken);
        Assert.Equal(1, module.DisposeCalls);
        Assert.Empty(module.Calls);
    }

    private static string?[] ReadRelease(string runtime, object?[] args)
    {
        var contract = ProtocolFixtures.Read("interop.json").GetProperty("productModule").GetProperty("releaseRestoreWindow");
        Assert.Equal(ProtocolFixtures.Strings(contract), args.Select(RecordingModule.KindOf));
        using var document = JsonDocument.Parse(Assert.IsType<string>(Assert.Single(args)));
        var envelope = document.RootElement;
        Assert.Equal(3, envelope.EnumerateObject().Count());
        Assert.Equal(ProtocolFixtures.Read("catalog.json").GetProperty("protocol").GetInt32(),
            envelope.GetProperty("protocol").GetInt32());
        Assert.Equal(runtime, envelope.GetProperty("runtime").GetString());
        return envelope.GetProperty("controlIds").EnumerateArray().Select(id => id.GetString()).ToArray();
    }

    private static ComponentStatePersistenceManager CreateState() => new(NullLogger<ComponentStatePersistenceManager>.Instance);

    private static Task Restore(ComponentStatePersistenceManager state, string runtime, IdentityMap map) =>
        state.RestoreStateAsync(new IdentityStateStore
        {
            Data = new() { ["awc:control-identity:" + runtime.ToLowerInvariant()] = map.Encode() },
        });

    private static ServiceProvider CreateProvider(ComponentStatePersistenceManager state, TimeProvider clock, IJSRuntime runtime)
    {
        var services = new ServiceCollection().AddLogging().AddAwcBlazor();
        return services
            .AddSingleton(state.State)
            .AddSingleton(clock)
            .AddSingleton(runtime)
            .AddSingleton<NavigationManager, TestNavigation>()
            .BuildServiceProvider();
    }

    private sealed class TestNavigation : NavigationManager
    {
        public TestNavigation() => Initialize("https://lab.example/app/", "https://lab.example/app/");
    }

    private sealed class PendingImportRuntime : IJSRuntime
    {
        public TaskCompletionSource Requested { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public TaskCompletionSource<IJSObjectReference> Complete { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public async ValueTask<T> InvokeAsync<T>(string identifier, object?[]? args)
        {
            Assert.Equal("import", identifier);
            Requested.TrySetResult();
            return Assert.IsAssignableFrom<T>(await Complete.Task);
        }

        public ValueTask<T> InvokeAsync<T>(string identifier, CancellationToken cancellationToken, object?[]? args) =>
            InvokeAsync<T>(identifier, args);
    }

    private sealed class ManualTime : TimeProvider
    {
        private readonly ConcurrentQueue<ManualTimer> _timers = new();

        public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period)
        {
            var timer = new ManualTimer(callback, state);
            _timers.Enqueue(timer);
            return timer;
        }

        public ManualTimer Next()
        {
            Assert.True(_timers.TryDequeue(out var timer));
            return timer;
        }

        public sealed class ManualTimer(TimerCallback callback, object? state) : ITimer
        {
            private int _disposed;

            public void Fire()
            {
                if (Volatile.Read(ref _disposed) == 0)
                {
                    callback(state);
                }
            }

            public bool Change(TimeSpan dueTime, TimeSpan period) => Volatile.Read(ref _disposed) == 0;

            public void Dispose() => Interlocked.Exchange(ref _disposed, 1);

            public ValueTask DisposeAsync()
            {
                Dispose();
                return ValueTask.CompletedTask;
            }
        }
    }
}
