using System.Text.Json;
using Awc.Blazor.Internal.Binding;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Binding;
using Awc.Blazor.Tests.Protocol;
using Xunit;

namespace Awc.Blazor.Tests.Interop;

// Story 1.15 (AD-1, AD-6, AD-17): routing one control's script messages. One test per .NET row of
// the spec's matrix that the handler owns, plus the runtime key and the new types' boundaries.
public sealed class ControlMessageHandlerTests
{
    private const string ControlId = "0123456789abcdef0123456789abcdef";
    private static readonly BindingKey Key = BindingKey.ForControl(ControlId, "Value");

    private sealed class Harness
    {
        internal Harness(Func<string?, Task>? deliver = null, bool bound = true)
        {
            Deliver = deliver ?? (value =>
            {
                Model = value;
                return Task.CompletedTask;
            });
            Value = new BoundValueDelivery<string?>(Channel, StringWireValueConverter.Instance, Key, null, value => Deliver(value));
            Handler = new ControlMessageHandler(
                Diagnostics,
                exception =>
                {
                    Faults.Add(exception);
                    return Task.CompletedTask;
                },
                bound ? Value : null,
                command =>
                {
                    Commands.Add((command, Model));
                    return OnCommand(command);
                },
                notification =>
                {
                    Notifications.Add(notification);
                    return Task.CompletedTask;
                });
        }

        internal RecordingChannel Channel { get; } = new();

        internal RecordingDiagnostics Diagnostics { get; } = new();

        internal List<Exception> Faults { get; } = [];

        internal List<(CommandMessage Command, string? Model)> Commands { get; } = [];

        internal List<NotificationMessage> Notifications { get; } = [];

        internal Func<CommandMessage, Task> OnCommand { get; set; } = _ => Task.CompletedTask;

        internal Func<string?, Task> Deliver { get; set; }

        internal string? Model { get; set; }

        internal BoundValueDelivery<string?> Value { get; }

        internal ControlMessageHandler Handler { get; }

        internal ToScriptMessage? HandleNow(ToDotNetMessage message)
        {
            var pending = Handler.HandleAsync(message);
            Assert.True(pending.IsCompletedSuccessfully, "HandleAsync completes synchronously");
            return pending.Result;
        }
    }

    private static EditMessage Edit(long sequence, string valueJson) => BoundValueDeliveryTests.Edit(sequence, valueJson);

    private static string Text(string value) => JsonSerializer.Serialize(value);

    private static CommandMessage Command(string name) => new(name, BoundValueDeliveryTests.Wire("""{"detail":null}"""));

    // Remainders are observed on the caller's context; yield until it has run them. No timers.
    private static async Task UntilAsync(Func<bool> condition)
    {
        for (var attempt = 0; attempt < 1000 && !condition(); attempt++)
        {
            await Task.Yield();
        }

        Assert.True(condition());
    }

    private static void AssertDropped(RecordingDiagnostics diagnostics, string member)
    {
        var (descriptor, args) = Assert.Single(diagnostics.Reports);
        Assert.Same(AwcDiagnosticDescriptors.ScriptMessageDropped, descriptor);
        Assert.Equal([member], args);
    }

    [Fact]
    public void CoalescingTheCoreAdmitsTheFirstAndTheLastEditAndTheModelHoldsTheLastValue()
    {
        var harness = new Harness();
        var first = Assert.IsType<OutcomeMessage>(harness.HandleNow(Edit(1, Text("v1"))));
        var last = Assert.IsType<OutcomeMessage>(harness.HandleNow(Edit(50, Text("v50"))));
        Assert.Equal((1L, OutcomeKind.Accepted), (first.Sequence, first.Kind));
        Assert.Equal((50L, OutcomeKind.Accepted), (last.Sequence, last.Kind));
        Assert.Equal("v50", harness.Model);
        Assert.Empty(harness.Diagnostics.Reports);
    }

