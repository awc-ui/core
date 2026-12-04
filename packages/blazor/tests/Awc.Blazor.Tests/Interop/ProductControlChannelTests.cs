using System.Text.Json;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Protocol;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Interop;

public sealed class ProductControlChannelTests
{
    private const string ControlId = "0123456789abcdef0123456789abcdef";
    private const string AttachId = "fedcba9876543210fedcba9876543210";
    private static readonly JsonElement Product = ProtocolFixtures.Read("interop.json").GetProperty("productModule");

    [Fact]
    public async Task ProductCallsMatchFrozenFixtureAndUseOneConnectionId()
    {
        var module = new RecordingModule();
        var channel = new JsControlChannel(module, ControlId, new ScriptedHandler(), new RecordingDiagnostics());

        Assert.Equal(ControlConnectResult.Connected, await channel.ConnectAsync("Production", ScriptVerbosity.Warning, AttachId));
        await channel.SendAsync(new OutcomeMessage(1, OutcomeKind.Accepted));
        await channel.DisposeAsync();

        Assert.Equal(["connected", "duplicate"], ProtocolFixtures.Strings(Product.GetProperty("connectResult")));
        Assert.Equal(["connect", "receive", "disconnect"], module.Calls.Select(call => call.Identifier));
        foreach (var (identifier, args) in module.Calls)
        {
            Assert.Equal(ProtocolFixtures.Strings(Product.GetProperty(identifier)), args.Select(RecordingModule.KindOf));
            Assert.Equal(ControlId, args[0]);
        }

        var connect = module.Calls[0].Args;
        Assert.Equal(AttachId, connect[5]);
        Assert.Equal(JsControlChannel.RuntimeKey, connect[4]);
        Assert.True(Guid.TryParseExact(Assert.IsType<string>(connect[1]), "N", out _));
        Assert.True(ProtocolCodec.TryParseToScript(Assert.IsType<string>(connect[3]), out var packet));
        Assert.Equal(1, Assert.IsType<ConnectedMessage>(packet).StateVersion);
        var sent = Assert.IsType<JsonElement>(module.Calls[1].Args[2]);
        Assert.True(ProtocolCodec.TryParseToScript(sent.GetRawText(), out var message));
        var accepted = Assert.IsType<OutcomeMessage>(message);
        Assert.Equal(OutcomeKind.Accepted, accepted.Kind);
        Assert.Equal(2, accepted.StateVersion);
        Assert.Single(module.Calls.Select(call => call.Args[1]).Distinct());
    }

    [Theory]
    [InlineData("hasOwnProperty")]
    [InlineData("__dotNetObject")]
    [InlineData("__jsObjectId")]
    [InlineData("__byte[]")]
    [InlineData("__dotNetStream")]
    public async Task ProductSendsMetadataAsJsonTextWhenBlazorCouldReviveItsMembers(string attribute)
    {
        var module = new RecordingModule();
        var channel = new JsControlChannel(module, ControlId, new ScriptedHandler(), new RecordingDiagnostics());
        Assert.Equal(ControlConnectResult.Connected, await channel.ConnectAsync("Production", ScriptVerbosity.Warning, AttachId));

        var presentation = JsonSerializer.SerializeToElement(new
        {
            attributes = new Dictionary<string, string>(StringComparer.Ordinal) { [attribute] = "preserved" },
        });
        await channel.SendAsync(new SnapshotMessage(0, 0, presentation));
        await channel.SendAsync(new ValueMessage(0, 0, JsonSerializer.SerializeToElement("next"), ValueDirective.Apply));
        await channel.DisposeAsync();

        var sent = Assert.IsType<string>(module.Calls[1].Args[2]);
        Assert.True(ProtocolCodec.TryParseToScript(sent, out var message));
        var snapshot = Assert.IsType<SnapshotMessage>(message);
        Assert.Equal(2, snapshot.StateVersion);
        Assert.Equal("preserved", snapshot.Presentation.GetProperty("attributes").GetProperty(attribute).GetString());
        Assert.Equal(3, Assert.IsType<JsonElement>(module.Calls[2].Args[2]).GetProperty("stateVersion").GetInt32());
    }

