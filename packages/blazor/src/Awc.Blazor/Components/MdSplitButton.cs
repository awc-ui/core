using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>Support is limited to Interactive Server rendering.</remarks>
public sealed partial class MdSplitButton : IAsyncDisposable
{
    private SnapshotActionChannel? _adapter;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>Vetoes either segment's activation synchronously in the browser, before a managed command or trailing toggle.</summary>
    [Parameter] public bool CancelClick { get; set; }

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
        SnapshotActionChannel.CreatePresentation(AdditionalAttributes, CancelClick, null,
            WritePresentationProperties, WritePresentationSlots);

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);

    private Task DispatchCommand(CommandMessage message)
    {
        if (message.ChildKey is not null || message.Payload.ValueKind != JsonValueKind.Object
            || !message.Payload.TryGetProperty("detail", out var detail)
            || detail.ValueKind != JsonValueKind.Object)
        {
            return Task.CompletedTask;
        }

        // The browser admits commands against the snapshot active at activation time.
        switch (message.Name)
        {
            case "mdLeadingClick" when !detail.EnumerateObject().MoveNext():
                return OnMdLeadingClick.InvokeAsync(new MdSplitButtonLeadingClickEventArgs());
            case "mdTrailingClick" when detail.TryGetProperty("checked", out var value)
                && value.ValueKind is JsonValueKind.True or JsonValueKind.False:
                return OnMdTrailingClick.InvokeAsync(new MdSplitButtonTrailingClickEventArgs { Checked = value.GetBoolean() });
            default:
                return Task.CompletedTask;
        }
    }
}
