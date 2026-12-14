using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Prerendering;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;

namespace Awc.Blazor.Prototype.Client.TabsLab;

public sealed record MdTabData(string? Key, string Label, bool Disabled = false);

public sealed partial class MdTab : IDisposable
{
    [CascadingParameter] private OrderedChildCollector<MdTabData>.RenderPass? Pass { get; set; }

    private OrderedChildCollector<MdTabData>? _collector;

    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (!ReferenceEquals(Pass?.Collector, _collector))
        {
            Dispose();
            _collector = Pass?.Collector;
        }

        Pass?.Register(this, new(Key, Label, Disabled));
    }

    public void Dispose()
    {
        _collector?.Unregister(this);
        _collector = null;
    }
}

public sealed partial class MdTabs : IAsyncDisposable
{
    private readonly OrderedChildCollector<MdTabData> _children = new();
    private TaskCompletionSource? _prerenderPass;
    private IJSObjectReference? _module;
    private JsControlChannel? _channel;
    private readonly string _attachId = Guid.NewGuid().ToString("N");
    private SnapshotMessage? _snapshot;
    private long _revision;
    private bool _disposed;

    [Inject] private IJSRuntime JS { get; set; } = default!;
    [Inject] private NavigationManager Navigation { get; set; } = default!;
    [Inject] private IServiceProvider Services { get; set; } = default!;

    [Parameter] public RenderFragment? ChildContent { get; set; }
    [Parameter] public int ActiveTabIndex { get; set; }
    [Parameter] public EventCallback<int> ActiveTabIndexChanged { get; set; }
    [Parameter] public EventCallback<int> OnStructureChanged { get; set; }

    internal override Task PreparePrerenderAsync()
    {
        if (ChildContent is null || Tabs is not null) return Task.CompletedTask;
        _prerenderPass = new(TaskCreationOptions.RunContinuationsAsynchronously);
        return _prerenderPass.Task;
    }

    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        RenderShell(builder, RendererInfo.IsInteractive ? _attachId : null);
        if (ChildContent is not null)
        {
            builder.AddContent(10, _children.RenderChildren<MdTab>(ChildContent, tab => tab,
                PassCompleted));
        }
        else
        {
            PassCompleted();
        }
    }

    private void PassCompleted()
    {
        _prerenderPass?.TrySetResult();
        if (_channel is not null) _ = InvokeAsync(PublishAfterBatchAsync);
    }

    private async Task PublishAfterBatchAsync()
    {
        await Task.Yield();
        if (!_disposed && _channel is { } channel) await PublishAsync(channel);
    }

    private IReadOnlyList<KeyedChild<MdTabData>> ResolveChildren() =>
        OrderedChildKeys.Resolve(Tabs ?? _children.DeclaredChildren, CollectionKey).Children;

    private partial IReadOnlyList<AwcPrerenderChild> PrerenderTabs() =>
        [.. ResolveChildren().Select(tab => new AwcPrerenderChild(tab.Key, new MdTabPrerenderRequest
        {
            Label = tab.Data.Label,
            Disabled = tab.Data.Disabled,
        }))];

    internal SnapshotMessage TakeSnapshot(long revision) => new(0, revision, Object(json =>
    {
        json.WriteStartObject("properties");
        json.WriteNumber("activeTabIndex", ActiveTabIndex);
        json.WriteEndObject();
        json.WriteStartObject("attributes");
        if (HostId is { Length: > 0 } id) json.WriteString("id", id);
        json.WriteEndObject();
    }), [.. ResolveChildren().Select(tab => new ChildEntry(tab.Key, Object(json =>
    {
        json.WriteString("label", tab.Data.Label);
        json.WriteBoolean("disabled", tab.Data.Disabled);
    })))]);

    private static JsonElement Object(Action<Utf8JsonWriter> fields)
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            fields(json);
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return document.RootElement.Clone();
    }

    private string HostId =>
        AdditionalAttributes?.TryGetValue("id", out var id) == true ? Convert.ToString(id) ?? "" : "";

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (!firstRender || _disposed || !RendererInfo.IsInteractive ||
            Services.GetService<AwcLibraryModule>() is not { } library) return;

        var url = Navigation.ToAbsoluteUri("awc/tabs/adapter.mjs").AbsoluteUri;
        _module = await JS.InvokeAsync<IJSObjectReference>("import", url);
        if (_disposed)
        {
            await _module.DisposeAsync();
            return;
        }

        var channel = new JsControlChannel(_module, ControlIdentity.Id.ToString("N"), new Listener(this), Diagnostics);
        _channel = channel;
        var connected = await channel.ConnectAsync(library.EnvironmentName, ScriptVerbosity.Warning, _attachId);
        if (connected == ControlConnectResult.Connected && !_disposed) await PublishAsync(channel);
    }

    private async Task PublishAsync(JsControlChannel channel)
    {
        var next = TakeSnapshot(_revision);
        if (_snapshot is { } previous &&
            JsonElement.DeepEquals(previous.Presentation, next.Presentation) &&
            previous.Children!.Count == next.Children!.Count &&
            previous.Children.Zip(next.Children).All(pair =>
                pair.First.Key == pair.Second.Key && JsonElement.DeepEquals(pair.First.Data, pair.Second.Data)))
        {
            return;
        }

        _snapshot = next with { Revision = ++_revision };
        await channel.SendAsync(_snapshot);
    }

    private sealed class Listener(MdTabs owner) : IControlChannelHandler
    {
        public async ValueTask<ToScriptMessage?> HandleAsync(ToDotNetMessage message)
        {
            await owner.InvokeAsync(async () =>
            {
                switch (message)
                {
                    case NonEditMessage { Source: NonEditSource.Structure, Revision: { } revision } change
                        when revision == owner._revision && change.Value.TryGetInt32(out var index)
                         && index >= -1 && index < owner.ResolveChildren().Count:
                        await owner.ActiveTabIndexChanged.InvokeAsync(index);
                        await owner.OnStructureChanged.InvokeAsync(index);
                        break;
                    case CommandMessage { Name: "mdTabChange", Payload: { ValueKind: JsonValueKind.Object } payload }
                        when payload.TryGetProperty("index", out var current) && current.TryGetInt32(out var index)
                         && payload.TryGetProperty("previousIndex", out var old) && old.TryGetInt32(out var previous)
                         && index >= -1 && index < owner.ResolveChildren().Count:
                        await owner.ActiveTabIndexChanged.InvokeAsync(index);
                        await owner.OnMdTabChange.InvokeAsync(new() { Index = index, PreviousIndex = previous });
                        break;
                }
            });

            return null;
        }
    }

    public async ValueTask DisposeAsync()
    {
        _disposed = true;
        try
        {
            if (_channel is not null) await _channel.DisposeAsync();
            if (_module is not null) await _module.DisposeAsync();
        }
        catch (JSDisconnectedException)
        {
            // The renderer has already released its browser.
        }
        finally
        {
            Dispose();
        }
    }
}
