using System.Diagnostics.CodeAnalysis;
using System.Reflection;
using System.Text;
using System.Text.Json;
using Awc.Blazor.Internal.Binding;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Protocol;
using Microsoft.Extensions.Logging;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Interop;

// Story 1.14 (AD-6, AD-22): the .NET end of the control channel. One test per .NET
// row of the spec's matrix, the interop surface against interop.json, the trim
// guarantees, and the crossing traces that the script suite replays from its side.
public sealed class JsControlChannelTests
{
    private const string ControlId = "0123456789abcdef0123456789abcdef";
    private const string OtherId = "fedcba9876543210fedcba9876543210";
    private const string StreamEndpoint = "ReceiveEditStream";
    private const int StreamLimit = 256 * 1024;
    private static readonly JsonElement InteropFixture = ProtocolFixtures.Read("interop.json");

    private sealed class Harness
    {
        internal Harness(string controlId = ControlId) => Channel = new(Module, controlId, Handler, Diagnostics);

        internal RecordingModule Module { get; } = new();

        internal ScriptedHandler Handler { get; } = new();

        internal RecordingDiagnostics Diagnostics { get; } = new();

        internal JsControlChannel Channel { get; }

        internal Task ConnectAsync() => Channel.ConnectAsync("Development", ScriptVerbosity.Warning).AsTask();
    }

    private static JsonElement Parse(string json)
    {
        using var document = JsonDocument.Parse(json);
        return document.RootElement.Clone();
    }

    private static long StateVersionOf(object? json) => Parse((string)json!).GetProperty("stateVersion").GetInt64();

    private static string Edit(string controlId = ControlId, long sequence = 1, string value = "a", long generation = 0, long revision = 0) =>
        $$"""{"type":"edit","controlId":"{{controlId}}","bindingGeneration":{{generation}},"baseRevision":{{revision}},"sequence":{{sequence}},"value":"{{value}}"}""";

    private static OutcomeMessage Outcome(long stateVersion = 0) => new(1, OutcomeKind.Accepted) { StateVersion = stateVersion };

    private static string KindOf(Type type) =>
        type == typeof(string) ? "string" : type == typeof(bool) ? "boolean" :
        type == typeof(IJSStreamReference) ? "jsStreamReference" : type.IsPrimitive ? "number" : "unsupported " + type.Name;

    private static void AssertRejected(RecordingDiagnostics diagnostics, string member)
    {
        var (descriptor, args) = Assert.Single(diagnostics.Reports);
        Assert.Same(AwcDiagnosticDescriptors.ProtocolMessageRejected, descriptor);
        Assert.Equal([member], args);
    }

    [Fact]
    public async Task ConnectSendsConnectedAtStateVersionOneUnderANewConnectionIdWithTheChannelReference()
    {
        var harness = new Harness();
        await harness.ConnectAsync();

        var (identifier, args) = Assert.Single(harness.Module.Calls);
        Assert.Equal("connect", identifier);
        Assert.Equal(ControlId, args[0]);
        Assert.True(ProtocolValidator.IsControlId((string)args[1]!), "the connection id is a GUID in N format");
        var reference = Assert.IsType<DotNetObjectReference<JsControlChannel>>(args[2]);
        Assert.Same(harness.Channel, reference.Value);
        Assert.True(ProtocolFixtures.JsonEquals((string)args[3]!, Parse("""{"type":"connected","stateVersion":1,"environment":"Development","verbosity":"warning"}""")));
    }

    [Fact]
    public async Task InteropCallsCarryTheIdentifiersArgumentKindsAndConnectionIdOfInteropJson()
    {
        var harness = new Harness();
        await harness.Channel.ConnectAsync("Production", ScriptVerbosity.None);
        await harness.Channel.SendAsync(Outcome());
        await harness.Channel.DisposeAsync();

        var module = InteropFixture.GetProperty("module");
        Assert.Equal(module.EnumerateObject().Select(property => property.Name), harness.Module.Calls.Select(call => call.Identifier));
        Assert.Equal(
            module.EnumerateObject().Select(property => property.Name),
            [JsControlChannel.ConnectIdentifier, JsControlChannel.ReceiveIdentifier, JsControlChannel.DisconnectIdentifier]);
        foreach (var (identifier, args) in harness.Module.Calls)
        {
            Assert.Equal(ProtocolFixtures.Strings(module.GetProperty(identifier)), args.Select(RecordingModule.KindOf));
            Assert.Equal(ControlId, args[0]);
        }

        Assert.Single(harness.Module.Calls.Select(call => call.Args[1]).Distinct());

        var invokable = typeof(JsControlChannel).GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.Static)
            .Select(method => (Method: method, Attribute: method.GetCustomAttribute<JSInvokableAttribute>()))
            .Where(item => item.Attribute is not null)
            .ToArray();
        var endpoint = InteropFixture.GetProperty("endpoint");
        Assert.Equal(endpoint.EnumerateObject().Select(property => property.Name),
            invokable.Select(item => item.Attribute!.Identifier ?? item.Method.Name));
        foreach (var (method, attribute) in invokable)
        {
            Assert.Equal(
                ProtocolFixtures.Strings(endpoint.GetProperty(attribute!.Identifier ?? method.Name)),
                method.GetParameters().Select(parameter => KindOf(parameter.ParameterType)));
        }

