using System.Collections.Concurrent;
using System.Text.Json;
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

public sealed class MdTextFieldMethodTests : BunitContext
{
    private static readonly TimeSpan TestDeadline = TimeSpan.FromSeconds(10);
    private static CancellationToken TestCancellation => Xunit.TestContext.Current.CancellationToken;

    [Fact]
    public async Task InitialSendsOverlapInOrderAndMethodsWaitForBothReplies()
    {
        var field = Start();
        var module = new MethodModule();
        var handshake = Gate<string?>();
        var presentation = Gate();
        var presentationSent = Gate();
        var value = Gate();
        var valueSent = Gate();
        module.Recorder.AwaitProductConnect = (_, _) => new(handshake.Task);
        module.OnReceive = message => message switch
        {
            SnapshotMessage => Hold(presentationSent, presentation),
            ValueMessage => Hold(valueSent, value),
            _ => null,
        };

        var focus = field.Instance.FocusAsync(TestCancellation);
        var connecting = Connect(field, module);
        await field.InvokeAsync(() => Assert.Empty(module.Messages));
        handshake.SetResult("connected");
        await presentationSent.Task.WaitAsync(TestDeadline, TestCancellation);
        await valueSent.Task.WaitAsync(TestDeadline, TestCancellation);
        await field.InvokeAsync(() => Assert.Collection(module.Messages,
            message => Assert.Equal(2, Assert.IsType<SnapshotMessage>(message).StateVersion),
            message => Assert.Equal(3, Assert.IsType<ValueMessage>(message).StateVersion)));
        value.SetResult();
        await field.InvokeAsync(() => Assert.DoesNotContain(module.Messages, message => message is MethodCallMessage));
        Assert.False(focus.IsCompleted);
        presentation.SetResult();
        await connecting.WaitAsync(TestDeadline, TestCancellation);
        var call = await FindCall(field, module, "setFocus");
        Assert.Equal(4, call.StateVersion);
        Assert.Equal(0, call.Args.GetArrayLength());
        await Reply(module, call, MethodResultStatus.Ok, Json("null"));
        await focus.WaitAsync(TestDeadline, TestCancellation);
    }

    [Fact]
    public async Task ImmediateSnapshotFailureClosesTheChannelWithoutSendingAValue()
    {
        var field = Start();
        var error = new JSException("Snapshot send failed.");
        var module = new MethodModule
        {
            OnReceive = message => message is SnapshotMessage ? Task.FromException(error) : null,
        };

        Assert.Same(error, await Assert.ThrowsAsync<JSException>(() => Connect(field, module)));
        Assert.IsType<SnapshotMessage>(Assert.Single(module.Messages));
        Assert.Contains(module.Recorder.Calls, call => call.Identifier == "disconnect");
    }

    [Fact]
    public async Task DisposingDuringOverlappingInitialSendsClosesTheEndpointAndUnsentMethods()
    {
        var field = Start();
        var replies = Gate();
        var valueSent = Gate();
        var module = new MethodModule
        {
            OnReceive = message => message is ValueMessage ? Hold(valueSent, replies) : replies.Task,
        };
        var focus = field.Instance.FocusAsync(TestCancellation);
        var connecting = Connect(field, module);
        await valueSent.Task.WaitAsync(TestDeadline, TestCancellation);
        var reference = Assert.IsType<DotNetObjectReference<JsControlChannel>>(module.Recorder.Calls[0].Args[2]);

        await field.InvokeAsync(async () => await field.Instance.DisposeAsync());
        await Assert.ThrowsAsync<ObjectDisposedException>(() => focus.WaitAsync(TestDeadline, TestCancellation));
        Assert.Throws<ObjectDisposedException>(() => reference.Value);
        Assert.Single(module.Recorder.Calls, call => call.Identifier == "disconnect");

        replies.SetException(new JSDisconnectedException("The old host is gone."));
        await connecting.WaitAsync(TestDeadline, TestCancellation);
        Assert.DoesNotContain(module.Messages, message => message is MethodCallMessage);
    }