    [Fact]
    public void SlotReleaseAnEditRepliesAtOnceWhenValueChangedNeverCompletes()
    {
        var never = new TaskCompletionSource();
        var harness = new Harness();
        harness.Deliver = value =>
        {
            harness.Model = value;
            return never.Task;
        };

        var reply = Assert.IsType<OutcomeMessage>(harness.HandleNow(Edit(1, Text("a"))));
        Assert.Equal((1L, OutcomeKind.Accepted), (reply.Sequence, reply.Kind));
        Assert.Equal("a", harness.Model);
        Assert.Empty(harness.Faults);
    }

    [Fact]
    public void ValueChangedFirstACommandReadsTheModelTheEditBeforeItAssignedAndNoRemainderIsAwaited()
    {
        var never = new TaskCompletionSource();
        var harness = new Harness();
        harness.Deliver = value =>
        {
            harness.Model = value;
            return never.Task;
        };
        harness.OnCommand = _ => never.Task;

        Assert.IsType<OutcomeMessage>(harness.HandleNow(Edit(1, Text("ab"))));
        Assert.Null(harness.HandleNow(Command("mdChange")));
        var (command, model) = Assert.Single(harness.Commands);
        Assert.Equal(("mdChange", "ab"), (command.Name, model));
    }

    [Fact]
    public void OrderFiftyCommandsAreFiftyCallbacksInOrderAndNotificationsHaveTheirOwn()
    {
        var harness = new Harness();
        for (var index = 0; index < 50; index++)
        {
            Assert.Null(harness.HandleNow(Command("k" + index)));
        }

        Assert.Equal(Enumerable.Range(0, 50).Select(index => "k" + index), harness.Commands.Select(item => item.Command.Name));
        Assert.Null(harness.HandleNow(new NotificationMessage("mdValidityChange", BoundValueDeliveryTests.Wire("""{"detail":{"valid":true}}"""), "option-1")));
        var notification = Assert.Single(harness.Notifications);
        Assert.Equal(("mdValidityChange", "option-1"), (notification.Name, notification.ChildKey));
        Assert.Equal(50, harness.Commands.Count);
    }

    [Fact]
    public void MappingAnUnreadableOrUnboundEditRepliesNullAndEachDroppedMemberIsReportedOnce()
    {
        var unreadable = new Harness();
        Assert.Null(unreadable.HandleNow(Edit(1, "42")));
        AssertDropped(unreadable.Diagnostics, "edit.value");
        Assert.Null(unreadable.Model);
        Assert.IsType<OutcomeMessage>(unreadable.HandleNow(Edit(1, Text("a"))));

        var unbound = new Harness(bound: false);
        Assert.Null(unbound.HandleNow(Edit(1, Text("a"))));
        Assert.Null(unbound.HandleNow(Edit(2, Text("ab"))));
        AssertDropped(unbound.Diagnostics, "edit");
    }

    [Fact]
    public void ReplayAValidScriptDiagnosticIsReportedAndTheFirstDropAtEachMemberIsReported()
    {
        var harness = new Harness();
        Assert.Null(harness.HandleNow(new DiagnosticMessage("AWC2002", ["edit", "awc-text-field", "40000", "31744"])));
        var (descriptor, args) = Assert.Single(harness.Diagnostics.Reports);
        Assert.Same(AwcDiagnosticDescriptors.Find("AWC2002"), descriptor);
        Assert.Equal(["edit", "awc-text-field", 40000, 31744], args);

        Assert.Null(harness.HandleNow(new DiagnosticMessage("AWC2001", ["1.0.0"])));
        Assert.Null(harness.HandleNow(new DiagnosticMessage("AWC2001", ["1.0.0", "2.0.0", "3.0.0"])));
        Assert.Null(harness.HandleNow(new DiagnosticMessage("AWC2999", [])));
        Assert.Null(harness.HandleNow(new DiagnosticMessage("AWC2998", [])));
        Assert.Null(harness.HandleNow(Edit(1, "true")));
        Assert.Null(harness.HandleNow(Edit(1, "false")));
        Assert.All(harness.Diagnostics.Reports.Skip(1), report => Assert.Same(AwcDiagnosticDescriptors.ScriptMessageDropped, report.Descriptor));
        Assert.Equal(["diagnostic.args", "diagnostic.id", "edit.value"], harness.Diagnostics.Reports.Skip(1).Select(report => (string)report.Args[0]));
        var dropped = AwcDiagnosticDescriptors.ScriptMessageDropped;
        Assert.Equal(("Awc.Blazor.Interop", Microsoft.Extensions.Logging.LogLevel.Warning), (dropped.Category, dropped.Level));
        Assert.Equal([new AwcDiagnosticArg("member", "member")], dropped.Args);
    }

