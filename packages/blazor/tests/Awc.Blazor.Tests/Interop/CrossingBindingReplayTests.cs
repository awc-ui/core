using System.Text.Json;
using System.Text.Json.Nodes;
using Awc.Blazor.Internal.Binding;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Protocol;
using Xunit;

namespace Awc.Blazor.Tests.Interop;

// Story 1.15 (AD-6, AD-7): the crossing traces of Story 1.14, replayed from the .NET side with one
// binding core per .NET connection. Each recorded binding decision (the superseded outcomes, the s1
// acknowledgement, and the accepted Edit after the reconnect) must equal the core's, and each trace's
// last Edit is Delivered. The traces record transport stateVersions; the core's own messages are
// compared without them.
public sealed class CrossingBindingReplayTests
{
    // One .NET connection: its channel, handler, and binding core over a model.
    private sealed class Connection
    {
        internal Connection(RecordingModule module, string controlId, RecordingDiagnostics diagnostics)
        {
            var deferred = new DeferredChannel();
            Key = BindingKey.ForControl(controlId, "Value");
            Value = new BoundValueDelivery<string?>(deferred, StringWireValueConverter.Instance, Key, Model, Deliver);
            var handler = new ControlMessageHandler(diagnostics, exception =>
            {
                Faults.Add(exception);
                return Task.CompletedTask;
            }, Value);
            Channel = new JsControlChannel(module, controlId, handler, diagnostics);
            deferred.Target = Channel;
        }

        internal List<Exception> Faults { get; } = [];

        internal BindingKey Key { get; private set; }

        internal string? Model { get; private set; }

        internal List<string?> Delivered { get; } = [];

        internal BoundValueDelivery<string?> Value { get; }

        internal JsControlChannel Channel { get; }

        /// <summary>When set, the parent re-renders inside <c>ValueChanged</c>, as Blazor does after its synchronous part.</summary>
        internal bool RenderOnDelivery { get; set; }

        internal Task Deliver(string? value)
        {
            Model = value;
            Delivered.Add(value);
            if (RenderOnDelivery)
            {
                RenderOnDelivery = false;
                var render = Value.ReceiveAsync(Key, Model, Deliver);
                Assert.True(render.IsCompletedSuccessfully);
            }

            return Task.CompletedTask;
        }

        // A regeneration: the parent binds a different model, so the key changes.
        internal ValueTask RegenerateAsync()
        {
            Key = BindingKey.ForField(new object(), "Value");
            return Value.ReceiveAsync(Key, Model, Deliver);
        }
    }

    private static JsonObject WithoutStateVersion(JsonElement message)
    {
        var node = JsonNode.Parse(message.GetRawText())!.AsObject();
        node.Remove("stateVersion");
        return node;
    }

    private static void AssertSameDecision(JsonElement recorded, string actualJson, string where)
    {
        using var actual = JsonDocument.Parse(actualJson);
        Assert.True(
            JsonNode.DeepEquals(WithoutStateVersion(recorded), WithoutStateVersion(actual.RootElement)),
            $"{where}: recorded {recorded.GetRawText()}, the core sent {actualJson}");
    }

    // Shape checks: a malformed trace fails naming where, not with KeyNotFoundException or InvalidOperationException.
    private static JsonElement Member(JsonElement element, string name, JsonValueKind kind, string where)
    {
        Assert.True(
            element.ValueKind == JsonValueKind.Object && element.TryGetProperty(name, out var value) && value.ValueKind == kind,
            $"{where}: expected member {name} as a JSON {kind}");
        return element.GetProperty(name);
    }

    private static string Text(JsonElement element, string name, string where) => Member(element, name, JsonValueKind.String, where).GetString()!;

    private static long Counter(JsonElement element, string name, string where) => Member(element, name, JsonValueKind.Number, where).GetInt64();

    private static string? TextValue(JsonElement message, string where)
    {
        Assert.True(
            message.ValueKind == JsonValueKind.Object && message.TryGetProperty("value", out var value) && value.ValueKind is JsonValueKind.String or JsonValueKind.Null,
            $"{where}: a text control value must be a string or null");
        return message.GetProperty("value").GetString();
    }

    private static string LastSent(RecordingModule module)
    {
        var (identifier, args) = module.Calls[^1];
        Assert.Equal("receive", identifier);
        return (string)args[^1]!;
    }

    public static TheoryData<string> Traces() => new(ProtocolFixtures.CrossingFiles());

