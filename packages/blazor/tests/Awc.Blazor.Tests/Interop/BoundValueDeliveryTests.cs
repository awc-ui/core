using System.Text.Json;
using Awc.Blazor.Internal.Binding;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Protocol;
using Xunit;

namespace Awc.Blazor.Tests.Interop;

/// <summary>Records each .NET-to-script message; <see cref="Fail"/> makes a send throw.</summary>
internal sealed class RecordingChannel : IControlChannel
{
    internal List<ToScriptMessage> Sent { get; } = [];

    internal Exception? Fail { get; set; }

    public ValueTask SendAsync(ToScriptMessage message)
    {
        Sent.Add(message);
        return Fail is null ? ValueTask.CompletedTask : ValueTask.FromException(Fail);
    }
}

/// <summary>Breaks the construction cycle channel → handler → delivery → channel: forwards to <see cref="Target"/>.</summary>
internal sealed class DeferredChannel : IControlChannel
{
    internal IControlChannel? Target { get; set; }

    public ValueTask SendAsync(ToScriptMessage message) =>
        (Target ?? throw new InvalidOperationException("No target channel yet.")).SendAsync(message);
}

// Story 1.15 (AD-1, AD-6, AD-7): the binding core's decisions on the AD-22 catalog.
public sealed class BoundValueDeliveryTests
{
    private const string ControlId = "0123456789abcdef0123456789abcdef";
    private static readonly BindingKey Key = BindingKey.ForControl(ControlId, "Value");

    private sealed class Harness
    {
        internal Harness(string? baseline = "x") =>
            Delivery = new(Channel, StringWireValueConverter.Instance, Key, baseline, Deliver);

        internal RecordingChannel Channel { get; } = new();

        internal List<string?> Model { get; } = [];

        internal BoundValueDelivery<string?> Delivery { get; }

        internal Task Deliver(string? value)
        {
            Model.Add(value);
            return Task.CompletedTask;
        }
    }

    internal static JsonElement Wire(string json)
    {
        using var document = JsonDocument.Parse(json);
        return document.RootElement.Clone();
    }

    internal static EditMessage Edit(long sequence, string valueJson, long generation = 0, long revision = 0) =>
        new(ControlId, generation, revision, sequence, Wire(valueJson));

    // The message as the script would receive it, stamped with state version 1.
    internal static string Json(ToScriptMessage message) => ProtocolCodec.Serialize(message with { StateVersion = 1 });

    internal static void AssertMessage(string expected, ToScriptMessage actual) =>
        Assert.True(ProtocolFixtures.JsonEquals(Json(actual), Wire(expected)), "sent " + Json(actual));

    [Fact]
    public async Task MappingSendsApplyAsValueApplyAcknowledgeAsAckOnlyAndUnchangedAsNothing()
    {
        var harness = new Harness();
        var delivery = harness.Delivery;

        await delivery.ReceiveAsync(Key, "x", harness.Deliver);
        Assert.Empty(harness.Channel.Sent);

        var accepted = delivery.Admit(Edit(1, "\"a\""))!;
        AssertMessage("""{"type":"outcome","stateVersion":1,"sequence":1,"kind":"accepted"}""", accepted.Reply);
        Assert.Equal(["a"], harness.Model);

        await delivery.ReceiveAsync(Key, "a", harness.Deliver);
        AssertMessage("""{"type":"value","stateVersion":1,"generation":0,"revision":0,"value":"a","directive":"ackOnly","sequence":1}""", Assert.Single(harness.Channel.Sent));
        await delivery.ReceiveAsync(Key, "a", harness.Deliver);
        Assert.Single(harness.Channel.Sent);

        await delivery.ReceiveAsync(Key, "z", harness.Deliver);
        AssertMessage("""{"type":"value","stateVersion":1,"generation":0,"revision":1,"value":"z","directive":"apply"}""", harness.Channel.Sent[^1]);

        var superseded = delivery.Admit(Edit(2, "\"ab\""))!;
        AssertMessage("""{"type":"outcome","stateVersion":1,"sequence":2,"kind":"superseded"}""", superseded.Reply);
        Assert.Same(Task.CompletedTask, superseded.Remainder);
        Assert.Equal(["a"], harness.Model);

        // A regeneration is a value apply with the core's counters, not a snapshot.
        var regenerated = BindingKey.ForField(new object(), "Value");
        await delivery.ReceiveAsync(regenerated, "z", harness.Deliver);
        AssertMessage("""{"type":"value","stateVersion":1,"generation":1,"revision":0,"value":"z","directive":"apply"}""", harness.Channel.Sent[^1]);

        await delivery.ResetAsync("r");
        AssertMessage("""{"type":"value","stateVersion":1,"generation":1,"revision":1,"value":"r","directive":"apply"}""", harness.Channel.Sent[^1]);
        await delivery.ResetAsync(null);
        AssertMessage("""{"type":"value","stateVersion":1,"generation":1,"revision":2,"value":null,"directive":"apply"}""", harness.Channel.Sent[^1]);
        Assert.Equal((1L, 2L), (delivery.Generation, delivery.Revision));
        Assert.Equal(5, harness.Channel.Sent.Count);

        // An acknowledgement carries the core's current counters, not zeros.
        Assert.Equal(OutcomeKind.Accepted, delivery.Admit(Edit(3, "\"q\"", generation: 1, revision: 2))!.Reply.Kind);
        await delivery.ReceiveAsync(regenerated, "q", harness.Deliver);
        AssertMessage("""{"type":"value","stateVersion":1,"generation":1,"revision":2,"value":"q","directive":"ackOnly","sequence":3}""", harness.Channel.Sent[^1]);
    }

