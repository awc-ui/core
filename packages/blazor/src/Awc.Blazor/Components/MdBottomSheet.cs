using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>Prototype Shell support is limited to Interactive Server.</remarks>
public sealed partial class MdBottomSheet : IAsyncDisposable, IAttributeSplatSnapshot
{
    private static readonly JsonElement NoMethodArgs = ControlMethodExchange.Arguments(null);
    private readonly ControlMethodExchange _methods = new(nameof(MdBottomSheet));
    private SnapshotActionChannel? _adapter;
    private readonly OverlayPreviewState _state = new();
    private bool _disposed;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>The open state controlled by the app.</summary>
    [Parameter] public bool Open { get; set; }

    /// <summary>Updates the bound open state when a user close is accepted or ResetAsync changes it.</summary>
    [Parameter] public EventCallback<bool> OpenChanged { get; set; }

    /// <summary>Rejects user close requests synchronously in the browser.</summary>
    [Parameter] public bool BlockUserClose { get; set; }

    /// <summary>Plain text displayed in the body.</summary>
    [Parameter] public string Text { get; set; } = "";

    /// <summary>Optional label for one typed body action.</summary>
    [Parameter] public string BodyActionLabel { get; set; } = "";

    /// <summary>Invoked when the typed body action is activated.</summary>
    [Parameter] public EventCallback OnBodyAction { get; set; }

    /// <summary>Reports the reason of an accepted user close after updating the bound state.</summary>
    [Parameter] public EventCallback<MdSheetCloseReason> OnCloseRequested { get; set; }

    /// <summary>Signals when Core's exit motion has finished and the sheet can be removed.</summary>
    [Parameter] public EventCallback OnClosed { get; set; }

    /// <summary>Applies an authoritative state and invalidates earlier browser requests, even for an equal value.</summary>
    public Task ResetAsync(bool open) => InvokeAsync(() =>
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        return ApplyOpen(open);
    });

    /// <summary>Waits for the browser's current overlay cycle to finish. Completes immediately when the overlay is idle.</summary>
    public Task WhenClosedAsync(CancellationToken cancellationToken = default) =>
        InvokeAsync(() =>
        {
            var adapter = _adapter ?? throw new InvalidOperationException("MdBottomSheet must be mounted in Interactive Server.");
            return adapter.CallVoidMethodAsync("whenClosed", NoMethodArgs, cancellationToken);
        });

    /// <inheritdoc />
    protected override void OnParametersSet() => PrepareCatalogParameters();

    private void PrepareCatalogParameters()
    {
        if (Open != _state.Open)
        {
            _state.SetOpen(Open);
        }
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (RendererInfo is { IsInteractive: true, Name: "Server" })
        {
            _adapter ??= new SnapshotActionChannel(this, Services, BuildPresentation, DispatchCommand,
                DispatchExceptionAsync, StateHasChanged, buildChildren: PreviewState, methods: _methods);
        }

        RenderShell(builder, _adapter?.AttachId);
    }

    /// <inheritdoc />
    protected override Task OnAfterRenderAsync(bool firstRender) =>
        _adapter?.AfterRenderAsync(firstRender) ?? Task.CompletedTask;

    /// <inheritdoc />
    public ValueTask DisposeAsync()
    {
        _disposed = true;
        Dispose();
        return _adapter?.DisposeAsync() ?? ValueTask.CompletedTask;
    }

    private Task ApplyOpen(bool open) =>
        _state.ApplyOpen(open, value => Open = value, OpenChanged.InvokeAsync, StateHasChanged);

    private ChildEntry[] PreviewState() => _state.Snapshot(BlockUserClose, Text, BodyActionLabel);

    private Task DispatchCommand(CommandMessage message) => InvokeAsync(async () =>
    {
        if (_disposed || !_state.IsCurrent(message))
        {
            return;
        }

        switch (message.Name)
        {
            case "overlayBodyAction" when _state.Open && !string.IsNullOrEmpty(BodyActionLabel):
                await OnBodyAction.InvokeAsync();
                break;
            case "overlayCloseRequest" when _state.Open && !BlockUserClose && ReadReason(message.Payload) is { } reason:
                await ApplyOpen(false);
                await OnCloseRequested.InvokeAsync(reason);
                break;
            case "overlayClosed" when _state.TryComplete():
                await OnClosed.InvokeAsync();
                break;
        }
    });

    private static MdSheetCloseReason? ReadReason(JsonElement payload) => OverlayPreviewState.ReadReason(payload) switch
    {
        "escape" => MdSheetCloseReason.Escape,
        "scrim" => MdSheetCloseReason.Scrim,
        "close-button" => MdSheetCloseReason.CloseButton,
        "drag" => MdSheetCloseReason.Drag,
        _ => null,
    };

    private JsonElement BuildPresentation() =>
        SnapshotActionChannel.CreatePresentation(AdditionalAttributes, false, null,
            WritePresentationProperties, WritePresentationSlots);

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);
}
