using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>Interactive Server. Use one tooltip for each anchor.</remarks>
public sealed partial class MdTooltip : IAsyncDisposable
{
    private static readonly JsonElement NoMethodArgs = ControlMethodExchange.Arguments(null);
    private readonly ControlMethodExchange _methods = new("MdTooltip");
    private SnapshotActionChannel? _adapter;
    private bool _disposed;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <inheritdoc />
    protected override void OnParametersSet() => PrepareCatalogParameters();

    private void PrepareCatalogParameters()
    {
        if (string.IsNullOrWhiteSpace(AnchorId) || AnchorId.Any(char.IsWhiteSpace))
        {
            throw new ArgumentException("AnchorId must be a nonempty element ID without whitespace.", nameof(AnchorId));
        }

        if (Density is < -4 or > 0)
        {
            throw new ArgumentOutOfRangeException(nameof(Density), Density, "Density must be between -4 and 0.");
        }

        if (ShowDelay is < 0 or > int.MaxValue || HideDelay is < 0 or > int.MaxValue)
        {
            throw new ArgumentOutOfRangeException(nameof(ShowDelay), "Tooltip delays must fit the browser timer range.");
        }
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (RendererInfo is { IsInteractive: true, Name: "Server" } && ControlIdentity.Interactive)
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
        _disposed = true;
        _methods.Close();
        Dispose();
        return _adapter?.DisposeAsync() ?? ValueTask.CompletedTask;
    }

    private JsonElement BuildPresentation() =>
        SnapshotActionChannel.CreatePresentation(AdditionalAttributes, false, null,
            WritePresentationProperties, WritePresentationSlots);

    private Task DispatchCommand(CommandMessage message) =>
        message is { ChildKey: null, Payload.ValueKind: JsonValueKind.Null }
            ? message.Name switch
            {
                "mdOpen" => OnMdOpen.InvokeAsync(),
                "mdClose" => OnMdClose.InvokeAsync(),
                _ => Task.CompletedTask,
            }
            : Task.CompletedTask;

    private Task CallVoidMethodAsync(string name, JsonElement args, CancellationToken cancellationToken) =>
        InvokeAsync(() =>
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            var adapter = _adapter ?? throw new InvalidOperationException("The tooltip is not interactive.");
            return adapter.CallVoidMethodAsync(name, args, cancellationToken);
        });

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);
}
