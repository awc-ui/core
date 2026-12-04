using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.JSInterop;

namespace Awc.Blazor.Internal.Components;

internal sealed record RadioRegistration(string Key, string Instance, JsonElement Data,
    Func<bool> IsLive, Func<string, JsonElement, Task> Notify);

/// <summary>One renderer-owned radio selection and command channel.</summary>
internal sealed class RadioPreviewSession(string component, IAwcDiagnostics diagnostics,
    Func<Func<Task>, Task> dispatch, Func<string?, Task> changed) : IControlChannelHandler, IAsyncDisposable
{
    private readonly ControlMethodExchange _methods = new(component);
    private JsControlChannel? _channel;
    private SnapshotMessage? _snapshot;
    private IReadOnlyDictionary<string, RadioRegistration> _members = new Dictionary<string, RadioRegistration>();
    private string? _selected;
    private string? _lastParameter;
    private long _generation;
    private long _revision;
    private long _lastSelection;
    private SubmitWatermark? _accepted;
    private readonly HashSet<SubmitWatermark> _pending = [];
    private long? _resetInProgress;
    private bool _initialized;
    private bool _methodsReady;
    private bool _disposed;

    internal async Task<ControlConnectResult> ConnectAsync(IJSObjectReference module, string id, string environment, string attachId)
    {
        if (_disposed) return ControlConnectResult.Disposed;
        var channel = new JsControlChannel(module, id, this, diagnostics);
        _channel = channel;
        try
        {
            var result = await channel.ConnectAsync(environment, ScriptVerbosity.Warning, attachId);
            if (result == ControlConnectResult.Connected && !_disposed)
            {
                _methodsReady = true;
                if (_snapshot is { } snapshot) await channel.SendAsync(snapshot);
                if (_disposed) return ControlConnectResult.Disposed;
                _methods.Activate(channel);
                return ControlConnectResult.Connected;
            }

            return _disposed ? ControlConnectResult.Disposed : result;
        }
        catch
        {
            _methodsReady = false;
            throw;
        }
        finally
        {
            if (_disposed || !_methodsReady)
            {
                if (ReferenceEquals(_channel, channel)) _channel = null;
                await channel.DisposeAsync();
            }
        }
    }

    // Invalidate the previous binding as soon as the renderer receives parameters.
    // AfterRender can be delayed by the browser's render-batch acknowledgement.
    internal void ReceiveParameter(string? parameter, bool rebound, bool reset = false)
    {
        if (_disposed) return;
        var parameterChanged = !StringComparer.Ordinal.Equals(_lastParameter, parameter);
        if (!_initialized || rebound || reset ||
            (parameterChanged && !StringComparer.Ordinal.Equals(_selected, parameter)))
        {
            _selected = parameter;
            _initialized = true;
            _generation++;
        }
        _lastParameter = parameter;
    }

    internal Task PublishAsync(string name, IReadOnlyList<RadioRegistration> registrations)
    {
        if (_disposed) return Task.CompletedTask;
        var members = new Dictionary<string, RadioRegistration>(StringComparer.Ordinal);
        foreach (var member in registrations)
        {
            if (!members.TryAdd(member.Key, member))
                throw new InvalidOperationException("Each MdRadio in a group must have a unique Key.");
        }

        if (_snapshot?.Generation == _generation && _selected is { } key && _members.TryGetValue(key, out var previous) &&
            (!members.TryGetValue(key, out var current) || current.Instance != previous.Instance))
        {
            _selected = null;
        }

        _members = members;
        var presentation = Presentation(name, _selected);
        var children = ProjectChildren(registrations);
        if (_snapshot is { } snapshot && snapshot.Generation == _generation &&
            ReadString(snapshot.Presentation, "name") == name && SameChildren(snapshot.Children!, children))
        {
            return Task.CompletedTask;
        }

        var next = new SnapshotMessage(_generation, ++_revision, presentation, children);
        _snapshot = next;
        return _methodsReady && _channel is { } channel ? channel.SendAsync(next).AsTask() : Task.CompletedTask;
    }

    internal static JsonElement Presentation(string name, string? selected) => Object(json =>
    {
        json.WriteString("name", name);
        json.WriteString("selected", selected);
    });

    internal static ChildEntry[] ProjectChildren(IReadOnlyList<RadioRegistration> registrations)
    {
        var keys = new HashSet<string>(StringComparer.Ordinal);
        return [.. registrations.Select(member =>
        {
            if (!keys.Add(member.Key))
                throw new InvalidOperationException("Each MdRadio in a group must have a unique Key.");
            return new ChildEntry(member.Key, member.Data);
        })];
    }

    internal async Task ResetAsync(string? value, Func<Task> publish, Func<string?, Task> deliver)
    {
        var changed = !StringComparer.Ordinal.Equals(_selected, value);
        ReceiveParameter(value, rebound: false, reset: true);
        var generation = _generation;
        if (changed) _resetInProgress = generation;
        try
        {
            var applied = publish();
            var updated = changed ? deliver(value) : Task.CompletedTask;
            await Task.WhenAll(applied, updated);
        }
        finally
        {
            if (_resetInProgress == generation) _resetInProgress = null;
        }
    }

    internal async Task<JsonElement> CallAsync(string name, string key, string instance, JsonElement args, CancellationToken token)
    {
        using var readiness = CancellationTokenSource.CreateLinkedTokenSource(token);
        readiness.CancelAfter(TimeSpan.FromSeconds(15));
        JsControlChannel channel;
        try
        {
            channel = await _methods.GetChannelAsync(readiness.Token);
        }
        catch (OperationCanceledException) when (!token.IsCancellationRequested)
        {
            throw new AwcMethodNotReadyException(name);
        }

        if (_disposed || !Matches(key, instance) || _snapshot is null)
            throw new AwcMethodNotReadyException(name);

        var generation = _generation;
        var revision = _revision;
        var arguments = Write(json =>
        {
            json.WriteStartArray();
            json.WriteNumberValue(generation);
            json.WriteNumberValue(revision);
            json.WriteStringValue(key);
            json.WriteStringValue(instance);
            foreach (var argument in args.EnumerateArray()) argument.WriteTo(json);
            json.WriteEndArray();
        });
        var result = await _methods.CallAsync(channel, name, arguments, TimeSpan.FromSeconds(15), token);
        if (!Current(generation, revision) || !Matches(key, instance))
            throw new AwcMethodNotReadyException(name);

        return result;
    }

    public async ValueTask<ToScriptMessage?> HandleAsync(ToDotNetMessage message)
    {
        ToScriptMessage? reply = null;
        await dispatch(async () =>
        {
            if (_disposed) return;
            if (message is SubmitRequestedMessage submit)
            {
                var ready = _snapshot?.Generation == _generation && _resetInProgress != _generation &&
                    !_pending.Any(command => command.BindingGeneration == _generation) &&
                    (submit.After is null || (_accepted == submit.After &&
                        Current(submit.After.BindingGeneration, submit.After.BaseRevision)));
                reply = new SubmitDecisionMessage(submit.FormKey, ready ? SubmitDecision.Release : SubmitDecision.Hold);
                return;
            }

            await HandleOnRendererAsync(message);
        });
        return reply;
    }

    private async Task HandleOnRendererAsync(ToDotNetMessage message)
    {
        if (_disposed) return;
        if (message is MethodResultMessage result)
        {
            _methods.Receive(result);
            return;
        }

        if (message is not CommandMessage command || command.Payload.ValueKind != JsonValueKind.Object ||
            !ReadNumber(command.Payload, "generation", out var generation) ||
            !ReadNumber(command.Payload, "revision", out var revision) || !Current(generation, revision))
            return;

        if (command.Name == "radioReset")
        {
            if (!ReadNumber(command.Payload, "sequence", out var sequence) || sequence <= _lastSelection) return;
            if (command.ChildKey is { } resetKey && !Matches(resetKey, ReadString(command.Payload, "instance"))) return;
            await CompleteSelectionAsync(generation, revision, sequence, async () =>
            {
                if (_selected != command.ChildKey)
                {
                    _selected = command.ChildKey;
                    await changed(_selected);
                }
                return command.ChildKey is not { } target || Matches(target, ReadString(command.Payload, "instance"));
            });
            return;
        }

        if (command.ChildKey is not { } key || !_members.TryGetValue(key, out var member) ||
            member.Instance != ReadString(command.Payload, "instance") || !member.IsLive())
            return;

        var detail = command.Payload.TryGetProperty("detail", out var value) ? value : default;
        if (command.Name != "mdChange")
        {
            await member.Notify(command.Name, detail);
            return;
        }

        if (!ReadNumber(command.Payload, "sequence", out var editSequence) || editSequence <= _lastSelection ||
            member.Data.GetProperty("disabled").GetBoolean() || member.Data.GetProperty("softDisabled").GetBoolean())
            return;

        await CompleteSelectionAsync(generation, revision, editSequence, async () =>
        {
            if (_selected != key)
            {
                _selected = key;
                await changed(key);
            }

            // An application callback can yield while a reset, rebind or removal publishes.
            if (!Current(generation, revision) || editSequence != _lastSelection ||
                !_members.TryGetValue(key, out var live) || live.Instance != member.Instance || !live.IsLive())
                return false;

            await live.Notify(command.Name, live.Data.GetProperty("value"));
            return live.IsLive();
        });
    }

    private async Task CompleteSelectionAsync(long generation, long revision, long sequence, Func<Task<bool>> apply)
    {
        _lastSelection = sequence;
        var watermark = new SubmitWatermark(generation, revision, sequence);
        _pending.Add(watermark);
        try
        {
            if (await apply() && Current(generation, revision) && sequence == _lastSelection)
                _accepted = watermark;
        }
        finally
        {
            _pending.Remove(watermark);
        }
    }

    public async ValueTask DisposeAsync()
    {
        if (_disposed) return;
        _disposed = true;
        _methods.Close();
        _members = new Dictionary<string, RadioRegistration>();
        if (_channel is { } channel) await channel.DisposeAsync();
    }

    private bool Current(long generation, long revision) => !_disposed && generation == _generation && revision == _revision;
    private bool Matches(string key, string? instance) =>
        _members.TryGetValue(key, out var member) && member.Instance == instance && member.IsLive();

    private static bool SameChildren(IReadOnlyList<ChildEntry> left, IReadOnlyList<ChildEntry> right) =>
        left.Count == right.Count && left.Zip(right).All(pair =>
            pair.First.Key == pair.Second.Key && JsonElement.DeepEquals(pair.First.Data, pair.Second.Data));

    private static bool ReadNumber(JsonElement value, string name, out long number)
    {
        number = 0;
        return value.TryGetProperty(name, out var field) && field.ValueKind == JsonValueKind.Number &&
            field.TryGetInt64(out number) && number >= 0;
    }

    internal static string? ReadString(JsonElement value, string name) =>
        value.TryGetProperty(name, out var field) && field.ValueKind == JsonValueKind.String ? field.GetString() : null;

    internal static bool IsPresentationAttribute(string key) =>
        key is "id" or "class" or "style" or "title" or "dir" or "lang" or "hidden" or "inert" or
        "aria-label" or "aria-labelledby" or "aria-describedby" or "aria-errormessage" ||
        (key.Length > 5 && key.StartsWith("data-", StringComparison.Ordinal) &&
         !key.StartsWith("data-awc-", StringComparison.Ordinal) &&
         key.All(character => char.IsAsciiLetterLower(character) || char.IsAsciiDigit(character) ||
             character is '_' or '.' or ':' or '-'));

    internal static void WriteAttributes(Utf8JsonWriter json, IReadOnlyDictionary<string, object>? attributes)
    {
        json.WriteStartObject("attributes");
        if (attributes is not null)
        {
            foreach (var (name, value) in attributes)
            {
                var key = name.ToLowerInvariant();
                if (IsPresentationAttribute(key) && value is string text) json.WriteString(key, text);
                else if (key is "hidden" or "inert" && value is true) json.WriteString(key, "");
            }
        }
        json.WriteEndObject();
    }

    internal static JsonElement Object(Action<Utf8JsonWriter> fields) => Write(json =>
    {
        json.WriteStartObject();
        fields(json);
        json.WriteEndObject();
    });

    private static JsonElement Write(Action<Utf8JsonWriter> write)
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer)) write(json);
        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return document.RootElement.Clone();
    }
}
