using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>Support is limited to Interactive Server rendering.</remarks>
public sealed partial class MdButtonGroup : IAsyncDisposable
{
    private SnapshotActionChannel? _adapter;
    private IReadOnlyList<ChildEntry> _children = [];

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>The buttons in display order, keyed by their unique values.</summary>
    [Parameter] public IReadOnlyList<MdButtonGroupItem> Items { get; set; } = [];

    /// <inheritdoc />
    protected override void OnParametersSet() => PrepareCatalogParameters();

    private void PrepareCatalogParameters()
    {
        ArgumentNullException.ThrowIfNull(Items);
        var keys = new HashSet<string>(StringComparer.Ordinal);
        var children = new ChildEntry[Items.Count];
        for (var index = 0; index < children.Length; index++)
        {
            var item = Items[index];
            if (item is null || string.IsNullOrEmpty(item.Value)
                || !ProtocolValidator.IsWellFormed(item.Value) || !keys.Add(item.Value))
            {
                throw new ArgumentException($"Item at index {index} must have a nonempty, well-formed, unique Value.", nameof(Items));
            }

            if (string.IsNullOrWhiteSpace(item.Label))
            {
                throw new ArgumentException($"Item at index {index} must have a nonblank Label.", nameof(Items));
            }

            if (item.IconOnly && string.IsNullOrWhiteSpace(item.Icon))
            {
                throw new ArgumentException($"Icon-only item at index {index} must have a nonblank Icon.", nameof(Items));
            }

            children[index] = new ChildEntry(item.Value, WriteItemData(item));
        }

        _children = children;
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

    internal static JsonElement WriteItemData(MdButtonGroupItem item, string? slot = null)
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteString("label", item.Label);
            json.WriteString("icon", item.Icon);
            json.WriteBoolean("iconOnly", item.IconOnly);
            json.WriteBoolean("disabled", item.Disabled);
            json.WriteBoolean("initiallySelected", item.InitiallySelected);
            if (slot is not null)
            {
                json.WriteString("slot", slot);
            }
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return document.RootElement.Clone();
    }

    private Task DispatchCommand(CommandMessage message)
    {
        if (message.Name != "mdSelectionChange" || message.ChildKey is not null
            || message.Payload.ValueKind != JsonValueKind.Object
            || !message.Payload.TryGetProperty("detail", out var detail)
            || detail.ValueKind != JsonValueKind.Object
            || !TryReadValues(detail, "values", out var values)
            || !TryReadValues(detail, "added", out var added)
            || !TryReadValues(detail, "removed", out var removed))
        {
            return Task.CompletedTask;
        }

        return OnMdSelectionChange.InvokeAsync(new MdButtonGroupSelectionChangeEventArgs
        {
            Values = values,
            Added = added,
            Removed = removed,
        });
    }

    private static bool TryReadValues(JsonElement detail, string name, out string[] values)
    {
        values = [];
        if (!detail.TryGetProperty(name, out var array) || array.ValueKind != JsonValueKind.Array)
        {
            return false;
        }

        var result = new string[array.GetArrayLength()];
        var index = 0;
        foreach (var item in array.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.String)
            {
                return false;
            }

            result[index++] = item.GetString()!;
        }

        values = result;
        return true;
    }
}
