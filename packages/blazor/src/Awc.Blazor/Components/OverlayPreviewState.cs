using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Internal.Protocol;

namespace Awc.Blazor.Internal.Components;

internal sealed class OverlayPreviewState
{
    private long _revision;
    private long _lastCompletedClose = -1;

    public bool Open { get; private set; }

    public bool SetOpen(bool open)
    {
        var changed = Open != open;
        _revision++;
        Open = open;
        return changed;
    }

    // Open is a revisioned overlay command state. It has no form value or EditContext.
    public Task ApplyOpen(bool open, Action<bool> setParameter, Func<bool, Task> report, Action render)
    {
        var changed = SetOpen(open);
        setParameter(open);
        var notification = changed ? report(open) : Task.CompletedTask;
        render();
        return notification;
    }

    public ChildEntry[] Snapshot(bool blockUserClose, string? text, string? actionLabel)
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteBoolean("open", Open);
            json.WriteNumber("revision", _revision);
            json.WriteBoolean("blockUserClose", blockUserClose);
            json.WriteString("text", text ?? "");
            json.WriteString("actionLabel", actionLabel ?? "");
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return [new("overlay-state", document.RootElement.Clone())];
    }

    public bool IsCurrent(CommandMessage message) =>
        message.ChildKey is null && message.Payload.ValueKind == JsonValueKind.Object &&
        message.Payload.TryGetProperty("revision", out var revision) && revision.ValueKind == JsonValueKind.Number &&
        revision.TryGetInt64(out var number) && number == _revision;

    public bool TryComplete()
    {
        if (Open || _lastCompletedClose == _revision)
        {
            return false;
        }

        _lastCompletedClose = _revision;
        return true;
    }

    public static string? ReadReason(JsonElement payload) =>
        payload.TryGetProperty("reason", out var reason) && reason.ValueKind == JsonValueKind.String
            ? reason.GetString()
            : null;
}
