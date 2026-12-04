using System.Buffers;
using System.Text;
using System.Text.Json;
using Awc.Blazor.Internal.Compatibility;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;

namespace Awc.Blazor.Internal.Interop;

// One module reference per renderer scope. Each control owns and closes only its channel.
internal sealed class AwcLibraryModule(IServiceProvider renderer) : IAsyncDisposable
{
    private readonly object _gate = new();
    private readonly CancellationTokenSource _lifetime = new();
    private Task<IJSObjectReference>? _module;
    private bool _disposed;

    public string EnvironmentName =>
        renderer.GetRequiredService<IAwcEnvironment>().IsDevelopment ? "Development" : "Production";

    public ValueTask<IJSObjectReference> GetAsync()
    {
        lock (_gate)
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            return new(_module ??= ImportAsync());
        }
    }

    public async Task ReleaseRestoreWindowAsync(string runtime, string[] controlIds, TimeSpan ceiling, TimeProvider time)
    {
        using var deadline = new CancellationTokenSource(ceiling, time);
        try
        {
            using var lifetime = CancellationTokenSource.CreateLinkedTokenSource(_lifetime.Token, deadline.Token);
            // The allocator may call this from a synchronous persistence callback or while
            // holding its ledger lock. Import and interop must never run inside that scope.
            await Task.Yield();
            var token = lifetime.Token;
            token.ThrowIfCancellationRequested();
            var module = await GetAsync().AsTask().WaitAsync(token);
            token.ThrowIfCancellationRequested();
            var json = SerializeRestoreWindow(runtime, controlIds);
            await module.InvokeVoidAsync("releaseRestoreWindow", token, json).AsTask().WaitAsync(token);
        }
        catch (Exception exception) when (exception is JSException or JSDisconnectedException or OperationCanceledException or InvalidOperationException)
        {
            // A disconnected renderer or missed deadline leaves the browser's hold ceiling in force.
        }
    }

    private static string SerializeRestoreWindow(string runtime, string[] controlIds)
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteNumber("protocol", ProtocolCatalog.Version);
            json.WriteString("runtime", runtime);
            json.WriteStartArray("controlIds");
            foreach (var id in controlIds)
            {
                json.WriteStringValue(id);
            }

            json.WriteEndArray();
            json.WriteEndObject();
        }

        return Encoding.UTF8.GetString(buffer.WrittenSpan);
    }

    private async Task<IJSObjectReference> ImportAsync()
    {
        // Delay renderer-specific resolution until an interactive Shell actually requests the module.
        var versionFile = renderer.GetRequiredService<IAwcVersionFileSource>();
        var (library, protocol) = AwcCompatibilitySet.Expected(typeof(AwcLibraryModule).Assembly);
        if (!AwcCompatibilitySet.TryParse(versionFile.Read(), out var set)
            || set.Library != library || set.Core != library || set.Protocol != protocol
            || protocol != ProtocolCatalog.Version)
        {
            throw new InvalidOperationException("The embedded Awc.Blazor Compatibility set does not match the running Library.");
        }

        var navigation = renderer.GetRequiredService<NavigationManager>();
        var runtime = renderer.GetRequiredService<IJSRuntime>();
        var url = navigation.ToAbsoluteUri(set.AssetBasePath + "awc-bridge.js").AbsoluteUri;
        return await runtime.InvokeAsync<IJSObjectReference>("import", url);
    }

    public async ValueTask DisposeAsync()
    {
        Task<IJSObjectReference>? pending;
        lock (_gate)
        {
            if (_disposed)
            {
                return;
            }

            _disposed = true;
            pending = _module;
        }

        _lifetime.Cancel();
        _lifetime.Dispose();
        if (pending is { IsCompleted: true })
        {
            await ReleaseAsync(pending);
        }
        else if (pending is not null)
        {
            // A timed-out window may have started this import. A late module still needs
            // disposal, but an unsettled import cannot hold the renderer scope open.
            _ = ReleaseAsync(pending);
        }
    }

    private static async Task ReleaseAsync(Task<IJSObjectReference> pending)
    {
        IJSObjectReference module;
        try
        {
            module = await pending;
        }
        catch (Exception)
        {
            // Import failures are observed by the control that requested the import.
            return;
        }

        try
        {
            await module.DisposeAsync();
        }
        catch (Exception exception) when (exception is JSDisconnectedException or JSException or OperationCanceledException or ObjectDisposedException)
        {
            // The renderer or its browser is already gone.
        }
    }
}
