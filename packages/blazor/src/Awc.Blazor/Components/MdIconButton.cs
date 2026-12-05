using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>
/// Support is limited to Interactive Server rendering.
/// Core updates selection on toggle activation. To mirror that value in managed state, assign
/// <see cref="MdIconButtonClickEventArgs.Selected"/> in <see cref="OnMdClick"/> to the state
/// passed to <see cref="Selected"/>.
/// </remarks>
public sealed partial class MdIconButton : IAsyncDisposable
{
    private SnapshotActionChannel? _adapter;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>Vetoes activation synchronously in the browser before selection, command delivery, or navigation.</summary>
    [Parameter] public bool CancelClick { get; set; }

    /// <summary>Uses Core navigation for eligible links instead of routing through Blazor.</summary>
    [Parameter] public bool DisableEnhancedNavigation { get; set; }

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
        SnapshotActionChannel.CreatePresentation(AdditionalAttributes, CancelClick, DisableEnhancedNavigation,
            WritePresentationProperties, WritePresentationSlots);

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);

    private Task DispatchCommand(CommandMessage message)
    {
        if (message.Name != "mdClick" || message.ChildKey is not null
            || message.Payload.ValueKind != JsonValueKind.Object
            || !message.Payload.TryGetProperty("detail", out var detail)
            || detail.ValueKind != JsonValueKind.Object
            || !detail.TryGetProperty("selected", out var selected)
            || selected.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
        {
            return Task.CompletedTask;
        }

        return OnMdClick.InvokeAsync(new MdIconButtonClickEventArgs { Selected = selected.GetBoolean() });
    }
}