    [Fact]
    public void AnUnreadableWireValueIsNullAndLeavesTheCoreUntouched()
    {
        var harness = new Harness();
        foreach (var value in new[] { "42", "true", "[\"a\"]", "{}" })
        {
            Assert.Null(harness.Delivery.Admit(Edit(1, value)));
        }

        Assert.Empty(harness.Model);
        var delivered = harness.Delivery.Admit(Edit(1, "null"))!;
        Assert.Equal(OutcomeKind.Accepted, delivered.Reply.Kind);
        Assert.Equal([null], harness.Model);
    }

    [Fact]
    public void TheStringConverterReadsStringsAndNullAndWritesWellFormedText()
    {
        var converter = StringWireValueConverter.Instance;
        Assert.True(converter.TryRead(Wire("\"a\\ud83d\\ude00\""), out var astral));
        Assert.Equal("a\U0001F600", astral);
        Assert.True(converter.TryRead(Wire("null"), out var none));
        Assert.Null(none);
        Assert.False(converter.TryRead(Wire("1"), out _));
        Assert.False(converter.TryRead(default, out _));

        Assert.Equal(JsonValueKind.Null, converter.Write(null).ValueKind);
        Assert.Equal("", converter.Write("").GetString());
        Assert.Equal("a\U0001F600\"", converter.Write("a\U0001F600\"").GetString());
        Assert.Equal("a�b�", converter.Write("a\uD800b\uDC00").GetString());
        Assert.Equal("ab\uFFFD", converter.Write("ab\uD83D").GetString());
        Assert.Equal("\uFFFD\U0001F600", converter.Write("\uD800\U0001F600").GetString());
    }

    [Fact]
    public async Task ValueMessagesAreStampedWhenCalledSoAParentRenderAcknowledgementPrecedesTheReply()
    {
        var module = new RecordingModule();
        var diagnostics = new RecordingDiagnostics();
        var deferred = new DeferredChannel();
        var model = (string?)"x";
        BoundValueDelivery<string?>? delivery = null;
        Task Deliver(string? value)
        {
            // ValueChanged assigns the model, and the parent's render passes it back in.
            model = value;
            var render = delivery!.ReceiveAsync(Key, model, Deliver);
            Assert.True(render.IsCompletedSuccessfully);
            return Task.CompletedTask;
        }

        delivery = new BoundValueDelivery<string?>(deferred, StringWireValueConverter.Instance, Key, model, Deliver);
        var channel = new JsControlChannel(module, ControlId, new ControlMessageHandler(diagnostics, _ => Task.CompletedTask, delivery), diagnostics);
        deferred.Target = channel;
        await channel.ConnectAsync("Development", ScriptVerbosity.Warning);

        var reply = await channel.ReceiveAsync("""{"type":"edit","controlId":"0123456789abcdef0123456789abcdef","bindingGeneration":0,"baseRevision":0,"sequence":1,"value":"a"}""");

        var (identifier, args) = module.Calls[^1];
        Assert.Equal("receive", identifier);
        Assert.True(ProtocolFixtures.JsonEquals((string)args[^1]!, Wire("""{"type":"value","stateVersion":2,"generation":0,"revision":0,"value":"a","directive":"ackOnly","sequence":1}""")));
        Assert.True(ProtocolFixtures.JsonEquals(reply!, Wire("""{"type":"outcome","stateVersion":3,"sequence":1,"kind":"accepted"}""")));
        Assert.Equal("a", model);
        Assert.Empty(diagnostics.Reports);
    }