        var (streamMethod, _) = Assert.Single(invokable, item => item.Attribute!.Identifier == StreamEndpoint);
        Assert.Equal([typeof(IJSStreamReference), typeof(bool)], streamMethod.GetParameters().Select(parameter => parameter.ParameterType));
        Assert.Equal(typeof(Task<string>), streamMethod.ReturnType);
    }

    [Fact]
    public async Task EveryConnectHasItsOwnConnectionId()
    {
        var module = new RecordingModule();
        var (handler, diagnostics) = (new ScriptedHandler(), new RecordingDiagnostics());
        await new JsControlChannel(module, ControlId, handler, diagnostics).ConnectAsync("Development", ScriptVerbosity.Debug);
        await new JsControlChannel(module, ControlId, handler, diagnostics).ConnectAsync("Development", ScriptVerbosity.Debug);
        Assert.Equal(2, module.Calls.Select(call => call.Args[1]).Distinct().Count());
    }

    [Fact]
    public void EveryJSInvokableMemberHasSupportedArgumentsReturnsTextAndIsPreservedForTheTrimmer()
    {
        const BindingFlags all = BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance | BindingFlags.Static | BindingFlags.DeclaredOnly;
        var types = typeof(JsControlChannel).Assembly.GetTypes();
        var dependencies = types
            .SelectMany(type => type.GetMembers(all))
            .SelectMany(member => member.GetCustomAttributes<DynamicDependencyAttribute>())
            .ToArray();
        var invokables = types
            .SelectMany(type => type.GetMethods(all))
            .Where(method => method.IsDefined(typeof(JSInvokableAttribute)))
            .ToArray();
        Assert.NotEmpty(invokables);
        foreach (var method in invokables)
        {
            var name = method.DeclaringType!.Name + "." + method.Name;
            Assert.True(method.IsPublic, name + " is not public");
            Assert.All(method.GetParameters(), parameter =>
                Assert.True(parameter.ParameterType == typeof(string) || parameter.ParameterType.IsPrimitive ||
                    (method.DeclaringType == typeof(JsControlChannel) &&
                        method.GetCustomAttribute<JSInvokableAttribute>()!.Identifier == StreamEndpoint &&
                        parameter.ParameterType == typeof(IJSStreamReference)), name + " takes " + parameter.ParameterType.Name));
            Assert.True(
                method.ReturnType == typeof(string) || method.ReturnType == typeof(Task<string>) || method.ReturnType == typeof(void),
                name + " returns " + method.ReturnType.Name);
            Assert.True(
                dependencies.Any(dependency => dependency.Type == method.DeclaringType &&
                    (dependency.MemberTypes.HasFlag(DynamicallyAccessedMemberTypes.PublicMethods) || dependency.MemberSignature == method.Name)),
                name + " is not named by a [DynamicDependency]");
        }
    }

    [Fact]
    public void TheLibraryIsMarkedTrimmable()
    {
        Assert.Contains(
            typeof(JsControlChannel).Assembly.GetCustomAttributes<AssemblyMetadataAttribute>(),
            attribute => attribute.Key == "IsTrimmable" && attribute.Value == "True");
    }

    [Fact]
    public async Task StampingNumbersEveryMessageInCreationOrderAcrossSendsAndReplies()
    {
        var harness = new Harness();
        await Assert.ThrowsAsync<InvalidOperationException>(() => harness.Channel.SendAsync(Outcome()).AsTask());
        Assert.Empty(harness.Module.Calls);

        await harness.ConnectAsync();
        var callerSnapshot = new SnapshotMessage(0, 0, Parse("{}")) { StateVersion = 99 };
        await harness.Channel.SendAsync(callerSnapshot);
        harness.Handler.Replies.Enqueue(Outcome(stateVersion: 42));
        var reply = await harness.Channel.ReceiveAsync(Edit());
        await harness.Channel.SendAsync(Outcome());
        Assert.Null(await harness.Channel.ReceiveAsync(Edit(sequence: 2)));
        await Assert.ThrowsAsync<ProtocolViolationException>(() => harness.Channel.SendAsync(new OutcomeMessage(0, OutcomeKind.Accepted)).AsTask());
        await harness.Channel.SendAsync(Outcome());

        Assert.Equal(3, StateVersionOf(reply));
        Assert.Equal([1L, 2L, 4L, 5L], harness.Module.Calls.Select(call => StateVersionOf(call.Args[call.Identifier == JsControlChannel.ConnectIdentifier ? 3 : call.Args.Length - 1])));
        Assert.Equal(99, callerSnapshot.StateVersion);
        await Assert.ThrowsAsync<InvalidOperationException>(harness.ConnectAsync);
    }

    [Fact]
    public async Task ASendWhileTheHandlerIsPendingIsStampedBeforeTheReply()
    {
        var harness = new Harness();
        await harness.ConnectAsync();
        var pending = new TaskCompletionSource<ToScriptMessage?>(TaskCreationOptions.RunContinuationsAsynchronously);
        harness.Handler.Respond = _ => new ValueTask<ToScriptMessage?>(pending.Task);

        var receive = harness.Channel.ReceiveAsync(Edit());
        await harness.Channel.SendAsync(new SnapshotMessage(0, 0, Parse("{}")));
        pending.SetResult(Outcome());

        Assert.Equal(3, StateVersionOf(await receive));
        Assert.Equal(2, StateVersionOf(harness.Module.Calls[^1].Args[^1]));
    }

    [Fact]
    public async Task LargeEditStreamsCloseBeforeTheHandlerAndProduceTheSameOrderedReply()
    {
        var harness = new Harness();
        await harness.ConnectAsync();
        var value = new string('é', 27_500);
        Assert.Equal(55_000, Encoding.UTF8.GetByteCount(value));
        var json = Edit(sequence: 9, value: value, generation: 3, revision: 7);
        var bytes = Encoding.UTF8.GetBytes(json);
        var reference = new EditStreamReference(bytes);
        var pending = new TaskCompletionSource<ToScriptMessage?>(TaskCreationOptions.RunContinuationsAsynchronously);
        harness.Handler.Respond = message =>
        {
            Assert.Equal(1, reference.DisposeCount);
            Assert.False(reference.Stream.CanRead);
            var edit = Assert.IsType<EditMessage>(message);
            Assert.Equal((ControlId, 3L, 7L, 9L, value), (edit.ControlId, edit.BindingGeneration, edit.BaseRevision, edit.Sequence, edit.Value.GetString()));
            return new(pending.Task);
        };

        var receive = harness.Channel.ReceiveEditStreamAsync(reference, retryIntent: false);
        Assert.Single(harness.Handler.Received);
        Assert.Equal(StreamLimit, reference.OpenLimit);
        await harness.Channel.SendAsync(new SnapshotMessage(0, 0, Parse("{}")));
        pending.SetResult(new OutcomeMessage(9, OutcomeKind.Accepted));
        var reply = await receive;
        Assert.Equal(3, StateVersionOf(reply));
        Assert.Equal(9, Parse(reply!).GetProperty("sequence").GetInt64());
        Assert.Single(harness.Handler.Received);
        Assert.Empty(harness.Diagnostics.Reports);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task StreamedEditAcceptsAnEnvelopeExactlyAtTheEncodedCap(bool retryIntent)
    {
        var harness = new Harness();
        await harness.ConnectAsync();
        var json = Edit(value: new string('x', StreamLimit - Edit(value: "").Length));
        var bytes = Encoding.UTF8.GetBytes(json);
        Assert.Equal(StreamLimit, bytes.Length);
        var reference = new EditStreamReference(bytes);

        Assert.Null(await harness.Channel.ReceiveEditStreamAsync(reference, retryIntent));

        Assert.Equal(retryIntent ? "retry" : null, Assert.IsType<EditMessage>(Assert.Single(harness.Handler.Received)).Intent);
        Assert.Equal(1, reference.DisposeCount);
        Assert.False(reference.Stream.CanRead);
    }

    [Fact]
    public async Task TransportRetransmissionReturnsTheHistoricalReceiptWithoutReplayingValueChanged()
    {
        var diagnostics = new RecordingDiagnostics();
        var bindingChannel = new DeferredChannel();
        var values = new List<string?>();
        var value = new BoundValueDelivery<string?>(bindingChannel, StringWireValueConverter.Instance,
            BindingKey.ForControl(ControlId, "Value"), "", next =>
            {
                values.Add(next);
                return Task.CompletedTask;
            });
        var handler = new ControlMessageHandler(diagnostics, _ => Task.CompletedTask, value);
        var module = new RecordingModule();
        await using var channel = new JsControlChannel(module, ControlId, handler, diagnostics);
        bindingChannel.Target = channel;
        await channel.ConnectAsync("Development", ScriptVerbosity.Warning);
        var original = new string('x', StreamLimit - Edit(value: "").Length);
        var bytes = Encoding.UTF8.GetBytes(Edit(value: original));
        Assert.Equal(StreamLimit, bytes.Length);

        var truncated = new EditStreamReference(bytes[..^1], bytes.Length);
        await Assert.ThrowsAsync<EndOfStreamException>(() => channel.ReceiveEditStreamAsync(truncated, retryIntent: false));
        Assert.Empty(values);

        var accepted = await channel.ReceiveEditStreamAsync(new EditStreamReference(bytes), retryIntent: false);
        Assert.True(ProtocolFixtures.JsonEquals(accepted!, Parse("""{"type":"outcome","stateVersion":2,"sequence":1,"kind":"accepted"}""")));
        Assert.Equal(original, Assert.Single(values));

        var inlineDuplicate = await channel.ReceiveAsync(Edit(value: original));
        Assert.Equal("superseded", Parse(inlineDuplicate!).GetProperty("kind").GetString());
        await value.ResetAsync("parent");
        var receipt = await channel.ReceiveEditStreamAsync(new EditStreamReference(bytes), retryIntent: false);
        Assert.True(ProtocolFixtures.JsonEquals(receipt!, Parse("""{"type":"outcome","stateVersion":5,"sequence":1,"kind":"accepted"}""")));
        Assert.Equal("parent", value.ReconcileCommitted().Value.GetString());
        Assert.Single(values);
        Assert.Equal(["connect", "receive"], module.Calls.Select(call => call.Identifier));

        var differentRevision = await channel.ReceiveAsync(Edit(revision: 1));
        Assert.Equal("superseded", Parse(differentRevision!).GetProperty("kind").GetString());
        var inlineEdit = Edit(sequence: 2, revision: 1);
        var inlineAccepted = await channel.ReceiveAsync(inlineEdit);
        Assert.Equal("accepted", Parse(inlineAccepted!).GetProperty("kind").GetString());
        var inlineRetransmission = await channel.ReceiveAsync(inlineEdit);
        Assert.Equal("superseded", Parse(inlineRetransmission!).GetProperty("kind").GetString());
        var streamedInlineDuplicate = await channel.ReceiveEditStreamAsync(new EditStreamReference(Encoding.UTF8.GetBytes(inlineEdit)), retryIntent: false);
        Assert.Equal("superseded", Parse(streamedInlineDuplicate!).GetProperty("kind").GetString());

        var inlineRetry = inlineEdit.Insert(inlineEdit.Length - 1, ""","intent":"retry" """);
        var inlineReceipt = await channel.ReceiveAsync(inlineRetry);
        Assert.Equal("accepted", Parse(inlineReceipt!).GetProperty("kind").GetString());
        Assert.False(Parse(inlineReceipt!).TryGetProperty("value", out _));
        var unknownRetry = inlineRetry.Replace("\"sequence\":2", "\"sequence\":3", StringComparison.Ordinal);
        Assert.Equal("superseded", Parse((await channel.ReceiveAsync(unknownRetry))!).GetProperty("kind").GetString());

        var latestBytes = Encoding.UTF8.GetBytes(Edit(sequence: 3, revision: 1, value: "b"));
        var latest = await channel.ReceiveEditStreamAsync(new EditStreamReference(latestBytes), retryIntent: false);
        Assert.Equal("accepted", Parse(latest!).GetProperty("kind").GetString());
        var latestReceipt = await channel.ReceiveEditStreamAsync(new EditStreamReference(latestBytes), retryIntent: false);
        Assert.Equal("accepted", Parse(latestReceipt!).GetProperty("kind").GetString());
        var evicted = await channel.ReceiveEditStreamAsync(new EditStreamReference(bytes), retryIntent: false);
        Assert.Equal("superseded", Parse(evicted!).GetProperty("kind").GetString());
        Assert.Equal([original, "a", "b"], values);
    }

    [Fact]
    public async Task DeferredEditsRemainOwnedByTheHandlerAndTransportResendsKeepOriginalIntent()
    {
        var harness = new Harness();
        await harness.ConnectAsync();
        var bytes = Encoding.UTF8.GetBytes(Edit());

        Assert.Null(await harness.Channel.ReceiveEditStreamAsync(new EditStreamReference(bytes), retryIntent: false));
        await harness.Channel.SendAsync(new OutcomeMessage(1, OutcomeKind.Accepted, BindingGeneration: 0, BaseRevision: 0));
        Assert.Null(await harness.Channel.ReceiveEditStreamAsync(new EditStreamReference(bytes), retryIntent: false));
        Assert.Null(await harness.Channel.ReceiveEditStreamAsync(new EditStreamReference(bytes), retryIntent: true));

        Assert.Equal([null, null, "retry"], harness.Handler.Received.Cast<EditMessage>().Select(edit => edit.Intent));
    }

    [Theory]
    [InlineData("malformed")]
    [InlineData("invalid UTF-8")]
    [InlineData("wrong type")]
    [InlineData("wrong identity")]
    [InlineData("embedded retry intent")]
    [InlineData("over cap")]
    [InlineData("truncated")]
    [InlineData("extra bytes")]
    public async Task InvalidStreamsFaultWithoutDispatchOrConsumingAReplyVersion(string variant)
    {
        var harness = new Harness();
        await harness.ConnectAsync();
        var bytes = variant switch
        {
            "malformed" => "{"u8.ToArray(),
            "wrong type" => """{"type":"command","name":"test","payload":null}"""u8.ToArray(),
            "wrong identity" => Encoding.UTF8.GetBytes(Edit(OtherId)),
            "embedded retry intent" => Encoding.UTF8.GetBytes(Edit()[..^1] + ""","intent":"retry"}"""),
            _ => Encoding.UTF8.GetBytes(Edit()),
        };
        if (variant == "invalid UTF-8")
        {
            // Corrupt only the value. Silently replacing invalid UTF-8 would still produce a valid Edit.
            bytes[^3] = 0xff;
        }
        var length = variant switch
        {
            "over cap" => StreamLimit + 1,
            "truncated" => bytes.Length + 1,
            "extra bytes" => bytes.Length - 1,
            _ => bytes.Length,
        };
        var reference = new EditStreamReference(bytes, length);

        if (variant == "truncated")
        {
            await Assert.ThrowsAsync<EndOfStreamException>(() => harness.Channel.ReceiveEditStreamAsync(reference, retryIntent: false));
        }
        else
        {
            await Assert.ThrowsAsync<InvalidDataException>(() => harness.Channel.ReceiveEditStreamAsync(reference, retryIntent: false));
        }

        Assert.Empty(harness.Handler.Received);
        Assert.Equal(1, reference.DisposeCount);
        Assert.Equal(variant == "over cap", reference.OpenLimit is null);
        if (reference.OpenLimit is not null)
        {
            Assert.False(reference.Stream.CanRead);
        }
        else
        {
            reference.Stream.Dispose();
        }

        harness.Handler.Replies.Enqueue(Outcome());
        var reply = await harness.Channel.ReceiveAsync(Edit());
        Assert.Equal(2, StateVersionOf(reply));
        Assert.Single(harness.Handler.Received);
    }

    [Fact]
    public async Task DisposeCancelsAnInProgressReadAndOverlappingStreamsNeverOpen()
    {
        var harness = new Harness();
        await harness.ConnectAsync();
        var bytes = Encoding.UTF8.GetBytes(Edit());
        using var blocked = new BlockingReadStream();
        var first = new EditStreamReference(bytes) { Open = _ => ValueTask.FromResult<Stream>(blocked) };
        var receive = harness.Channel.ReceiveEditStreamAsync(first, retryIntent: false);
        await blocked.Started.Task.WaitAsync(TimeSpan.FromSeconds(3), TestContext.Current.CancellationToken);
        var overlapping = new EditStreamReference(bytes);

        await Assert.ThrowsAsync<InvalidOperationException>(() => harness.Channel.ReceiveEditStreamAsync(overlapping, retryIntent: false));
        Assert.Null(overlapping.OpenLimit);
        Assert.Equal(1, overlapping.DisposeCount);
        overlapping.Stream.Dispose();

        await harness.Channel.DisposeAsync();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => receive.WaitAsync(TimeSpan.FromSeconds(3), TestContext.Current.CancellationToken));
        await first.Disposed.Task.WaitAsync(TimeSpan.FromSeconds(3), TestContext.Current.CancellationToken);
        Assert.False(blocked.CanRead);
        Assert.Equal(1, first.DisposeCount);
        Assert.Empty(harness.Handler.Received);
        first.Stream.Dispose();
    }

    [Fact]
    public async Task DisposeFaultsTheInvocationEvenIfTheRuntimeOpensTheStreamLate()
    {
        var harness = new Harness();
        await harness.ConnectAsync();
        var opening = new TaskCompletionSource<Stream>(TaskCreationOptions.RunContinuationsAsynchronously);
        var reference = new EditStreamReference(Encoding.UTF8.GetBytes(Edit())) { Open = _ => new(opening.Task) };
        var receive = harness.Channel.ReceiveEditStreamAsync(reference, retryIntent: false);
        Assert.Equal(StreamLimit, reference.OpenLimit);

        await harness.Channel.DisposeAsync();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => receive.WaitAsync(TimeSpan.FromSeconds(3), TestContext.Current.CancellationToken));
        opening.SetResult(reference.Stream);
        await reference.Disposed.Task.WaitAsync(TimeSpan.FromSeconds(3), TestContext.Current.CancellationToken);

        Assert.False(reference.Stream.CanRead);
        Assert.Equal(1, reference.DisposeCount);
        Assert.Empty(harness.Handler.Received);
    }

    [Fact]
    public async Task AStalledReadFaultsAtTheProductInteropDeadline()
    {
        var harness = new Harness();
        await using var channel = harness.Channel;
        await harness.ConnectAsync();
        using var blocked = new BlockingReadStream();
        var reference = new EditStreamReference(Encoding.UTF8.GetBytes(Edit())) { Open = _ => ValueTask.FromResult<Stream>(blocked) };
        using var unusedStream = reference.Stream;
        var cancellationToken = TestContext.Current.CancellationToken;
        var receive = channel.ReceiveEditStreamAsync(reference, retryIntent: false);
        await blocked.Started.Task.WaitAsync(TimeSpan.FromSeconds(3), cancellationToken);

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => receive.WaitAsync(TimeSpan.FromSeconds(15), cancellationToken));
        await reference.Disposed.Task.WaitAsync(TimeSpan.FromSeconds(3), cancellationToken);

        Assert.False(blocked.CanRead);
        Assert.Equal(1, reference.DisposeCount);
        Assert.Empty(harness.Handler.Received);
    }

    [Fact]
    public async Task AReplacementOpensAfterTimeoutAndLateCleanupDoesNotReleaseItsSlot()
    {
        var harness = new Harness();
        await using var channel = harness.Channel;
        await harness.ConnectAsync();
        var bytes = Encoding.UTF8.GetBytes(Edit());
        var oldOpening = new TaskCompletionSource<Stream>(TaskCreationOptions.RunContinuationsAsynchronously);
        var first = new EditStreamReference(bytes) { Open = _ => new(oldOpening.Task) };
        var nextOpening = new TaskCompletionSource<Stream>(TaskCreationOptions.RunContinuationsAsynchronously);
        var replacement = new EditStreamReference(bytes) { Open = _ => new(nextOpening.Task) };
        var cancellationToken = TestContext.Current.CancellationToken;
        var firstReceive = channel.ReceiveEditStreamAsync(first, retryIntent: false);
        try
        {
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() => firstReceive.WaitAsync(TimeSpan.FromSeconds(15), cancellationToken));
            var nextReceive = channel.ReceiveEditStreamAsync(replacement, retryIntent: false);
            Assert.Equal(StreamLimit, replacement.OpenLimit);

            oldOpening.SetResult(first.Stream);
            await first.Disposed.Task.WaitAsync(TimeSpan.FromSeconds(3), cancellationToken);
            Assert.False(first.Stream.CanRead);
            Assert.Empty(harness.Handler.Received);

            var overlapping = new EditStreamReference(bytes);
            using var unused = overlapping.Stream;
            await Assert.ThrowsAsync<InvalidOperationException>(() => channel.ReceiveEditStreamAsync(overlapping, retryIntent: false));
            Assert.Null(overlapping.OpenLimit);
            Assert.Equal(1, overlapping.DisposeCount);

            harness.Handler.Replies.Enqueue(Outcome());
            nextOpening.SetResult(replacement.Stream);
            Assert.Equal(2, StateVersionOf(await nextReceive.WaitAsync(TimeSpan.FromSeconds(3), cancellationToken)));
            Assert.Single(harness.Handler.Received);
        }
        finally
        {
            oldOpening.TrySetResult(first.Stream);
            nextOpening.TrySetResult(replacement.Stream);
        }
    }

    [Fact]
    public async Task ASecondHungAttemptDoesNotDetachWhileOlderCleanupIsStillPending()
    {
        var harness = new Harness();
        await using var channel = harness.Channel;
        await harness.ConnectAsync();
        var bytes = Encoding.UTF8.GetBytes(Edit());
        var opening = new TaskCompletionSource<Stream>(TaskCreationOptions.RunContinuationsAsynchronously);
        var first = new EditStreamReference(bytes) { Open = _ => new(opening.Task) };
        var releasing = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var second = new EditStreamReference(bytes) { Release = releasing.Task };
        var cancellationToken = TestContext.Current.CancellationToken;
        var firstReceive = channel.ReceiveEditStreamAsync(first, retryIntent: false);
        try
        {
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() => firstReceive.WaitAsync(TimeSpan.FromSeconds(15), cancellationToken));
            var secondReceive = channel.ReceiveEditStreamAsync(second, retryIntent: false);
            Assert.Equal(StreamLimit, second.OpenLimit);
            Assert.False(second.Stream.CanRead);
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() => secondReceive.WaitAsync(TimeSpan.FromSeconds(15), cancellationToken));

            var third = new EditStreamReference(bytes);
            using var unused = third.Stream;
            await Assert.ThrowsAsync<InvalidOperationException>(() => channel.ReceiveEditStreamAsync(third, retryIntent: false));
            Assert.Null(third.OpenLimit);
            Assert.Equal(1, third.DisposeCount);
        }
        finally
        {
            opening.TrySetResult(first.Stream);
            releasing.TrySetResult();
        }

        await first.Disposed.Task.WaitAsync(TimeSpan.FromSeconds(3), cancellationToken);
        await second.Disposed.Task.WaitAsync(TimeSpan.FromSeconds(3), cancellationToken);
        Assert.Empty(harness.Handler.Received);
    }

    private sealed class EditStreamReference(byte[] bytes, long? length = null) : IJSStreamReference
    {
        internal MemoryStream Stream { get; } = new(bytes);
        internal Func<CancellationToken, ValueTask<Stream>>? Open { get; init; }
        internal Task? Release { get; init; }
        internal long? OpenLimit { get; private set; }
        internal int DisposeCount { get; private set; }
        internal TaskCompletionSource Disposed { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public long Length { get; } = length ?? bytes.Length;

        public ValueTask<Stream> OpenReadStreamAsync(long maxAllowedSize = 512_000, CancellationToken cancellationToken = default)
        {
            OpenLimit = maxAllowedSize;
            return Open?.Invoke(cancellationToken) ?? ValueTask.FromResult<Stream>(Stream);
        }

        public async ValueTask DisposeAsync()
        {
            DisposeCount++;
            if (Release is { } release)
            {
                await release;
            }

            Disposed.TrySetResult();
        }
    }

    private sealed class BlockingReadStream : MemoryStream
    {
        internal TaskCompletionSource Started { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public override async ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default)
        {
            Started.TrySetResult();
            await Task.Delay(Timeout.InfiniteTimeSpan, cancellationToken);
            return 0;
        }
    }

    [Fact]
    public async Task AConnectWithAnInvalidMessageChangesNothing()
    {
        var harness = new Harness();
        await Assert.ThrowsAsync<ProtocolViolationException>(() => harness.Channel.ConnectAsync("", ScriptVerbosity.Debug).AsTask());
        await Assert.ThrowsAsync<ProtocolViolationException>(() => harness.Channel.ConnectAsync("Development", (ScriptVerbosity)42).AsTask());
        Assert.Empty(harness.Module.Calls);
        await Assert.ThrowsAsync<InvalidOperationException>(() => harness.Channel.SendAsync(Outcome()).AsTask());

        await harness.ConnectAsync();
        Assert.Equal(1, StateVersionOf(Assert.Single(harness.Module.Calls).Args[3]));
    }

    [Fact]
    public async Task AFailedConnectCallLeavesTheChannelUnconnectedAndCanBeRetried()
    {
        var harness = new Harness();
        var attempts = 0;
        harness.Module.Fail = identifier => identifier == "connect" && attempts++ == 0 ? new JSException("The module threw.") : null;

        await Assert.ThrowsAsync<JSException>(harness.ConnectAsync);
        var failed = harness.Module.Calls[0].Args;
        Assert.Throws<ObjectDisposedException>(() => ((DotNetObjectReference<JsControlChannel>)failed[2]!).Value);
        await Assert.ThrowsAsync<InvalidOperationException>(() => harness.Channel.SendAsync(Outcome()).AsTask());
        Assert.Null(await harness.Channel.ReceiveAsync(Edit()));
        Assert.Empty(harness.Handler.Received);

        await harness.ConnectAsync();
        var retried = harness.Module.Calls[1].Args;
        Assert.NotEqual(failed[1], retried[1]);
        Assert.Equal(1, StateVersionOf(retried[3]));
        await harness.Channel.SendAsync(Outcome());
        Assert.Equal((retried[1], 2L), (harness.Module.Calls[2].Args[1], StateVersionOf(harness.Module.Calls[2].Args[2])));
    }

    [Fact]
    public async Task ConnectedIsSentOnlyByConnectAsync()
    {
        var harness = new Harness();
        await harness.ConnectAsync();
        var exception = await Assert.ThrowsAsync<ProtocolViolationException>(() => harness.Channel.SendAsync(new ConnectedMessage("Development", ScriptVerbosity.Debug)).AsTask());
        Assert.Equal("type", exception.Problem.Member);
        Assert.Single(harness.Module.Calls);

        harness.Handler.Replies.Enqueue(new ConnectedMessage("Development", ScriptVerbosity.Debug));
        Assert.Null(await harness.Channel.ReceiveAsync(Edit()));
        AssertRejected(harness.Diagnostics, "type");

        await harness.Channel.SendAsync(Outcome());
        Assert.Equal(2, StateVersionOf(harness.Module.Calls[^1].Args[^1]));
    }

    [Fact]
    public async Task AReplyThatBreaksTheCatalogIsReportedAndDropped()
    {
        var harness = new Harness();
        await harness.ConnectAsync();
        harness.Handler.Replies.Enqueue(new OutcomeMessage(0, OutcomeKind.Accepted));
        Assert.Null(await harness.Channel.ReceiveAsync(Edit()));
        AssertRejected(harness.Diagnostics, "outcome.sequence");

        await harness.Channel.SendAsync(Outcome());
        Assert.Equal(2, StateVersionOf(harness.Module.Calls[^1].Args[^1]));
    }

    [Fact]
    public async Task HostileInputIsDroppedReportedOnceWithItsMemberAndCountedUntilDispose()
    {
        var harness = new Harness();
        await harness.ConnectAsync();
        var inputs = ProtocolFixtures.Invalid()
            .Where(entry => entry.Direction == ProtocolDirection.ToDotNet)
            .Select(entry => entry.Json)
            .Concat(ProtocolFixtures.Valid().Where(entry => entry.Direction == ProtocolDirection.ToScript).Select(entry => entry.Message.GetRawText()))
            .Prepend(Edit(OtherId))
            .Append(null!)
            .ToArray();
        Assert.True(inputs.Length > 100);

        foreach (var json in inputs)
        {
            Assert.Null(await harness.Channel.ReceiveAsync(json));
        }

        Assert.Empty(harness.Handler.Received);
        Assert.Single(harness.Module.Calls);
        AssertRejected(harness.Diagnostics, "edit.controlId");
        var descriptor = AwcDiagnosticDescriptors.ProtocolMessageRejected;
        Assert.Equal(("Awc.Blazor.Interop", LogLevel.Warning), (descriptor.Category, descriptor.Level));
        Assert.Equal([new AwcDiagnosticArg("member", "member")], descriptor.Args);

        await harness.Channel.DisposeAsync();
        Assert.Equal(2, harness.Diagnostics.Reports.Count);
        var (summary, count) = harness.Diagnostics.Reports[1];
        Assert.Same(AwcDiagnosticDescriptors.ProtocolMessagesSuppressed, summary);
        Assert.Equal([inputs.Length - 1], count);
    }

    [Fact]
    public async Task TheReportedMemberNamesWhereAMessageFailedNeverAValue()
    {
        var harness = new Harness();
        await harness.ConnectAsync();
        Assert.Null(await harness.Channel.ReceiveAsync("""{"type":"command","name":"x","payload":1,"secret-value":1}"""));
        AssertRejected(harness.Diagnostics, "command.*");
        await harness.Channel.DisposeAsync();
        Assert.Single(harness.Diagnostics.Reports);
    }

    [Fact]
    public async Task EveryValidScriptMessageReachesTheHandlerOnce()
    {
        var harness = new Harness();
        await harness.ConnectAsync();
        var valid = ProtocolFixtures.Valid().Where(entry => entry.Direction == ProtocolDirection.ToDotNet).ToArray();
        foreach (var entry in valid)
        {
            Assert.Null(await harness.Channel.ReceiveAsync(entry.Message.GetRawText()));
        }

        Assert.Empty(harness.Diagnostics.Reports);
        Assert.Equal(valid.Length, harness.Handler.Received.Count);
        var edit = harness.Handler.Received.OfType<EditMessage>().First();
        Assert.Equal((ControlId, 0L, 0L, 1L, "a"), (edit.ControlId, edit.BindingGeneration, edit.BaseRevision, edit.Sequence, edit.Value.GetString()));
        Assert.Single(harness.Module.Calls);
    }

    [Fact]
    public async Task ReceiveBeforeConnectIsIgnored()
    {
        var harness = new Harness();
        Assert.Null(await harness.Channel.ReceiveAsync(Edit()));
        Assert.Empty(harness.Handler.Received);
        Assert.Empty(harness.Diagnostics.Reports);
    }

    [Fact]
    public async Task DisposeDisconnectsItsConnectionOnceReleasesTheReferenceAndSilencesTheChannel()
    {
        var harness = new Harness();
        await harness.ConnectAsync();
        var (connectionId, reference) = (harness.Module.Calls[0].Args[1], Assert.IsType<DotNetObjectReference<JsControlChannel>>(harness.Module.Calls[0].Args[2]));

        await harness.Channel.DisposeAsync();
        await harness.Channel.DisposeAsync();
        Assert.Equal(["connect", "disconnect"], harness.Module.Calls.Select(call => call.Identifier));
        Assert.Equal([ControlId, connectionId], harness.Module.Calls[1].Args);
        Assert.Throws<ObjectDisposedException>(() => reference.Value);

        await harness.Channel.SendAsync(Outcome());
        await harness.ConnectAsync();
        Assert.Equal(2, harness.Module.Calls.Count);
        Assert.Null(await harness.Channel.ReceiveAsync(Edit()));
        Assert.Empty(harness.Handler.Received);
        Assert.Empty(harness.Diagnostics.Reports);
    }

    [Fact]
    public async Task DisposeSwallowsAnUnreachableScriptAndStillReleasesTheReference()
    {
        foreach (var failure in new Exception[]
        {
            new JSDisconnectedException("The circuit is gone."),
            new JSException("The module threw."),
            new TaskCanceledException("The call timed out."),
            new ObjectDisposedException("module"),
        })
        {
            var harness = new Harness();
            harness.Module.Fail = identifier => identifier == "disconnect" ? failure : null;
            await harness.ConnectAsync();
            var reference = Assert.IsType<DotNetObjectReference<JsControlChannel>>(harness.Module.Calls[0].Args[2]);

            await harness.Channel.DisposeAsync();
            Assert.Equal(["connect", "disconnect"], harness.Module.Calls.Select(call => call.Identifier));
            Assert.Throws<ObjectDisposedException>(() => reference.Value);
        }
    }

    [Fact]
    public async Task DisposeBeforeConnectCallsNothing()
    {
        var harness = new Harness();
        await harness.Channel.DisposeAsync();
        await harness.ConnectAsync();
        Assert.Empty(harness.Module.Calls);
    }

    [Fact]
    public async Task AReplyCompletedAfterDisposeIsDropped()
    {
        var harness = new Harness();
        await harness.ConnectAsync();
        var pending = new TaskCompletionSource<ToScriptMessage?>(TaskCreationOptions.RunContinuationsAsynchronously);
        harness.Handler.Respond = _ => new ValueTask<ToScriptMessage?>(pending.Task);

        var receive = harness.Channel.ReceiveAsync(Edit());
        await harness.Channel.DisposeAsync();
        pending.SetResult(Outcome());
        Assert.Null(await receive);
    }

    [Fact]
    public void TheConstructorRequiresAControlIdentityAndItsCollaborators()
    {
        var (module, handler, diagnostics) = (new RecordingModule(), new ScriptedHandler(), new RecordingDiagnostics());
        foreach (var controlId in new[] { ControlId.ToUpperInvariant(), ControlId[1..], "01234567-89ab-cdef-0123-456789abcdef", "", null })
        {
            Assert.Throws<ArgumentException>(() => new JsControlChannel(module, controlId!, handler, diagnostics));
        }

        Assert.Throws<ArgumentNullException>(() => new JsControlChannel(null!, ControlId, handler, diagnostics));
        Assert.Throws<ArgumentNullException>(() => new JsControlChannel(module, ControlId, null!, diagnostics));
        Assert.Throws<ArgumentNullException>(() => new JsControlChannel(module, ControlId, handler, null!));
    }

    [Fact]
    public async Task CrossingTracesReplayFromTheDotNetSide()
    {
        var files = ProtocolFixtures.CrossingFiles();
        Assert.Equal(["out-of-order-snapshot-ack.json", "reconnect.json", "regen-vs-edit.json", "reset-vs-edit.json"], files);
        foreach (var file in files)
        {
            var trace = ProtocolFixtures.Read("crossing/" + file);
            var controlId = trace.GetProperty("controlId").GetString()!;
            var defaultConnection = trace.GetProperty("connectionId").GetString()!;
            var module = new RecordingModule();
            var handler = new ScriptedHandler();
            var diagnostics = new RecordingDiagnostics();
            // Each .NET connection of the trace is its own channel; the fixture's connection id
            // maps to the id that channel created.
            var channels = new Dictionary<string, (JsControlChannel Channel, string ConnectionId)>(StringComparer.Ordinal);
            var steps = trace.GetProperty("steps").EnumerateArray().ToArray();
            for (var index = 0; index < steps.Length; index++)
            {
                var step = steps[index];
                var where = $"{file} step {index + 1}";
                var op = step.GetProperty("op").GetString();
                var via = step.TryGetProperty("via", out var viaElement) ? viaElement.GetString() : null;
                var connection = step.TryGetProperty("connection", out var connectionElement) ? connectionElement.GetString()! : defaultConnection;
                var message = step.TryGetProperty("message", out var messageElement) ? messageElement : default;
                if (step.GetProperty("at").GetString() == "script")
                {
                    // The script replays these; here every message must at least be valid.
                    if (op != "disconnect")
                    {
                        var parsed = op == "send"
                            ? ProtocolCodec.TryParseToDotNet(message.GetRawText(), out _)
                            : ProtocolCodec.TryParseToScript(message.GetRawText(), out _);
                        Assert.True(parsed, where);
                    }

                    continue;
                }

                switch (op, via)
                {
                    case ("send", "connect"):
                        Assert.True(ProtocolCodec.TryParseToScript(message.GetRawText(), out var connect), where);
                        var connected = Assert.IsType<ConnectedMessage>(connect);
                        var channel = new JsControlChannel(module, controlId, handler, diagnostics);
                        await channel.ConnectAsync(connected.Environment, connected.Verbosity);
                        var created = (string)module.Calls[^1].Args[1]!;
                        Assert.DoesNotContain(channels.Values, existing => existing.ConnectionId == created);
                        channels.Add(connection, (channel, created));
                        AssertLastCall(module, "connect", controlId, created, message, where);
                        break;
                    case ("send", "receive"):
                        Assert.True(ProtocolCodec.TryParseToScript(message.GetRawText(), out var outbound), where);
                        await channels[connection].Channel.SendAsync(outbound with { StateVersion = 0 });
                        AssertLastCall(module, "receive", controlId, channels[connection].ConnectionId, message, where);
                        break;
                    case ("receive", null):
                        var next = index + 1 < steps.Length ? steps[index + 1] : default;
                        var answered = next.ValueKind == JsonValueKind.Object && next.GetProperty("at").GetString() == "dotnet" &&
                            next.TryGetProperty("via", out var nextVia) && nextVia.GetString() == "reply";
                        if (answered)
                        {
                            Assert.True(ProtocolCodec.TryParseToScript(next.GetProperty("message").GetRawText(), out var reply), where);
                            handler.Replies.Enqueue(reply with { StateVersion = 0 });
                        }

                        var before = handler.Received.Count;
                        var result = await channels[connection].Channel.ReceiveAsync(message.GetRawText());
                        Assert.Equal(before + 1, handler.Received.Count);
                        Assert.True(ProtocolFixtures.JsonEquals(ProtocolCodec.Serialize(handler.Received[^1]), message), where);
                        if (answered)
                        {
                            Assert.True(result is not null && ProtocolFixtures.JsonEquals(result, next.GetProperty("message")), $"{where}: reply {result}");
                        }
                        else
                        {
                            Assert.Null(result);
                        }

                        break;
                    case ("send", "reply"):
                        // Checked with the receive it answers, which is the step before it.
                        Assert.Equal(("dotnet", "receive"), (steps[index - 1].GetProperty("at").GetString(), steps[index - 1].GetProperty("op").GetString()));
                        break;
                    case ("dispose", null):
                        await channels[connection].Channel.DisposeAsync();
                        Assert.Equal(("disconnect", controlId, channels[connection].ConnectionId), (module.Calls[^1].Identifier, module.Calls[^1].Args[0], module.Calls[^1].Args[1]));
                        break;
                    default:
                        Assert.Fail($"{where}: unknown step {op} {via}");
                        break;
                }
            }

            Assert.Empty(diagnostics.Reports);
        }
    }

    private static void AssertLastCall(RecordingModule module, string identifier, string controlId, string connectionId, JsonElement message, string where)
    {
        var (actual, args) = module.Calls[^1];
        Assert.Equal(identifier, actual);
        Assert.Equal(controlId, args[0]);
        Assert.Equal(connectionId, args[1]);
        // connect ends with the runtime key (Story 1.15), so its message is its fourth argument.
        var json = (string)args[identifier == JsControlChannel.ConnectIdentifier ? 3 : args.Length - 1]!;
        Assert.True(ProtocolFixtures.JsonEquals(json, message), $"{where}: sent {json}");
    }
}