    [Fact]
    public async Task CorrelatesOutOfOrderRepliesAndValidatesTypedResults()
    {
        var field = Start();
        var module = new MethodModule();
        await Connect(field, module);

        Assert.Throws<ArgumentException>(() =>
        {
            _ = field.Instance.SetCustomValidityAsync("\ud800", TestCancellation);
        });
        var select = field.Instance.SelectAsync(TestCancellation);
        var check = field.Instance.CheckValidityAsync(TestCancellation);
        var report = field.Instance.ReportValidityAsync(TestCancellation);
        var set = field.Instance.SetCustomValidityAsync("A \"required\" field", TestCancellation);
        var selectCall = await FindCall(field, module, "select");
        var checkCall = await FindCall(field, module, "checkValidity");
        var reportCall = await FindCall(field, module, "reportValidity");
        var setCall = await FindCall(field, module, "setCustomValidity");
        Assert.Equal(4, new[] { selectCall, checkCall, reportCall, setCall }.Select(call => call.CorrelationId).Distinct().Count());
        Assert.Equal("A \"required\" field", Assert.Single(setCall.Args.EnumerateArray()).GetString());

        await Reply(module, reportCall, MethodResultStatus.Ok, Json("true"));
        Assert.True(await report.WaitAsync(TestDeadline, TestCancellation));
        Assert.False(check.IsCompleted);
        await Reply(module, checkCall, MethodResultStatus.Ok, Json("false"));
        Assert.False(await check.WaitAsync(TestDeadline, TestCancellation));
        await Reply(module, setCall, MethodResultStatus.Ok, Json("null"));
        await set.WaitAsync(TestDeadline, TestCancellation);
        await Reply(module, selectCall, MethodResultStatus.Ok, Json("true"));
        await Assert.ThrowsAsync<JSException>(() => select.WaitAsync(TestDeadline, TestCancellation));

        var focus = field.Instance.FocusAsync(TestCancellation);
        var call = await FindCall(field, module, "setFocus");
        await Reply(module, call, MethodResultStatus.NotReady);
        var notReady = await Assert.ThrowsAsync<AwcMethodNotReadyException>(() => focus.WaitAsync(TestDeadline, TestCancellation));
        Assert.Equal("setFocus", notReady.MethodName);
    }

    [Fact]
    public async Task CancelledWorkAndRepliesFromAnotherConnectionCannotSettleTheCurrentCall()
    {
        var field = Start();
        var other = Render<MdTextField>();
        var module = new MethodModule();
        var otherModule = new MethodModule();
        await Connect(field, module);
        await Connect(other, otherModule);

        using var caller = CancellationTokenSource.CreateLinkedTokenSource(TestCancellation);
        var first = field.Instance.FocusAsync(caller.Token);
        var firstCall = await FindCall(field, module, "setFocus");
        await caller.CancelAsync();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => first.WaitAsync(TestDeadline, TestCancellation));

