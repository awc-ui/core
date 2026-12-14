using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Internal.Binding;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Forms;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Prerendering;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;

namespace Awc.Blazor.Components;

/// <summary>One keyed tab and its plain-text panel, in display order.</summary>
/// <param name="Key">Stable, nonempty identity of the tab and panel.</param>
/// <param name="Label">Accessible text shown in the tab.</param>
/// <param name="PanelText">Plain text rendered inside the associated panel.</param>
/// <param name="Icon">Optional Material Symbol name.</param>
/// <param name="Disabled">Whether Core skips this tab.</param>
/// <param name="InlineIcon">Whether the icon sits next to the label.</param>
/// <param name="Density">Core density rung in the range -4 through 0.</param>
public sealed record MdTabData(string Key, string Label, string PanelText = "", string Icon = "",
    bool Disabled = false, bool InlineIcon = false, int Density = 0);

/// <remarks>The Shell owns plain-text panels. Arbitrary Razor panel content is deferred.</remarks>
public sealed partial class MdTabs : IAsyncDisposable
{
    private static readonly WireValueConverter<int> IndexConverter = MdValueConverter<int>.Numeric;
    private readonly OrderedChildCollector<MdTabData> _children;
    private readonly OrderedChildCollector<TabPanelsRegistration> _panels;
    private ValueBinding<int>? _value;
    private BindingKey? _key;
    private TaskCompletionSource? _prerenderPass;
    private JsControlChannel? _channel;
    private Frame? _published;
    private (long Revision, bool Structure)? _structuralReport;
    private string? _attachId;
    private int _selected;
    private int _reported;
    private bool _apply;
    private bool _explicitSelection;
    private bool _ready;
    private bool _restoredCommit;
    private bool _retry;
    private bool _publishQueued;
    private bool _disposed;

    /// <summary>Creates a tab strip and its registration collector.</summary>
    public MdTabs()
    {
        _children = new(ChildrenChanged);
        _panels = new(ChildrenChanged);
    }

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>Zero-based index of the selected tab, or -1 if no tab is enabled.</summary>
    [Parameter] public int ActiveTabIndex { get; set; }

    /// <summary>Receives a user selection or the new index after a structure change.</summary>
    [Parameter] public EventCallback<int> ActiveTabIndexChanged { get; set; }

    /// <summary>Reports a selection change caused by the tab collection rather than user activation.</summary>
    [Parameter] public EventCallback<int> OnStructureChanged { get; set; }

    /// <summary>The ordered, keyed tab data. When supplied, it owns the whole collection.</summary>
    [Parameter] public IReadOnlyList<MdTabData>? Tabs { get; set; }

    /// <summary>Direct registration-only MdTab declarations. Use Tabs for explicit data reordering.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <summary>One direct MdTabPanels declaration for native panels on Interactive Server.</summary>
    [Parameter] public RenderFragment? Panels { get; set; }

    private TaskCompletionSource? _panelsPrerenderPass;