    [Fact]
    public async Task DisposeReleasesItsReferenceWhenTheRejectionSummaryLoggerThrows()
    {
        var module = new RecordingModule();
        var summaryReports = 0;
        var diagnostics = new RecordingDiagnostics
        {
            BeforeReport = descriptor =>
            {
                if (descriptor == AwcDiagnosticDescriptors.ProtocolMessagesSuppressed)
                {
                    summaryReports++;
                    throw new InvalidOperationException("Logging provider failed.");
                }
            },
        };
        var channel = new JsControlChannel(module, ControlId, new ScriptedHandler(), diagnostics);
        Assert.Equal(ControlConnectResult.Connected, await channel.ConnectAsync("Production", ScriptVerbosity.Warning, AttachId));
        var reference = Assert.IsType<DotNetObjectReference<JsControlChannel>>(module.Calls[0].Args[2]);
        Assert.Null(await channel.ReceiveAsync("{}"));
        Assert.Null(await channel.ReceiveAsync("{}"));

        await channel.DisposeAsync();
        await channel.DisposeAsync();

        Assert.Equal(1, summaryReports);
        Assert.Equal(["connect", "disconnect"], module.Calls.Select(call => call.Identifier));
        Assert.Throws<ObjectDisposedException>(() => reference.Value);
    }

    [Fact]
    public async Task AFailedUpdateCompletedAfterDisposalDoesNotFaultOrResurrectTheChannel()
    {
        var reply = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var module = new RecordingModule { PendingReceive = reply.Task };
        var channel = new JsControlChannel(module, ControlId, new ScriptedHandler(), new RecordingDiagnostics());
        Assert.Equal(ControlConnectResult.Connected, await channel.ConnectAsync("Production", ScriptVerbosity.Warning, AttachId));
        var reference = Assert.IsType<DotNetObjectReference<JsControlChannel>>(module.Calls[0].Args[2]);
        var update = channel.SendAsync(new OutcomeMessage(1, OutcomeKind.Accepted)).AsTask();
        Assert.False(update.IsCompleted);

        await channel.DisposeAsync();
        Assert.Throws<ObjectDisposedException>(() => reference.Value);
        reply.SetException(new JSDisconnectedException("The circuit was closed."));
        await update;

        await channel.SendAsync(new OutcomeMessage(2, OutcomeKind.Accepted));
        Assert.Equal(["connect", "receive", "disconnect"], module.Calls.Select(call => call.Identifier));
        Assert.Single(module.Calls.Select(call => call.Args[1]).Distinct());
    }

    [Fact]
    public async Task UnsettledProductDisconnectReleasesTheReferenceAtTheDeadline()
    {
        var reply = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var module = new RecordingModule { PendingDisconnect = reply.Task };
        var handler = new ScriptedHandler();
        var channel = new JsControlChannel(module, ControlId, handler, new RecordingDiagnostics());
        Assert.Equal(ControlConnectResult.Connected, await channel.ConnectAsync("Production", ScriptVerbosity.Warning, AttachId));
        var reference = Assert.IsType<DotNetObjectReference<JsControlChannel>>(module.Calls[0].Args[2]);

        var dispose = channel.DisposeAsync().AsTask();
        try
        {
            Assert.False(dispose.IsCompleted);
            await dispose.WaitAsync(TimeSpan.FromSeconds(15), TestContext.Current.CancellationToken);
            Assert.False(reply.Task.IsCompleted);
            Assert.Throws<ObjectDisposedException>(() => reference.Value);
            Assert.Null(await channel.ReceiveAsync("{}"));
            Assert.Empty(handler.Received);
        }
        finally
        {
            reply.TrySetResult();
        }

        await channel.DisposeAsync();
        Assert.Equal(["connect", "disconnect"], module.Calls.Select(call => call.Identifier));
    }

