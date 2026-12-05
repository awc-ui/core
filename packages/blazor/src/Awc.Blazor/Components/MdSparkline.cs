using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>Interactive Server.</remarks>
public sealed partial class MdSparkline : IAsyncDisposable
{
    private static readonly JsonElement NoMethodArgs = ControlMethodExchange.Arguments(null);
    private readonly ControlMethodExchange _methods = new("MdSparkline");
    private SnapshotActionChannel? _adapter;
    private bool _disposed;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (!RendererInfo.IsInteractive)
        {
            RenderShell(builder);
            return;
        }

        if (RendererInfo is not { IsInteractive: true, Name: "Server" }) return;

        _adapter ??= new SnapshotActionChannel(this, Services, BuildPresentation, DispatchCommand,
            DispatchExceptionAsync, StateHasChanged, methods: _methods);
        RenderShell(builder, _adapter.AttachId);
    }

    /// <inheritdoc />
    protected override Task OnAfterRenderAsync(bool firstRender) =>
        _adapter?.AfterRenderAsync(firstRender) ?? Task.CompletedTask;

    private JsonElement BuildPresentation() =>
        SnapshotActionChannel.CreatePresentation(AdditionalAttributes, false, null,
            WritePresentationProperties, WritePresentationSlots);

    private Task DispatchCommand(CommandMessage message) => InvokeAsync(() =>
    {
        if (_disposed || message.Name != "mdSparkClick" || message.ChildKey is not null ||
            message.Payload.ValueKind != JsonValueKind.Object ||
            !message.Payload.TryGetProperty("dataIndex", out var index) || index.ValueKind != JsonValueKind.Number ||
            !index.TryGetInt32(out var dataIndex) || dataIndex is < 0 or >= ChartDataWire.MaxPoints ||
            !message.Payload.TryGetProperty("value", out var value)) return Task.CompletedTask;

        if (value.ValueKind == JsonValueKind.Null)
            return OnMdSparkClick.InvokeAsync(new() { DataIndex = dataIndex, Value = null });

        return value.ValueKind == JsonValueKind.Number && value.TryGetDouble(out var number) && double.IsFinite(number)
            ? OnMdSparkClick.InvokeAsync(new() { DataIndex = dataIndex, Value = number })
            : Task.CompletedTask;
    });

    private Task CallVoidMethodAsync(string name, JsonElement args, CancellationToken cancellationToken) =>
        InvokeAsync(() =>
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            var adapter = _adapter ?? throw new InvalidOperationException("The sparkline is not interactive.");
            return adapter.CallVoidMethodAsync(name, args, cancellationToken);
        });

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);

    /// <inheritdoc />
    public ValueTask DisposeAsync()
    {
        if (_disposed) return ValueTask.CompletedTask;
        _disposed = true;
        _methods.Close();
        Dispose();
        return _adapter?.DisposeAsync() ?? ValueTask.CompletedTask;
    }
}