    internal override async Task PreparePrerenderAsync()
    {
        if (ChildContent is not null && Tabs is null)
            _prerenderPass = new(TaskCreationOptions.RunContinuationsAsynchronously);
        if (Panels is not null)
            _panelsPrerenderPass = new(TaskCreationOptions.RunContinuationsAsynchronously);
        await Task.WhenAll(_prerenderPass?.Task ?? Task.CompletedTask,
            _panelsPrerenderPass?.Task ?? Task.CompletedTask);
        await Task.WhenAll(_panels.DeclaredChildren.Select(group => group.PrerenderReady));
    }

    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        var (tabs, sizing) = ReadTabsWithPanels();
        return CatalogPrerender.Create("awc-tabs",
            SnapshotActionChannel.CreatePresentation(AdditionalAttributes, false, null,
                WritePresentationProperties, WritePresentationSlots),
            IndexConverter.Write(ResolveIndex(tabs, ActiveTabIndex)),
            [.. tabs.Select(tab => ProjectChild(tab, sizing))]);
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        RenderShell(builder, ControlIdentity.Interactive ? _attachId ??= Guid.NewGuid().ToString("N") : null);
        if (Tabs is null && ChildContent is not null)
        {
            builder.AddContent(10, _children.RenderChildren<MdTab>(ChildContent, static tab => tab,
                () => _prerenderPass?.TrySetResult()));
        }
        else
        {
            _prerenderPass?.TrySetResult();
        }
        if (Panels is not null)
        {
            builder.AddContent(11, _panels.RenderChildren<MdTabPanels>(Panels, static group => group, () => _panelsPrerenderPass?.TrySetResult(), directOnly: true));
        }
    }

    private MdTabData[] ReadTabs()
    {
        var tabs = (Tabs ?? _children.DeclaredChildren).ToArray();
        var keys = new HashSet<string>(StringComparer.Ordinal);
        foreach (var tab in tabs)
        {
            if (tab is null || string.IsNullOrWhiteSpace(tab.Key) || !keys.Add(tab.Key) || !IsWellFormed(tab.Key))
                throw new InvalidOperationException("Each MdTab must have a unique, nonempty, well-formed Key.");
            if (string.IsNullOrWhiteSpace(tab.Label))
                throw new InvalidOperationException("Each MdTab must have a visible Label.");
            if (tab.Density is < -4 or > 0) throw new ArgumentOutOfRangeException(nameof(MdTabData.Density));
        }
        return tabs;
    }

    private static bool IsWellFormed(string key)
    {
        for (var index = 0; index < key.Length; index++)
        {
            if (!char.IsSurrogate(key[index])) continue;
            if (!char.IsHighSurrogate(key[index]) || ++index == key.Length || !char.IsLowSurrogate(key[index])) return false;
        }
        return true;
    }

    private static void WriteLiteral(Utf8JsonWriter writer, string name, string value) => writer.WriteString(name, value);

    private int PrerenderValue() => ActiveTabIndex;

    private partial IReadOnlyList<AwcPrerenderChild> PrerenderTabs() =>
        [.. ReadTabs().Select(tab => new AwcPrerenderChild(tab.Key, new MdTabPrerenderRequest
        {
            Label = tab.Label, PanelText = tab.PanelText, Icon = tab.Icon,
            Disabled = tab.Disabled, InlineIcon = tab.InlineIcon, Density = tab.Density,
        }))];

    /// <inheritdoc />
    protected override async Task OnParametersSetAsync()
    {
        if (Panels is not null && RendererInfo.IsInteractive && RendererInfo.Name != "Server")
            throw new InvalidOperationException("MdTabs.Panels requires Interactive Server.");
        if (_disposed || !ControlIdentity.Interactive) return;
        if (Tabs is not null && ChildContent is not null)
            throw new InvalidOperationException("Supply Tabs or direct MdTab declarations.");

        if (_value is null)
        {
            _key = BindingKeys.From<int>(null, ControlIdentity.Id.ToString("N"), nameof(ActiveTabIndex));
            _selected = _reported = ActiveTabIndex;
            _value = new(_key, _selected, Deliver);
            _apply = _explicitSelection = true;
            return;
        }

        if (_structuralReport is not null && ActiveTabIndex == _reported) return;
        switch (_value.Receive(_key!, ActiveTabIndex, Deliver))
        {
            case IncomingDecision.Apply:
                _selected = _reported = ActiveTabIndex;
                _apply = _explicitSelection = true;
                _structuralReport = null;
                _restoredCommit = false;
                break;
            case IncomingDecision.Acknowledge when _restoredCommit && ActiveTabIndex != _selected:
                _selected = _reported = ActiveTabIndex;
                _restoredCommit = false;
                _apply = _explicitSelection = true;
                break;
            case IncomingDecision.Acknowledge ack when _ready:
                await _channel!.SendAsync(new ValueMessage(_value.Generation, _value.Revision,
                    IndexConverter.Write(ActiveTabIndex), ValueDirective.AckOnly, ack.Sequence));
                break;
        }
    }

    /// <inheritdoc />
    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (_disposed || _value is null) return;
        if (_ready)
        {
            await PublishAsync();
            return;
        }
        if ((!firstRender && !_retry) || Services.GetService<AwcLibraryModule>() is not { } library) return;
        _retry = false;
        try
        {
            var module = await library.GetAsync();
            if (_disposed) return;
            var channel = new JsControlChannel(module, ControlIdentity.Id.ToString("N"), new Listener(this), Diagnostics);
            _channel = channel;
            var result = await channel.ConnectAsync(library.EnvironmentName, ScriptVerbosity.Warning, _attachId!);
            if (_disposed || result == ControlConnectResult.Disposed) return;
            if (result == ControlConnectResult.Duplicate)
            {
                await channel.DisposeAsync();
                _channel = null;
                ReplaceRejectedIdentity();
                _retry = true;
                StateHasChanged();
                return;
            }
            _ready = true;
            await PublishAsync();
        }
        catch (Exception error) when (error is JSDisconnectedException or TaskCanceledException)
        {
            _ready = false;
        }
    }

    private void ChildrenChanged()
    {
        CatalogChanged();
        if (_disposed || !_ready || _publishQueued) return;
        _publishQueued = true;
        _ = InvokeAsync(async () =>
        {
            await Task.Yield();
            _publishQueued = false;
            try { await PublishAsync(); }
            catch (Exception error) { await DispatchExceptionAsync(error); }
        });
    }

    /// <summary>Selects an index authoritatively and invalidates earlier edits, including on an equal reset.</summary>
    public Task ResetAsync(int index) => InvokeAsync(async () =>
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        if (!_ready) throw new InvalidOperationException("Reset requires an interactive MdTabs.");
        _value!.Reset(index);
        _selected = index;
        _explicitSelection = _apply = true;
        _structuralReport = null;
        _restoredCommit = false;
        await PublishAsync();
    });

    private static int ResolveIndex(MdTabData[] tabs, int index)
    {
        if (tabs.Length == 0) return -1;
        var start = Math.Clamp(index, 0, tabs.Length - 1);
        for (var offset = 0; offset < tabs.Length; offset++)
        {
            var candidate = (start + offset) % tabs.Length;
            if (!tabs[candidate].Disabled) return candidate;
        }
        return -1;
    }

    private static bool SameStructure(MdTabData[] a, MdTabData[] b) => a.Length == b.Length &&
        a.Zip(b).All(pair => pair.First.Key == pair.Second.Key && pair.First.Disabled == pair.Second.Disabled);

    private (MdTabData[] Tabs, string? Sizing) ReadTabsWithPanels()
    {
        var tabs = ReadTabs();
        var panelGroups = Panels is null ? [] : _panels.DeclaredChildren;
        if (panelGroups.Count > 1) throw new InvalidOperationException("MdTabs.Panels supports one MdTabPanels declaration.");
        var group = panelGroups.SingleOrDefault();
        if (group is not null)
        {
            var textByKey = new Dictionary<string, string>(StringComparer.Ordinal);
            foreach (var panel in group.Panels)
            {
                if (string.IsNullOrWhiteSpace(panel.Key) || !IsWellFormed(panel.Key) || !textByKey.TryAdd(panel.Key, panel.Text))
                    throw new InvalidOperationException("Each MdTabPanel must have a unique, nonempty, well-formed Key.");
            }
            for (var index = 0; index < tabs.Length; index++)
            {
                if (textByKey.TryGetValue(tabs[index].Key, out var text))
                    tabs[index] = tabs[index] with { PanelText = text };
            }
        }
        var panelSizing = group?.Sizing;
        return (tabs, panelSizing);
    }

    private async Task PublishAsync()
    {
        if (_disposed || !_ready) return;
        var value = _value!;
        var (tabs, panelSizing) = ReadTabsWithPanels();
        var presentation = SnapshotActionChannel.CreatePresentation(AdditionalAttributes, false, null,
            WritePresentationProperties, WritePresentationSlots);
        var previous = _published;
        var structure = previous is not null && !SameStructure(previous.Tabs, tabs);
        var previousKey = previous is not null && _selected >= 0 && _selected < previous.Tabs.Length
            ? previous.Tabs[_selected].Key : null;
        if (structure || _apply)
        {
            var surviving = structure && !_explicitSelection && previousKey is not null
                ? Array.FindIndex(tabs, tab => tab.Key == previousKey && !tab.Disabled) : -1;
            _selected = ResolveIndex(tabs, surviving >= 0 ? surviving : _selected);
            if (structure || _selected != value.Committed) value.Reset(_selected);
            var selectedKey = _selected >= 0 ? tabs[_selected].Key : null;
            if (_reported != _selected || (structure && !_explicitSelection && previousKey != selectedKey))
                _structuralReport = (value.Revision, structure && !_explicitSelection);
            _apply = true;
        }

        if (!_apply && previous is not null && previous.Tabs.SequenceEqual(tabs) && previous.PanelSizing == panelSizing &&
            JsonElement.DeepEquals(previous.Presentation, presentation)) return;

        _published = new(tabs, presentation, panelSizing);
        var apply = _apply;
        _apply = _explicitSelection = false;
        var snapshot = new SnapshotMessage(value.Generation, value.Revision, presentation,
            [.. tabs.Select(tab => ProjectChild(tab, panelSizing))]);
        // Stamp both frames before yielding, so a later render cannot slip between a shape and its selection.
        var sendSnapshot = _channel!.SendAsync(snapshot).AsTask();
        var sendValue = apply ? _channel.SendAsync(ValueFrame(_selected)).AsTask() : Task.CompletedTask;
        await Task.WhenAll(sendSnapshot, sendValue);
    }

    private static ChildEntry ProjectChild(MdTabData tab, string? panelSizing)
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteString("label", tab.Label);
            json.WriteString("icon", tab.Icon);
            json.WriteString("panelText", tab.PanelText);
            if (panelSizing is not null) json.WriteString("panelSizing", panelSizing);
            json.WriteBoolean("disabled", tab.Disabled);
            json.WriteBoolean("inlineIcon", tab.InlineIcon);
            json.WriteNumber("density", tab.Density);
            json.WriteEndObject();
        }
        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return new ChildEntry(tab.Key, document.RootElement.Clone());
    }

    private ValueMessage ValueFrame(int index) => new(_value!.Generation, _value.Revision,
        IndexConverter.Write(index), ValueDirective.Apply);

    private Task Deliver(int index)
    {
        _selected = index;
        _structuralReport = null;
        _restoredCommit = false;
        return ReportAsync(index, false);
    }

    private async Task ReportAsync(int index, bool structure)
    {
        var changed = _reported != index;
        _reported = index;
        ActiveTabIndex = index;
        Func<int, Task> reportIndex = ActiveTabIndexChanged.InvokeAsync;
        Func<int, Task> reportStructure = OnStructureChanged.InvokeAsync;
        if (changed) await reportIndex(index);
        if (structure) await reportStructure(index);
    }

    private sealed record Frame(MdTabData[] Tabs, JsonElement Presentation, string? PanelSizing);

    private sealed class Listener(MdTabs owner) : IControlChannelHandler, IBoundValueDelivery
    {
        private ControlMessageHandler? _handler;

        public async ValueTask<ToScriptMessage?> HandleAsync(ToDotNetMessage message)
        {
            ToScriptMessage? reply = null;
            await owner.InvokeAsync(async () =>
            {
                if (owner._disposed || !owner._ready) return;
                switch (message)
                {
                    case NonEditMessage { Source: NonEditSource.Structure, Revision: { } revision } structure
                        when owner._structuralReport is { } pending && revision == pending.Revision && revision == owner._value!.Revision &&
                             structure.Value.ValueKind == JsonValueKind.Number && structure.Value.TryGetInt32(out var index) && index == owner._selected:
                        owner._structuralReport = null;
                        await owner.ReportAsync(index, pending.Structure);
                        break;
                    case NonEditMessage { Source: NonEditSource.StateRestore } when owner._published is { } frame:
                        owner._selected = ResolveIndex(frame.Tabs, owner._value!.Committed);
                        owner._restoredCommit = true;
                        reply = owner.ValueFrame(owner._selected);
                        break;
                    default:
                        _handler ??= new(owner.Diagnostics, owner.DispatchExceptionAsync, this);
                        reply = await _handler.HandleAsync(message);
                        break;
                }
            });
            return reply;
        }

        public EditDelivery? Admit(EditMessage edit)
        {
            var value = owner._value!;
            if (edit.BindingGeneration != value.Generation || edit.BaseRevision != value.Revision)
                return new(new OutcomeMessage(edit.Sequence, OutcomeKind.Superseded), Task.CompletedTask);
            if (owner._published is not { } frame || edit.Value.ValueKind != JsonValueKind.Number ||
                !edit.Value.TryGetInt32(out var index) || index < 0 || index >= frame.Tabs.Length || frame.Tabs[index].Disabled)
                return new(new OutcomeMessage(edit.Sequence, OutcomeKind.Rejected), Task.CompletedTask);
            return value.Admit(new Edit<int>(edit.BindingGeneration, edit.BaseRevision, edit.Sequence, index)) is EditAdmission.Delivered admitted
                ? new(new OutcomeMessage(edit.Sequence, OutcomeKind.Accepted), admitted.Remainder)
                : new(new OutcomeMessage(edit.Sequence, OutcomeKind.Superseded), Task.CompletedTask);
        }
    }

    /// <inheritdoc />
    public async ValueTask DisposeAsync()
    {
        if (_disposed) return;
        _disposed = true;
        try
        {
            if (_channel is { } channel) await channel.DisposeAsync();
        }
        finally { Dispose(); }
    }
}
