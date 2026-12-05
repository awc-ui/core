using System.Text.Json;
using System.Threading.Channels;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class MdCheckboxMethodTests : BunitContext
{
    private static readonly TimeSpan Deadline = TimeSpan.FromSeconds(5);
    private static CancellationToken TestCancellation => Xunit.TestContext.Current.CancellationToken;

    [Fact]
    public async Task FocusWaitsForAttachAndUsesTheCorrelatedHostMethod()
    {
        var peer = Start();
        var started = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var connect = new TaskCompletionSource<string?>(TaskCreationOptions.RunContinuationsAsynchronously);
        peer.Module.AwaitProductConnect = (_, _) =>
        {
            started.SetResult();
            return new(connect.Task);
        };
        var field = Render<MdCheckbox>();
        await started.Task.WaitAsync(Deadline, TestCancellation);

        var focusing = field.Instance.FocusAsync(TestCancellation);
        await field.InvokeAsync(() => Assert.Empty(peer.Sent));
        Assert.False(focusing.IsCompleted);
        connect.SetResult("connected");

        var call = await peer.Next();
        Assert.Equal("focusHost", call.Name);
        Assert.Equal(0, call.Args.GetArrayLength());
        Assert.Equal(4, call.StateVersion);
        Assert.Collection(peer.Sent,
            message => Assert.IsType<SnapshotMessage>(message),
            message => Assert.IsType<ValueMessage>(message),
            message => Assert.Equal(call.CorrelationId, Assert.IsType<MethodCallMessage>(message).CorrelationId));
        Assert.False(focusing.IsCompleted);

        await peer.Reply(call, MethodResultStatus.Ok, Json("null"));
        await focusing.WaitAsync(Deadline, TestCancellation);
    }

    [Fact]
    public async Task FocusDistinguishesNotReadyFromAnInvalidResult()
    {
        var peer = Start();
        var field = Render<MdCheckbox>();

        var first = field.Instance.FocusAsync(TestCancellation);
        var firstCall = await peer.Next();
        var second = field.Instance.FocusAsync(TestCancellation);
        var secondCall = await peer.Next();
        Assert.True(secondCall.CorrelationId > firstCall.CorrelationId);

        await peer.Reply(secondCall, MethodResultStatus.NotReady);
        var failure = await Assert.ThrowsAsync<AwcMethodNotReadyException>(() => second.WaitAsync(Deadline, TestCancellation));
        Assert.Equal("focusHost", failure.MethodName);
        Assert.False(first.IsCompleted);

        await peer.Reply(firstCall, MethodResultStatus.Ok, Json("true"));
        await Assert.ThrowsAsync<JSException>(() => first.WaitAsync(Deadline, TestCancellation));
    }

    [Fact]
    public async Task CallerCancellationBeforeAttachDoesNotSendFocusWhenConnectEventuallySucceeds()
    {
        var peer = Start();
        var connect = new TaskCompletionSource<string?>(TaskCreationOptions.RunContinuationsAsynchronously);
        peer.Module.AwaitProductConnect = (_, _) => new(connect.Task);
        var field = Render<MdCheckbox>();
        using var caller = CancellationTokenSource.CreateLinkedTokenSource(TestCancellation);
        var abandoned = field.Instance.FocusAsync(caller.Token);
        await caller.CancelAsync();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => abandoned.WaitAsync(Deadline, TestCancellation));

        var active = field.Instance.FocusAsync(TestCancellation);
        connect.SetResult("connected");
        var call = await peer.Next();
        Assert.Single(peer.Sent.OfType<MethodCallMessage>());
        await peer.Reply(call, MethodResultStatus.Ok, Json("null"));
        await active.WaitAsync(Deadline, TestCancellation);
    }

    [Fact]
    public async Task DisposalClosesPendingFocusAndIgnoresTheOldEndpoint()
    {
        var peer = Start();
        var field = Render<MdCheckbox>();
        var focusing = field.Instance.FocusAsync(TestCancellation);
        var call = await peer.Next();
        var endpoint = peer.Endpoint;

        await DisposeComponentsAsync();
        await Assert.ThrowsAsync<ObjectDisposedException>(() => focusing.WaitAsync(Deadline, TestCancellation));
        Assert.Single(peer.Module.Calls, item => item.Identifier == "disconnect");
        var late = new MethodResultMessage(call.CorrelationId, MethodResultStatus.Ok, Json("null"));
        Assert.Null(await endpoint.ReceiveAsync(ProtocolCodec.Serialize(late)));
    }

    [Fact]
    public async Task StaticCheckboxCannotFocusOrImportTheModule()
    {
        var peer = Start(interactive: false);
        var field = Render<MdCheckbox>();

        await Assert.ThrowsAsync<InvalidOperationException>(() => field.Instance.FocusAsync(TestCancellation));
        Assert.Empty(peer.Module.Calls);
    }

    private FocusPeer Start(bool interactive = true)
    {
        var peer = new FocusPeer();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(peer.Module));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo(interactive ? "Server" : "Static", isInteractive: interactive));
        return peer;
    }

    private static JsonElement Json(string value)
    {
        using var document = JsonDocument.Parse(value);
        return document.RootElement.Clone();
    }

    private sealed class FocusPeer
    {
        private readonly Channel<MethodCallMessage> _calls = Channel.CreateUnbounded<MethodCallMessage>();

        internal RecordingModule Module { get; } = new();

        internal FocusPeer() => Module.Fail = identifier =>
        {
            if (identifier == "receive" && Parse(Module.Calls[^1].Args[2]) is MethodCallMessage call)
            {
                _calls.Writer.TryWrite(call);
            }

            return null;
        };

        internal ToScriptMessage[] Sent => Module.Calls.Where(call => call.Identifier == "receive")
            .Select(call => Parse(call.Args[2])).ToArray();

        internal JsControlChannel Endpoint =>
            Assert.IsType<DotNetObjectReference<JsControlChannel>>(Module.Calls[0].Args[2]).Value;

        internal Task<MethodCallMessage> Next() =>
            _calls.Reader.ReadAsync(TestCancellation).AsTask().WaitAsync(Deadline, TestCancellation);

        internal async Task Reply(MethodCallMessage call, MethodResultStatus status, JsonElement result = default) =>
            Assert.Null(await Endpoint.ReceiveAsync(ProtocolCodec.Serialize(new MethodResultMessage(call.CorrelationId, status, result))));

        private static ToScriptMessage Parse(object? invocationArg)
        {
            var json = Assert.IsType<JsonElement>(invocationArg).GetRawText();
            Assert.True(ProtocolCodec.TryParseToScript(json, out var message));
            return message;
        }
    }
}