    [Fact]
    public async Task FaultsGoToOnFaultAndAThrowingDeliveryRepliesNullWithoutBlockingTheControl()
    {
        var harness = new Harness();
        var thrown = new InvalidOperationException("ValueChanged threw.");
        harness.Deliver = _ => throw thrown;
        Assert.Null(harness.HandleNow(Edit(1, Text("a"))));
        Assert.Same(thrown, Assert.Single(harness.Faults));

        var later = new TaskCompletionSource();
        harness.Deliver = value =>
        {
            harness.Model = value;
            return later.Task;
        };
        Assert.Equal(OutcomeKind.Accepted, Assert.IsType<OutcomeMessage>(harness.HandleNow(Edit(2, Text("ab")))).Kind);
        Assert.Single(harness.Faults);
        var remainderFault = new InvalidOperationException("The :after work failed.");
        later.SetException(remainderFault);
        await UntilAsync(() => harness.Faults.Count == 2);
        Assert.Equal([thrown, remainderFault], harness.Faults);

        var callback = new InvalidOperationException("OnMdChange threw.");
        harness.OnCommand = _ => throw callback;
        Assert.Null(harness.HandleNow(Command("mdChange")));
        Assert.Same(callback, harness.Faults[^1]);

        var faulting = new TaskCompletionSource();
        harness.OnCommand = _ => faulting.Task;
        Assert.Null(harness.HandleNow(Command("mdChange")));
        var commandFault = new InvalidOperationException("OnMdChange failed later.");
        faulting.SetException(commandFault);
        await UntilAsync(() => harness.Faults.Count == 4);
        Assert.Same(commandFault, harness.Faults[^1]);
        Assert.Equal(4, harness.Faults.Count);

        var cancelled = new TaskCompletionSource();
        harness.OnCommand = _ => cancelled.Task;
        Assert.Null(harness.HandleNow(Command("mdChange")));
        cancelled.SetCanceled(TestContext.Current.CancellationToken);
        var cancelledEdit = new TaskCompletionSource();
        harness.Deliver = _ => cancelledEdit.Task;
        Assert.IsType<OutcomeMessage>(harness.HandleNow(Edit(3, Text("abc"))));
        cancelledEdit.SetCanceled(TestContext.Current.CancellationToken);
        for (var attempt = 0; attempt < 100; attempt++)
        {
            await Task.Yield();
        }

        Assert.Equal(4, harness.Faults.Count);
        Assert.Empty(harness.Diagnostics.Reports);
    }

    [Fact]
    public async Task NonEditSubmitRequestedAndMethodResultGetANullReplyHere()
    {
        var harness = new Harness();
        Assert.Null(harness.HandleNow(new NonEditMessage(NonEditSource.FormReset, BoundValueDeliveryTests.Wire("\"\""))));
        Assert.Null(harness.HandleNow(new SubmitRequestedMessage("form-1")));
        Assert.Null(harness.HandleNow(new MethodResultMessage(1, MethodResultStatus.NotReady)));
        Assert.Null(harness.Model);
        Assert.Empty(harness.Commands);
        Assert.Empty(harness.Diagnostics.Reports);
        Assert.Empty(harness.Channel.Sent);

        var quiet = new ControlMessageHandler(new RecordingDiagnostics(), _ => Task.CompletedTask);
        Assert.Null(await quiet.HandleAsync(Command("mdChange")));
        Assert.Null(await quiet.HandleAsync(new NotificationMessage("mdOpen", BoundValueDeliveryTests.Wire("null"))));
        Assert.Throws<ArgumentNullException>(() => new ControlMessageHandler(null!, _ => Task.CompletedTask));
        Assert.Throws<ArgumentNullException>(() => new ControlMessageHandler(new RecordingDiagnostics(), null!));
        Assert.Throws<ArgumentNullException>(() => { _ = quiet.HandleAsync(null!); });
    }

