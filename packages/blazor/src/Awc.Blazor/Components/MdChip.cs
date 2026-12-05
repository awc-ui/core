using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>
/// Support is limited to Interactive Server rendering.
/// Provide a nonempty <see cref="Label"/> for the visible text and accessible name.
/// When <see cref="Selected"/> is a boolean, set it to <see cref="MdChipSelectEventArgs.Selected"/>
/// from <see cref="OnMdSelect"/> to accept a selection proposal. A null value leaves selection
/// to Core. Remove an item from the keyed Razor collection to accept an <see cref="OnMdRemove"/> request.
/// </remarks>
public sealed partial class MdChip : IAsyncDisposable
{
    private SnapshotActionChannel? _adapter;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (ControlIdentity.Interactive)
        {
            _adapter ??= new SnapshotActionChannel(this, Services, BuildPresentation, DispatchCommand,
                DispatchExceptionAsync, StateHasChanged);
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

    private Task DispatchCommand(CommandMessage message)
    {
        if (message.ChildKey is not null || message.Payload.ValueKind != JsonValueKind.Object
            || !message.Payload.TryGetProperty("detail", out var detail) || detail.ValueKind != JsonValueKind.Object)
        {
            return Task.CompletedTask;
        }

        if (message.Name == "mdSelect" && detail.TryGetProperty("selected", out var selected)
            && selected.ValueKind is JsonValueKind.True or JsonValueKind.False)
        {
            return OnMdSelect.InvokeAsync(new MdChipSelectEventArgs { Selected = selected.GetBoolean() });
        }

        if (detail.EnumerateObject().MoveNext())
        {
            return Task.CompletedTask;
        }

        return message.Name switch
        {
            "mdClick" => OnMdClick.InvokeAsync(new MdChipClickEventArgs()),
            "mdRemove" => OnMdRemove.InvokeAsync(new MdChipRemoveEventArgs()),
            _ => Task.CompletedTask,
        };
    }
}
