using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>Interactive Server support without prerendering.</remarks>
public sealed partial class MdSnackbar : IAsyncDisposable
{
    private readonly ControlMethodExchange _methods = new(nameof(MdSnackbar));
    private SnapshotActionChannel? _adapter;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>Reports that exit motion and conditional focus restoration have finished.</summary>
    [Parameter] public EventCallback OnClosed { get; set; }

    /// <summary>Opens the attached snackbar. Returns false if it is already open or closing.</summary>
    public Task<bool> ShowAsync(CancellationToken cancellationToken = default) =>
        CallAsync("show", null, cancellationToken);

    /// <summary>Requests dismissal. OnClosed reports completion of the exit.</summary>
    public Task<bool> HideAsync(MdSnackbarCloseReason reason = MdSnackbarCloseReason.Close,
        CancellationToken cancellationToken = default) =>
        CallAsync("hide", reason switch
        {
            MdSnackbarCloseReason.Auto => "auto",
            MdSnackbarCloseReason.Action => "action",
            MdSnackbarCloseReason.Close => "close",
            _ => throw new ArgumentOutOfRangeException(nameof(reason)),
        }, cancellationToken);

    private async Task<bool> CallAsync(string name, string? argument, CancellationToken cancellationToken)
    {
        var admitted = false;
        await InvokeAsync(async () =>
        {
            var adapter = _adapter ?? throw new InvalidOperationException("MdSnackbar must be mounted in Interactive Server.");
            admitted = await adapter.CallBooleanMethodAsync(name, argument, cancellationToken);
        });
        return admitted;
    }

    /// <inheritdoc />
    protected override Task OnInitializedAsync()
    {
        if (RendererInfo.IsInteractive && RendererInfo.Name != "Server")
        {
            throw new InvalidOperationException("MdSnackbar requires Interactive Server.");
        }

        return base.OnInitializedAsync();
    }

    /// <inheritdoc />
    protected override void OnParametersSet() => PrepareCatalogParameters();

    private void PrepareCatalogParameters()
    {
        ArgumentOutOfRangeException.ThrowIfNegative(AutoHideDuration);
        if (Density is < -4 or > 0) throw new ArgumentOutOfRangeException(nameof(Density));
        if (Closeable && string.IsNullOrWhiteSpace(DismissLabel))
        {
            throw new ArgumentException("A closeable snackbar requires a dismiss label.", nameof(DismissLabel));
        }

        Message ??= "";
        Action ??= "";
        DismissLabel ??= "Dismiss";
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (ControlIdentity.Interactive)
        {
            _adapter ??= new SnapshotActionChannel(this, Services, BuildPresentation, DispatchCommand,
                DispatchExceptionAsync, StateHasChanged, methods: _methods);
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
        if (message.ChildKey is not null) return Task.CompletedTask;
        return message.Name switch
        {
            "mdOpen" => OnMdOpen.InvokeAsync(),
            "mdAction" => OnMdAction.InvokeAsync(),
            "mdClose" when ReadReason(message.Payload) is { } reason =>
                OnMdClose.InvokeAsync(new MdSnackbarCloseEventArgs { Reason = reason }),
            "closed" => OnClosed.InvokeAsync(),
            _ => Task.CompletedTask,
        };
    }

    private static string? ReadReason(JsonElement payload) =>
        payload.ValueKind == JsonValueKind.Object && payload.TryGetProperty("reason", out var value) &&
        value.ValueKind == JsonValueKind.String && value.GetString() is "auto" or "action" or "close"
            ? value.GetString()
            : null;
}

/// <summary>Core's reason for closing a snackbar.</summary>
public enum MdSnackbarCloseReason
{
    /// <summary>The auto-hide timer elapsed.</summary>
    Auto,
    /// <summary>The application requested dismissal for an action.</summary>
    Action,
    /// <summary>The snackbar was dismissed with its close control or explicitly hidden.</summary>
    Close,
}
