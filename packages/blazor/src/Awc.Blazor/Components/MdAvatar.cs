using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>Support is limited to Interactive Server rendering.</remarks>
public sealed partial class MdAvatar : IAsyncDisposable
{
    private SnapshotActionChannel? _adapter;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (ControlIdentity.Interactive)
        {
            _adapter ??= new SnapshotActionChannel(this, Services, BuildPresentation, null,
                DispatchExceptionAsync, StateHasChanged, dispatchNotification: DispatchNotification);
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

    private static void WriteLiteral(Utf8JsonWriter json, string name, object value) =>
        json.WriteString(name, (string)value);

    private Task DispatchNotification(NotificationMessage message)
    {
        if (message.ChildKey is not null || message.Payload.ValueKind != JsonValueKind.Object
            || !message.Payload.TryGetProperty("detail", out var detail) || detail.ValueKind != JsonValueKind.Object
            || !detail.TryGetProperty("src", out var source) || source.ValueKind != JsonValueKind.String
            || source.GetString() is not { Length: > 0 } src)
        {
            return Task.CompletedTask;
        }

        // The browser admits each notification against the snapshot active when it occurred.
        return message.Name switch
        {
            "mdLoad" => OnMdLoad.InvokeAsync(new MdAvatarLoadEventArgs { Src = src }),
            "mdError" => OnMdError.InvokeAsync(new MdAvatarErrorEventArgs { Src = src }),
            _ => Task.CompletedTask,
        };
    }
}