    [Theory]
    [MemberData(nameof(Traces))]
    public async Task EveryRecordedBindingDecisionEqualsTheCoresAndTheLastEditIsDelivered(string file)
    {
        var trace = ProtocolFixtures.Read("crossing/" + file);
        var controlId = Text(trace, "controlId", file);
        var defaultConnection = Text(trace, "connectionId", file);
        var module = new RecordingModule();
        var diagnostics = new RecordingDiagnostics();
        var connections = new Dictionary<string, Connection>(StringComparer.Ordinal);
        var steps = Member(trace, "steps", JsonValueKind.Array, file).EnumerateArray().ToArray();
        var decisions = 0;

        string ConnectionOf(JsonElement step, string where) =>
            step.TryGetProperty("connection", out _) ? Text(step, "connection", where) : defaultConnection;

        Connection On(JsonElement step, string where)
        {
            var id = ConnectionOf(step, where);
            Assert.True(connections.TryGetValue(id, out var connection), $"{where}: connection {id} was not connected before this step");
            return connection!;
        }

        for (var index = 0; index < steps.Length; index++)
        {
            var step = steps[index];
            var where = $"{file} step {index + 1}";
            if (Text(step, "at", where) != "dotnet")
            {
                continue;
            }

            var op = Text(step, "op", where);
            var via = step.TryGetProperty("via", out _) ? Text(step, "via", where) : null;
            var message = step.TryGetProperty("message", out var messageElement) ? messageElement : default;
            var type = message.ValueKind == JsonValueKind.Undefined ? null : Text(message, "type", where);
            switch (op, via, type)
            {
                case ("send", "connect", _):
                    var created = new Connection(module, controlId, diagnostics);
                    await created.Channel.ConnectAsync("Development", ScriptVerbosity.Warning);
                    Assert.True(connections.TryAdd(ConnectionOf(step, where), created), $"{where}: the connection is already connected");
                    break;
                case ("send", "receive", "snapshot"):
                {
                    var connection = On(step, where);
                    var generation = Counter(message, "generation", where);
                    if (generation != connection.Value.Generation)
                    {
                        var calls = module.Calls.Count;
                        await connection.RegenerateAsync();
                        Assert.Equal(calls + 1, module.Calls.Count);
                        using var sent = JsonDocument.Parse(LastSent(module));
                        Assert.Equal(("value", "apply"), (sent.RootElement.GetProperty("type").GetString(), sent.RootElement.GetProperty("directive").GetString()));
                        decisions++;
                    }

                    Assert.Equal((generation, Counter(message, "revision", where)), (connection.Value.Generation, connection.Value.Revision));
                    break;
                }

                case ("send", "receive", "value"):
                {
                    // An app reset written to the control.
                    var connection = On(step, where);
                    Assert.True(Text(message, "directive", where) == "apply", $"{where}: a .NET value message is replayed only as an app reset (apply)");
                    await connection.Value.ResetAsync(TextValue(message, where));
                    AssertSameDecision(message, LastSent(module), where);
                    decisions++;
                    break;
                }

                case ("receive", null, "edit"):
                {
                    var connection = On(step, where);
                    var next = index + 1 < steps.Length ? steps[index + 1] : default;
                    var answered = next.ValueKind == JsonValueKind.Object && next.TryGetProperty("via", out var nextVia) && nextVia.ValueKind == JsonValueKind.String && nextVia.GetString() == "reply";
                    Assert.True(answered, $"{where}: every replayed Edit needs its recorded reply as the next step");
                    var recorded = Member(next, "message", JsonValueKind.Object, where);
                    var acknowledged = Text(recorded, "type", where) == "value";
                    connection.RenderOnDelivery = acknowledged;
                    var reply = await connection.Channel.ReceiveAsync(message.GetRawText());
                    Assert.NotNull(reply);
                    if (acknowledged)
                    {
                        // Recorded as the reply; the core sends it from the parent render, before its accepted outcome.
                        AssertSameDecision(recorded, LastSent(module), where);
                        using var outcome = JsonDocument.Parse(reply);
                        Assert.Equal("accepted", outcome.RootElement.GetProperty("kind").GetString());
                    }
                    else
                    {
                        AssertSameDecision(recorded, reply, where);
                    }

                    decisions++;
                    break;
                }

                case ("send", "reply", _):
                    // Checked with the receive it answers, the step before.
                    break;
                case ("dispose", null, _):
                    await On(step, where).Channel.DisposeAsync();
                    break;
                default:
                    Assert.Fail($"{where}: unknown step {op} {via} {type}");
                    break;
            }
        }

        Assert.True(decisions > 0, $"{file}: no recorded decision was replayed");

        // The trace's last Edit: replayed above when .NET received it, otherwise offered now.
        var lastIndex = Array.FindLastIndex(steps, step => Text(step, "at", file) == "script" && Text(step, "op", file) == "send");
        Assert.True(lastIndex >= 0, $"{file}: the trace has no script Edit");
        var last = steps[lastIndex];
        var lastWhere = $"{file} step {lastIndex + 1}";
        Assert.True(Text(Member(last, "message", JsonValueKind.Object, lastWhere), "type", lastWhere) == "edit", $"{lastWhere}: the last script send is not an Edit");
        var owner = On(last, lastWhere);
        var received = steps.Skip(lastIndex + 1).Any(step => Text(step, "at", file) == "dotnet" && Text(step, "op", file) == "receive");
        if (!received)
        {
            var reply = await owner.Channel.ReceiveAsync(last.GetProperty("message").GetRawText());
            using var outcome = JsonDocument.Parse(reply!);
            Assert.Equal("accepted", outcome.RootElement.GetProperty("kind").GetString());
        }

        Assert.Equal(TextValue(last.GetProperty("message"), lastWhere), owner.Model);
        Assert.Equal(owner.Model, owner.Delivered[^1]);
        Assert.Empty(diagnostics.Reports);
        Assert.All(connections.Values, connection => Assert.Empty(connection.Faults));
    }
}