    [Fact]
    public async Task DuplicateCannotSendOrDisconnectAndReleasesItsReference()
    {
        var module = new RecordingModule { ProductConnectResult = "duplicate" };
        var channel = new JsControlChannel(module, ControlId, new ScriptedHandler(), new RecordingDiagnostics());

        Assert.Equal(ControlConnectResult.Duplicate, await channel.ConnectAsync("Production", ScriptVerbosity.Warning, AttachId));
        await Assert.ThrowsAsync<InvalidOperationException>(() => channel.SendAsync(new OutcomeMessage(1, OutcomeKind.Accepted)).AsTask());
        await channel.DisposeAsync();
        var call = Assert.Single(module.Calls);
        var reference = Assert.IsType<DotNetObjectReference<JsControlChannel>>(call.Args[2]);
        Assert.Throws<ObjectDisposedException>(() => reference.Value);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("CONNECTED")]
    [InlineData("unknown")]
    public async Task UnexpectedConnectResultsClearProvisionalState(string? result)
    {
        var module = new RecordingModule { ProductConnectResult = result };
        var channel = new JsControlChannel(module, ControlId, new ScriptedHandler(), new RecordingDiagnostics());

        await Assert.ThrowsAsync<JSException>(() => channel.ConnectAsync("Production", ScriptVerbosity.Warning, AttachId).AsTask());
        var failed = module.Calls[0];
        Assert.Collection(module.Calls,
            call => Assert.Equal("connect", call.Identifier),
            call => Assert.Equal(("disconnect", failed.Args[1]), (call.Identifier, call.Args[1])));
        var reference = Assert.IsType<DotNetObjectReference<JsControlChannel>>(failed.Args[2]);
        Assert.Throws<ObjectDisposedException>(() => reference.Value);
        module.ProductConnectResult = "connected";
        Assert.Equal(ControlConnectResult.Connected, await channel.ConnectAsync("Production", ScriptVerbosity.Warning, AttachId));
        Assert.NotEqual(failed.Args[1], module.Calls[2].Args[1]);
        await channel.DisposeAsync();
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task LostReplyCleansOnlyTheAttemptEvenIfItsRegistrationWasReplaced(bool replace)
    {
        var module = new RecordingModule();
        var replacement = Guid.NewGuid().ToString("N");
        string? active = null;
        string? attempted = null;
        module.AwaitProductConnect = (args, token) =>
        {
            Assert.True(token.CanBeCanceled);
            active = attempted = Assert.IsType<string>(args[1]);
            if (replace)
            {
                active = replacement;
            }

            return ValueTask.FromException<string?>(new TaskCanceledException("Connect reply lost"));
        };
        module.Fail = identifier =>
        {
            if (identifier == "disconnect" && Equals(module.Calls[^1].Args[1], active))
            {
                active = null;
            }

            return null;
        };
        var channel = new JsControlChannel(module, ControlId, new ScriptedHandler(), new RecordingDiagnostics());

        await Assert.ThrowsAsync<TaskCanceledException>(() => channel.ConnectAsync("Production", ScriptVerbosity.Warning, AttachId).AsTask());
        await channel.DisposeAsync();

        Assert.Equal(replace ? replacement : null, active);
        Assert.Collection(module.Calls,
            call => Assert.Equal(("connect", attempted), (call.Identifier, call.Args[1])),
            call => Assert.Equal(("disconnect", attempted), (call.Identifier, call.Args[1])));
        var reference = Assert.IsType<DotNetObjectReference<JsControlChannel>>(module.Calls[0].Args[2]);
        Assert.Throws<ObjectDisposedException>(() => reference.Value);
    }

    [Fact]
    public async Task ProductRegistrationAfterDisposalStartsIsClosedAfterItsReply()
    {
        var module = new RecordingModule();
        var sent = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var allowRegistration = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        string? active = null;
        module.AwaitProductConnect = async (args, token) =>
        {
            sent.SetResult();
            await allowRegistration.Task.WaitAsync(token);
            active = Assert.IsType<string>(args[1]);
            return "connected";
        };
        module.Fail = identifier =>
        {
            if (identifier == "disconnect" && Equals(module.Calls[^1].Args[1], active))
            {
                active = null;
            }

            return null;
        };
        var channel = new JsControlChannel(module, ControlId, new ScriptedHandler(), new RecordingDiagnostics());

        var connecting = channel.ConnectAsync("Production", ScriptVerbosity.Warning, AttachId).AsTask();
        await sent.Task.WaitAsync(TestContext.Current.CancellationToken);
        var disposing = channel.DisposeAsync().AsTask();
        Assert.False(disposing.IsCompleted);
        Assert.Single(module.Calls);
        allowRegistration.SetResult();
        Assert.Equal(ControlConnectResult.Disposed, await connecting);
        await disposing;

        Assert.Null(active);
        var attempted = module.Calls[0].Args[1];
        Assert.Collection(module.Calls,
            call => Assert.Equal("connect", call.Identifier),
            call => Assert.Equal(("disconnect", attempted), (call.Identifier, call.Args[1])));
    }
}
