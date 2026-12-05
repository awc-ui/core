using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;

namespace Awc.Blazor.Internal.Components;

internal sealed class ChartActionBinding(
    MdComponentBase component, IServiceProvider services, Func<JsonElement> presentation,
    Func<CommandMessage, Task> command, Func<Exception, Task> dispatchException, Action requestRender) : IAsyncDisposable
{
    internal static readonly JsonElement NoMethodArgs = ControlMethodExchange.Arguments(null);

    internal static IEnumerable<KeyValuePair<string, object>>? Layout(string? height) =>
        string.IsNullOrWhiteSpace(height) ? null : [new("data-awc-chart-height", height)];
    private readonly ControlMethodExchange _methods = new(component.GetType().Name);
    private SnapshotActionChannel? _adapter;
    private bool _disposed;

    private SnapshotActionChannel Adapter => _adapter ??= new(component, services, presentation,
        DispatchCommand, dispatchException, requestRender, methods: _methods);

    internal string AttachId => Adapter.AttachId;

    internal Task AfterRenderAsync(bool firstRender) => Adapter.AfterRenderAsync(firstRender);

    internal Task CallAsync(string name, JsonElement args, CancellationToken cancellationToken)
    {
        ObjectDisposedException.ThrowIf(_disposed, component);
        return Adapter.CallVoidMethodAsync(name, args, cancellationToken);
    }

    private Task DispatchCommand(CommandMessage message) =>
        _disposed || message.ChildKey is not null || message.Payload.ValueKind != JsonValueKind.Object
            ? Task.CompletedTask : command(message);

    internal static bool ReadIndex(JsonElement value, string name, out int index)
    {
        index = 0;
        return value.TryGetProperty(name, out var item) && item.ValueKind == JsonValueKind.Number &&
            item.TryGetInt32(out index) && index is >= 0 and < ChartDataWire.MaxPoints;
    }

    internal static bool ReadPoint(JsonElement payload, out int seriesIndex, out double? value)
    {
        value = null;
        if (!ReadIndex(payload, "seriesIndex", out seriesIndex) || !payload.TryGetProperty("value", out var item))
            return false;
        if (item.ValueKind == JsonValueKind.Null) return true;
        if (item.ValueKind != JsonValueKind.Number || !item.TryGetDouble(out var number) || !double.IsFinite(number))
            return false;
        value = number;
        return true;
    }

    internal static bool ReadZoom(JsonElement payload, out int start, out int end, out bool reset)
    {
        end = 0;
        reset = false;
        if (!ReadIndex(payload, "startIndex", out start) || !ReadIndex(payload, "endIndex", out end) || start > end ||
            !payload.TryGetProperty("reset", out var item) || item.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
            return false;
        reset = item.GetBoolean();
        return true;
    }

    public ValueTask DisposeAsync()
    {
        if (_disposed) return ValueTask.CompletedTask;
        _disposed = true;
        _methods.Close();
        return _adapter?.DisposeAsync() ?? ValueTask.CompletedTask;
    }
}