    [Fact]
    public async Task AFaultHandlerThatThrowsFaultsOrReturnsNoTaskIsObservedAndReportedOnce()
    {
        var reports = new RecordingDiagnostics();
        var calls = 0;
        var faulting = new TaskCompletionSource();
        Func<Exception, Task>[] handlers =
        [
            _ => throw new InvalidOperationException("onFault threw."),
            _ => faulting.Task,
            _ => null!,
        ];
        var handler = new ControlMessageHandler(reports, exception => handlers[calls++](exception), onCommand: _ => throw new InvalidOperationException("OnMdChange threw."));

        Assert.Null(await handler.HandleAsync(Command("mdChange")));
        Assert.Null(await handler.HandleAsync(Command("mdChange")));
        faulting.SetException(new InvalidOperationException("onFault failed later."));
        Assert.Null(await handler.HandleAsync(Command("mdChange")));
        await UntilAsync(() => calls == 3);
        for (var attempt = 0; attempt < 100; attempt++)
        {
            await Task.Yield();
        }

        var (descriptor, args) = Assert.Single(reports.Reports);
        Assert.Same(AwcDiagnosticDescriptors.FaultNotDispatched, descriptor);
        Assert.Equal(["command"], args);
        Assert.Equal(("Awc.Blazor.Interop", Microsoft.Extensions.Logging.LogLevel.Error), (descriptor.Category, descriptor.Level));
    }

    [Fact]
    public void TheRuntimeKeysAreInteropJsonsAndTheBrowserGetsWebAssembly()
    {
        var runtimes = ProtocolFixtures.Strings(ProtocolFixtures.Read("interop.json").GetProperty("runtimes"));
        Assert.Equal(runtimes, new[] { JsControlChannel.RuntimeKeyFor(isBrowser: false), JsControlChannel.RuntimeKeyFor(isBrowser: true) });
        Assert.Equal("webAssembly", JsControlChannel.RuntimeKeyFor(isBrowser: true));
        Assert.Equal("server", JsControlChannel.RuntimeKeyFor(isBrowser: false));
    }

    [Fact]
    public async Task ConnectEndsWithTheServerRuntimeKeyInTheTestProcess()
    {
        Assert.False(OperatingSystem.IsBrowser());
        var module = new RecordingModule();
        var diagnostics = new RecordingDiagnostics();
        await new JsControlChannel(module, ControlId, new ControlMessageHandler(diagnostics, _ => Task.CompletedTask), diagnostics)
            .ConnectAsync("Development", ScriptVerbosity.Warning);
        var (identifier, args) = Assert.Single(module.Calls);
        Assert.Equal(("connect", 5), (identifier, args.Length));
        Assert.Equal("server", args[^1]);
        Assert.Equal("server", JsControlChannel.RuntimeKey);
    }

    [Fact]
    public void TheNewTypesAreInternalWithNoStaticMutableStateLocksOrTimers()
    {
        Type[] types =
        [
            typeof(BoundValueDelivery<>), typeof(IBoundValueDelivery), typeof(EditDelivery), typeof(ControlMessageHandler),
            typeof(ScriptDiagnosticReplay), typeof(WireValueConverter<>), typeof(StringWireValueConverter),
        ];
        foreach (var type in types)
        {
            Assert.False(type.IsVisible, type.Name + " is visible outside Awc.Blazor");
            // Only the concurrency and static-field rules apply here; these types may use the Library's own namespaces.
            Assert.DoesNotContain(
                BoundaryReflection.Violations(type, type.Namespace!),
                violation => violation.Contains(" uses ", StringComparison.Ordinal) || violation.EndsWith("is mutable", StringComparison.Ordinal));
        }
    }
}