    [Fact]
    public async Task AFailedSendIsNotResentAndItsExceptionPropagatesToTheCaller()
    {
        var harness = new Harness();
        harness.Channel.Fail = new InvalidOperationException("The circuit is gone.");
        await Assert.ThrowsAsync<InvalidOperationException>(() => harness.Delivery.ReceiveAsync(Key, "z", harness.Deliver).AsTask());
        Assert.Single(harness.Channel.Sent);

        harness.Channel.Fail = null;
        await harness.Delivery.ResetAsync("r");
        Assert.Equal(2, harness.Channel.Sent.Count);
        AssertMessage("""{"type":"value","stateVersion":1,"generation":0,"revision":2,"value":"r","directive":"apply"}""", harness.Channel.Sent[^1]);
    }

    [Fact]
    public async Task AFailedApplyIsSentAgainBeforeTheNextSupersededReplySoLaterEditsCanSucceed()
    {
        var harness = new Harness();
        harness.Channel.Fail = new InvalidOperationException("The circuit hiccuped.");
        await Assert.ThrowsAsync<InvalidOperationException>(() => harness.Delivery.ReceiveAsync(Key, "z", harness.Deliver).AsTask());
        harness.Channel.Fail = null;

        // The script still holds revision 0, so its Edit is superseded; the resync goes out before the reply.
        var superseded = harness.Delivery.Admit(Edit(1, "\"a\""))!;
        Assert.Equal(OutcomeKind.Superseded, superseded.Reply.Kind);
        await superseded.Remainder;
        Assert.Equal(2, harness.Channel.Sent.Count);
        AssertMessage("""{"type":"value","stateVersion":1,"generation":0,"revision":1,"value":"z","directive":"apply"}""", harness.Channel.Sent[^1]);

        Assert.Same(Task.CompletedTask, harness.Delivery.Admit(Edit(2, "\"a\""))!.Remainder);
        Assert.Equal(2, harness.Channel.Sent.Count);
        Assert.Equal(OutcomeKind.Accepted, harness.Delivery.Admit(Edit(3, "\"a\"", revision: 1))!.Reply.Kind);

        // A newer Apply replaces a pending resync, and a failed resync stays pending.
        harness.Channel.Fail = new InvalidOperationException("Again.");
        await Assert.ThrowsAsync<InvalidOperationException>(() => harness.Delivery.ResetAsync("r").AsTask());
        await Assert.ThrowsAsync<InvalidOperationException>(() => harness.Delivery.Admit(Edit(4, "\"b\"", revision: 1))!.Remainder);
        harness.Channel.Fail = null;
        await harness.Delivery.Admit(Edit(5, "\"b\"", revision: 1))!.Remainder;
        AssertMessage("""{"type":"value","stateVersion":1,"generation":0,"revision":2,"value":"r","directive":"apply"}""", harness.Channel.Sent[^1]);
        Assert.Equal(5, harness.Channel.Sent.Count);
    }

    [Fact]
    public void TheConstructorRequiresItsCollaborators()
    {
        var channel = new RecordingChannel();
        Task Deliver(string? value) => Task.CompletedTask;
        Assert.Throws<ArgumentNullException>(() => new BoundValueDelivery<string?>(null!, StringWireValueConverter.Instance, Key, "", Deliver));
        Assert.Throws<ArgumentNullException>(() => new BoundValueDelivery<string?>(channel, null!, Key, "", Deliver));
        Assert.Throws<ArgumentNullException>(() => new BoundValueDelivery<string?>(channel, StringWireValueConverter.Instance, null!, "", Deliver));
        Assert.Throws<ArgumentNullException>(() => new BoundValueDelivery<string?>(channel, StringWireValueConverter.Instance, Key, "", null!));
        Assert.Throws<ArgumentNullException>(() => new BoundValueDelivery<string?>(channel, StringWireValueConverter.Instance, Key, "", Deliver).Admit(null!));
    }
}