        var next = field.Instance.SelectAsync(TestCancellation);
        var nextCall = await FindCall(field, module, "select");
        await Reply(module, firstCall, MethodResultStatus.Ok, Json("null"));
        await Reply(otherModule, nextCall, MethodResultStatus.Ok, Json("null"));
        Assert.False(next.IsCompleted);
        await Reply(module, nextCall, MethodResultStatus.Ok, Json("null"));
        await next.WaitAsync(TestDeadline, TestCancellation);
    }

    [Fact]
    public async Task CancellationAndGuardBeforeActivationNeverSendLateWork()
    {
        Services.Configure<AwcBlazorOptions>(options => options.AssetFailureCeiling = TimeSpan.FromMilliseconds(1));
        var field = Start();
        var module = new MethodModule();

        using var caller = CancellationTokenSource.CreateLinkedTokenSource(TestCancellation);
        var cancelled = field.Instance.ReportValidityAsync(caller.Token);
        await caller.CancelAsync();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => cancelled.WaitAsync(TestDeadline, TestCancellation));

        var timedOut = field.Instance.SelectAsync(TestCancellation);
        var error = await Assert.ThrowsAsync<TimeoutException>(() => timedOut.WaitAsync(TestDeadline, TestCancellation));
        Assert.Contains("initial sends", error.Message);
        await Connect(field, module);
        Assert.Empty(module.Messages.OfType<MethodCallMessage>());
    }

    [Fact]
    public async Task DisposalAndTransportFailureSettleWaitersEvenIfInteropWillNotReturn()
    {
        var field = Start();
        var never = Gate();
        var module = new MethodModule
        {
            OnReceive = message => message is MethodCallMessage ? never.Task : null,
        };
        await Connect(field, module);
        var pending = field.Instance.FocusAsync(TestCancellation);
        var pendingCall = await FindCall(field, module, "setFocus");
        var endpoint = module.Endpoint;
        await field.InvokeAsync(async () => await field.Instance.DisposeAsync());
        await Assert.ThrowsAsync<ObjectDisposedException>(() => pending.WaitAsync(TestDeadline, TestCancellation));
        Assert.Null(await endpoint.ReceiveAsync(ProtocolCodec.Serialize(
            new MethodResultMessage(pendingCall.CorrelationId, MethodResultStatus.Ok, Json("null")))));
        never.SetException(new JSDisconnectedException("late transport failure"));

        var other = Render<MdTextField>();
        var error = new JSDisconnectedException("transport closed");
        var broken = new MethodModule
        {
            OnReceive = message => message is MethodCallMessage ? Task.FromException(error) : null,
        };
        await Connect(other, broken);
        Assert.Same(error, await Assert.ThrowsAsync<JSDisconnectedException>(
            () => other.Instance.SelectAsync(TestCancellation).WaitAsync(TestDeadline, TestCancellation)));
    }

    private IRenderedComponent<MdTextField> Start()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        return Render<MdTextField>();
    }

    private static Task Connect(IRenderedComponent<MdTextField> field, MethodModule module) =>
        field.InvokeAsync(() => field.Instance.ConnectBindingAsync(
            () => ValueTask.FromResult<IJSObjectReference>(module), "Production", ScriptVerbosity.Warning));

    private static async Task<MethodCallMessage> FindCall(IRenderedComponent<MdTextField> field,
        MethodModule module, string name)
    {
        await module.WaitForMethod(name).WaitAsync(TestDeadline, TestCancellation);
        MethodCallMessage? call = null;
        await field.InvokeAsync(() => call = Assert.Single(module.Messages.OfType<MethodCallMessage>(),
            message => message.Name == name));
        return call!;
    }

    private static Task Hold(TaskCompletionSource observed, TaskCompletionSource release)
    {
        observed.SetResult();
        return release.Task;
    }

    private static async Task Reply(MethodModule module, MethodCallMessage call,
        MethodResultStatus status, JsonElement result = default) =>
        Assert.Null(await module.Endpoint.ReceiveAsync(ProtocolCodec.Serialize(new MethodResultMessage(call.CorrelationId, status, result))));

    private static JsonElement Json(string text)
    {
        using var document = JsonDocument.Parse(text);
        return document.RootElement.Clone();
    }

    private static TaskCompletionSource Gate() => new(TaskCreationOptions.RunContinuationsAsynchronously);
    private static TaskCompletionSource<T> Gate<T>() => new(TaskCreationOptions.RunContinuationsAsynchronously);

    private sealed class MethodModule : IJSObjectReference
    {
        private readonly ConcurrentDictionary<string, TaskCompletionSource> _methods = new(StringComparer.Ordinal);
        internal RecordingModule Recorder { get; } = new();
        internal Func<ToScriptMessage, Task?> OnReceive { get; set; } = _ => null;
        internal List<ToScriptMessage> Messages { get; } = [];
        internal JsControlChannel Endpoint =>
            Assert.IsType<DotNetObjectReference<JsControlChannel>>(Recorder.Calls[0].Args[2]).Value;

        internal Task WaitForMethod(string name) => _methods.GetOrAdd(name, _ => Gate()).Task;

        public ValueTask<T> InvokeAsync<T>(string identifier, object?[]? args) =>
            InvokeAsync<T>(identifier, CancellationToken.None, args);

        public async ValueTask<T> InvokeAsync<T>(string identifier, CancellationToken cancellationToken, object?[]? args)
        {
            if (identifier == "receive")
            {
                var json = Assert.IsType<JsonElement>(args![2]).GetRawText();
                Assert.True(ProtocolCodec.TryParseToScript(json, out var message));
                Messages.Add(message);
                if (message is MethodCallMessage call)
                    _methods.GetOrAdd(call.Name, _ => Gate()).TrySetResult();
                if (OnReceive(message) is { } pending)
                {
                    await pending;
                }
                return default!;
            }

            return await Recorder.InvokeAsync<T>(identifier, cancellationToken, args);
        }

        public ValueTask DisposeAsync() => Recorder.DisposeAsync();
    }
}
