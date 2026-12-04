using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>Shell support is limited to Interactive Server.</remarks>
public sealed partial class MdToolbar : IAsyncDisposable
{
    private SnapshotActionChannel? _adapter;
    private IReadOnlyList<ChildEntry> _children = [];
    private HashSet<string> _enabledActions = new(StringComparer.Ordinal);

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>Ordered action buttons in the default slot.</summary>
    [Parameter] public IReadOnlyList<MdButtonGroupItem> Items { get; set; } = [];

    /// <summary>Ordered action buttons in the leading slot.</summary>
    [Parameter] public IReadOnlyList<MdButtonGroupItem> LeadingItems { get; set; } = [];

    /// <summary>Ordered action buttons in the trailing slot.</summary>
    [Parameter] public IReadOnlyList<MdButtonGroupItem> TrailingItems { get; set; } = [];

    /// <summary>The Value of the enabled action that Core activated.</summary>
    [Parameter] public EventCallback<string> OnAction { get; set; }

    /// <inheritdoc />
    protected override void OnParametersSet() => PrepareCatalogParameters();

    private void PrepareCatalogParameters()
    {
        ArgumentNullException.ThrowIfNull(LeadingItems);
        ArgumentNullException.ThrowIfNull(Items);
        ArgumentNullException.ThrowIfNull(TrailingItems);

        var keys = new HashSet<string>(StringComparer.Ordinal);
        var enabled = new HashSet<string>(StringComparer.Ordinal);
        var children = new List<ChildEntry>();
        Append(LeadingItems, "leading", nameof(LeadingItems));
        Append(Items, "", nameof(Items));
        Append(TrailingItems, "trailing", nameof(TrailingItems));
        _enabledActions = enabled;
        _children = children;

        void Append(IReadOnlyList<MdButtonGroupItem> items, string slot, string parameter)
        {
            for (var index = 0; index < items.Count; index++)
            {
                var item = items[index];
                if (item is null || string.IsNullOrEmpty(item.Value) ||
                    !ProtocolValidator.IsWellFormed(item.Value) || !keys.Add(item.Value))
                {
                    throw new ArgumentException($"Item at index {index} must have a nonempty, well-formed Value unique across all toolbar slots.", parameter);
                }

                if (string.IsNullOrWhiteSpace(item.Label) || (item.IconOnly && string.IsNullOrWhiteSpace(item.Icon)))
                {
                    throw new ArgumentException($"Item at index {index} requires a Label and icon-only items require an Icon.", parameter);
                }

                if (item.InitiallySelected)
                {
                    throw new ArgumentException($"Item at index {index} sets InitiallySelected. Toolbar items are actions.", parameter);
                }

                children.Add(new(item.Value, MdButtonGroup.WriteItemData(item, slot)));
                if (!item.Disabled)
                {
                    enabled.Add(item.Value);
                }
            }
        }
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (ControlIdentity.Interactive)
        {
            _adapter ??= new SnapshotActionChannel(this, Services, BuildPresentation, DispatchCommand,
                DispatchExceptionAsync, StateHasChanged, buildChildren: () => _children);
        }

        RenderShell(builder, _adapter?.AttachId);
    }

    /// <inheritdoc />
    protected override Task OnAfterRenderAsync(bool firstRender) =>
        _adapter?.AfterRenderAsync(firstRender) ?? Task.CompletedTask;

    /// <inheritdoc />
    public ValueTask DisposeAsync()
    {
        Dispose();
        return _adapter?.DisposeAsync() ?? ValueTask.CompletedTask;
    }

    private JsonElement BuildPresentation() =>
        SnapshotActionChannel.CreatePresentation(AdditionalAttributes, false, null,
            WritePresentationProperties, WritePresentationSlots);

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);

    private Task DispatchCommand(CommandMessage message) =>
        message is { Name: "mdClick", ChildKey: { } key } && _enabledActions.Contains(key)
            ? OnAction.InvokeAsync(key) : Task.CompletedTask;
}
