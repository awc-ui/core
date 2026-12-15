using System.Linq.Expressions;
using System.Text.Json;
using Awc.Blazor.Binding;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Identity;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.AspNetCore.Components.Infrastructure;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class MdTextFieldBindingTests : BunitContext
{
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(5);

    [Fact]
    public async Task StaticFieldCannotOpenAChannel()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));
        var field = Render<MdTextField>();
        var imported = false;
        await Assert.ThrowsAsync<InvalidOperationException>(() => field.InvokeAsync(() =>
            field.Instance.ConnectBindingAsync(() =>
            {
                imported = true;
                return ValueTask.FromResult<IJSObjectReference>(new RecordingModule());
            }, "Production", ScriptVerbosity.Warning)));

        Assert.False(imported);
        Assert.Empty(JSInterop.Invocations);
        Assert.Null(field.Find("awc-shell").GetAttribute("data-awc-attach"));
    }

    [Theory]
    [InlineData("server")]
    [InlineData("webAssembly")]
    [InlineData("auto")]
    [InlineData(null)]
    public void OnlyAnEligiblePrerenderedShellAdvertisesTheRestoreWindow(string? runtime)
    {
        Services.AddAwcTestDiagnostics(development: false);
        Services.AddSingleton(new ComponentStatePersistenceManager(NullLogger<ComponentStatePersistenceManager>.Instance).State);
        Services.Configure<AwcBlazorOptions>(options => options.IdentityRestoreCeiling = TimeSpan.FromMilliseconds(1250));
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));
        var field = Render<MdTextField>(parameters =>
        {
            var mode = runtime switch
            {
                "server" => (IComponentRenderMode)RenderMode.InteractiveServer,
                "webAssembly" => RenderMode.InteractiveWebAssembly,
                "auto" => RenderMode.InteractiveAuto,
                _ => null,
            };
            if (mode is not null)
            {
                parameters.SetAssignedRenderMode(mode);
            }
        });

        var shell = field.Find("awc-shell");
        Assert.Equal(runtime is null ? null : $"{runtime}:1250", shell.GetAttribute("data-awc-restore"));
        Assert.Null(shell.GetAttribute("data-awc-attach"));
    }

    [Fact]
    public void InteractiveRendererAutomaticallySharesTheScopedModule()
    {
        var module = new RecordingModule();
        var runtime = new RecordingLibraryRuntime(module);
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => runtime);
        StartInteractive();

        var first = Render<MdTextField>(p => p.Add(x => x.Value, "first"));
        first.WaitForAssertion(() => Assert.Equal("first", Assert.IsType<ValueMessage>(Sent(module)[1]).Value.GetString()));
        var second = Render<MdTextField>(p => p.Add(x => x.Value, "second"));
        second.WaitForAssertion(() => Assert.Equal("second", Assert.IsType<ValueMessage>(Sent(module)[3]).Value.GetString()));

        Assert.Single(runtime.Imports);
        var initial = Assert.IsType<SnapshotMessage>(Sent(module)[0]);
        Assert.False(initial.Presentation.TryGetProperty("updateOn", out _));
        var connects = module.Calls.Where(call => call.Identifier == "connect").ToArray();
        Assert.Equal(2, connects.Length);
        Assert.Equal(ReadAttachId(second), connects[1].Args[5]);
        Assert.NotEqual(connects[0].Args[5], connects[1].Args[5]);
    }

    [Theory]
    [InlineData("rejected")]
    [InlineData("disconnected")]
    [InlineData("timed out")]
    public void FailedLibraryImportLeavesTheInteractiveRendererUsable(string failure)
    {
        Exception error = failure switch
        {
            "rejected" => new JSException("Failed to fetch dynamically imported module"),
            "disconnected" => new JSDisconnectedException("The circuit disconnected during import"),
            "timed out" => new TaskCanceledException("The interop call timed out"),
            _ => throw new ArgumentOutOfRangeException(nameof(failure)),
        };
        var runtime = new LibraryImportRuntime(Task.FromException<IJSObjectReference>(error));
        StartWithLibrary(runtime);
        var host = Render<ImportFailureHost>();

        Assert.Single(runtime.Imports);
        Assert.NotNull(host.Find("awc-shell"));
        host.Find("button").Click();

        Assert.Equal("1", host.Find("button").TextContent);
        Assert.Equal("1", host.FindComponent<MdTextField>().Instance.Label);
        Assert.Single(runtime.Imports);
        Assert.False(Renderer.UnhandledException.IsCompleted);
    }

    [Fact]
    public async Task UnexpectedImportExceptionStillReachesTheRenderer()
    {
        var pending = new TaskCompletionSource<IJSObjectReference>(TaskCreationOptions.RunContinuationsAsynchronously);
        var runtime = new LibraryImportRuntime(pending.Task);
        var error = new InvalidOperationException("Invalid Library configuration");
        StartWithLibrary(runtime);
        Render<MdTextField>();

        pending.SetException(error);
        Assert.Same(error, await Renderer.UnhandledException.WaitAsync(Timeout, Xunit.TestContext.Current.CancellationToken));
    }

    [Fact]
    public async Task AConnectRejectionAfterASuccessfulImportStillReachesTheRenderer()
    {
        var connect = new TaskCompletionSource<string?>(TaskCreationOptions.RunContinuationsAsynchronously);
        var module = new RecordingModule { AwaitProductConnect = (_, _) => new(connect.Task) };
        var runtime = new LibraryImportRuntime(Task.FromResult<IJSObjectReference>(module));
        var error = new JSException("Product connect failed");
        StartWithLibrary(runtime);
        Render<MdTextField>();

        connect.SetException(error);
        Assert.Same(error, await Renderer.UnhandledException.WaitAsync(Timeout, Xunit.TestContext.Current.CancellationToken));
    }

    [Fact]
    public async Task RemovingAFieldWhileImportIsPendingPreventsAnyLateConnection()
    {
        var pending = new TaskCompletionSource<IJSObjectReference>(TaskCreationOptions.RunContinuationsAsynchronously);
        var disposed = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var module = new RecordingModule { DisposedSignal = disposed };
        var runtime = new LibraryImportRuntime(pending.Task);
        StartWithLibrary(runtime);
        Render<MdTextField>();
        Assert.Single(runtime.Imports);

        try
        {
            await RemoveComponents().WaitAsync(Timeout, Xunit.TestContext.Current.CancellationToken);
            await Services.GetRequiredService<AwcLibraryModule>().DisposeAsync();
        }
        finally
        {
            pending.TrySetResult(module);
        }

        await disposed.Task.WaitAsync(Timeout, Xunit.TestContext.Current.CancellationToken);
        Assert.Empty(module.Calls);
        Assert.False(Renderer.UnhandledException.IsCompleted);
    }

    [Fact]
    public async Task SendsTypedPresentationThenBaselineAndOnlySendsChangedState()
    {
        StartInteractive();
        var module = new RecordingModule();
        var attributes = new Dictionary<string, object>
        {
            ["CLASS"] = "consumer",
            ["style"] = "margin-top: 4px",
            ["name"] = "display",
            ["data-testid"] = "field",
            ["tabindex"] = 0,
        };
        var field = Render<MdTextField>(p => p
            .Add(x => x.Value, "initial")
            .Add(x => x.Label, "<script>label</script>")
            .Add(x => x.UpdateOn, MdTextFieldUpdateOn.Change)
            .Add(x => x.AdditionalAttributes, attributes));

        Assert.Null(field.Find("awc-shell").QuerySelector("awc-text-field"));
        Assert.Empty(JSInterop.Invocations);
        var attach = ReadAttachId(field);
        await Connect(field, module);

        Assert.Collection(module.Calls,
            call => Assert.Equal("connect", call.Identifier),
            call => Assert.Equal("receive", call.Identifier),
            call => Assert.Equal("receive", call.Identifier));

        Assert.Equal(attach, module.Calls[0].Args[5]);
        var messages = Sent(module);
        var snapshot = Assert.IsType<SnapshotMessage>(messages[0]);
        Assert.Equal((2L, 0L, 0L), (snapshot.StateVersion, snapshot.Generation, snapshot.Revision));
        var presentation = snapshot.Presentation;
        Assert.Equal("consumer", presentation.GetProperty("class").GetString());
        Assert.Equal("margin-top: 4px", presentation.GetProperty("style").GetString());
        Assert.Equal("change", presentation.GetProperty("updateOn").GetString());
        Assert.Equal("0", presentation.GetProperty("attributes").GetProperty("tabindex").GetString());
        var properties = presentation.GetProperty("properties");
        Assert.Equal("<script>label</script>", properties.GetProperty("label").GetString());
        Assert.Equal("display", properties.GetProperty("name").GetString());
        Assert.False(properties.GetProperty("clearable").GetBoolean());
        Assert.Equal(JsonValueKind.Null, properties.GetProperty("maxLength").ValueKind);
        Assert.False(properties.TryGetProperty("value", out _));
        AssertValue(messages[1], 3, 0, 0, "initial");

        field.Render(p => p.Add(x => x.Value, "initial"));
        Assert.Equal(2, Sent(module).Length);

        field.Render(p => p.Add(x => x.Value, "app"));
        AssertValue(Sent(module)[2], 4, 0, 1, "app");

        field.Render(p => p.Add(x => x.Label, "new label"));
        Assert.Equal(attach, ReadAttachId(field));
        var update = Assert.IsType<SnapshotMessage>(Sent(module)[3]);
        Assert.Equal((5L, 0L, 1L), (update.StateVersion, update.Generation, update.Revision));
        Assert.Equal("new label", update.Presentation.GetProperty("properties").GetProperty("label").GetString());
    }

    [Fact]
    public async Task GeneratedSlotsSendOnlyCatalogTextAndOmissionClearsTheSnapshot()
    {
        StartInteractive();
        var module = new RecordingModule();
        var field = Render<MdTextField>(p => p
            .Add(x => x.LeadingIcon, "<img src=x onerror=alert(1)>")
            .Add(x => x.ClearIcon, ""));
        await Connect(field, module);

        var snapshot = Assert.IsType<SnapshotMessage>(Sent(module)[0]);
        var slots = snapshot.Presentation.GetProperty("slots");
        Assert.Equal("<img src=x onerror=alert(1)>", slots.GetProperty("leading-icon").GetString());
        Assert.Equal("", slots.GetProperty("clear-icon").GetString());
        Assert.Equal(2, slots.EnumerateObject().Count());
        Assert.Null(field.Find("awc-shell").QuerySelector("[slot]"));

        field.Render(p => p.Add(x => x.LeadingIcon, (string?)null).Add(x => x.ClearIcon, (string?)null));
        var cleared = Assert.IsType<SnapshotMessage>(Sent(module)[2]);
        Assert.False(cleared.Presentation.TryGetProperty("slots", out _));
    }

    [Theory]
    [InlineData(MdTextFieldUpdateOn.Input)]
    [InlineData(MdTextFieldUpdateOn.Change)]
    public async Task InputNotificationUsesTypedDraftWithoutDeliveringAnAdditionalEdit(MdTextFieldUpdateOn timing)
    {
        StartInteractive();
        var module = new RecordingModule();
        var model = new TextModel { Text = "initial" };
        var seen = new List<(string Draft, string? Model)>();
        var commits = 0;
        var field = Render<MdTextField>(p => p
            .Add(x => x.Value, model.Text)
            .Add(x => x.ValueExpression, () => model.Text!)
            .Add(x => x.UpdateOn, timing)
            .Add(x => x.ValueChanged, (string value) => { model.Text = value; commits++; })
            .Add(x => x.OnMdInput, (MdTextFieldInputEventArgs args) => seen.Add((args.Value, model.Text))));
        await Connect(field, module);

        var snapshot = Assert.IsType<SnapshotMessage>(Sent(module)[0]);
        Assert.True(snapshot.Presentation.GetProperty("notifyInput").GetBoolean());
        var endpoint = Endpoint(module);
        if (timing == MdTextFieldUpdateOn.Input)
        {
            var edit = new EditMessage(ControlId(module), 0, 0, 1, JsonSerializer.SerializeToElement("draft"));
            Assert.Equal(OutcomeKind.Accepted, Assert.IsType<OutcomeMessage>(await Deliver(endpoint, edit)).Kind);
        }

        var notification = new NotificationMessage("mdInput", JsonSerializer.SerializeToElement(new { detail = "draft" }));
        Assert.Null(await Deliver(endpoint, notification));
        Assert.Equal(("draft", timing == MdTextFieldUpdateOn.Input ? "draft" : "initial"), Assert.Single(seen));
        Assert.Equal(timing == MdTextFieldUpdateOn.Input ? 1 : 0, commits);

        field.Render(p => p.Add(x => x.Value, model.Text)
            .Add(x => x.OnMdInput, default(EventCallback<MdTextFieldInputEventArgs>)));
        var unsubscribed = Assert.IsType<SnapshotMessage>(Sent(module)[^1]);
        Assert.False(unsubscribed.Presentation.TryGetProperty("notifyInput", out _));
    }

    [Fact]
    public async Task CoalescesRapidUpdatesWhileConnectIsPendingAndPreservesLatestState()
    {
        StartInteractive();
        var module = new DeferredConnectModule();
        var model = new TextModel { Text = "first", Other = "second" };
        var field = Render<MdTextField>(p => p.Add(x => x.Value, model.Text).Add(x => x.ValueExpression, () => model.Text!));
        var connection = Connect(field, module);
        await module.ConnectStarted.Task.WaitAsync(Timeout, Xunit.TestContext.Current.CancellationToken);

        for (var update = 1; update <= 100; update++)
        {
            field.Render(p => p.Add(x => x.Value, $"draft {update}").Add(x => x.Label, $"label {update}"));
        }

        field.Render(p => p.Add(x => x.Value, model.Other).Add(x => x.ValueExpression, () => model.Other!));
        field.Render(p => p.Add(x => x.Value, "final").Add(x => x.ValueExpression, () => model.Text!));
        field.Render(p => p.Add(x => x.Value, "last write"));
        Assert.Single(module.Recorder.Calls);

        module.AllowConnect.SetResult();
        await connection.WaitAsync(Timeout, Xunit.TestContext.Current.CancellationToken);

        var messages = Sent(module.Recorder);
        Assert.Equal(4, messages.Length);
        var initial = Assert.IsType<SnapshotMessage>(messages[0]);
        Assert.Equal((0L, 0L), (initial.Generation, initial.Revision));
        AssertValue(messages[1], 3, 0, 0, "first");
        var latest = Assert.IsType<SnapshotMessage>(messages[2]);
        Assert.Equal((4L, 0L, 0L), (latest.StateVersion, latest.Generation, latest.Revision));
        Assert.Equal("label 100", latest.Presentation.GetProperty("properties").GetProperty("label").GetString());
        AssertValue(messages[3], 5, 2, 1, "last write");
    }

    [Theory]
    [InlineData(false, "")]
    [InlineData(true, null)]
    public async Task AdmitsAndNotifiesBeforeCallbackRemainderAndReportsChangeAgainstBoundModel(
        bool emptyCommitsNull, string? expected)
    {
        StartInteractive();
        var module = new RecordingModule();
        var model = new TextModel();
        var editContext = new EditContext(model);
        var changed = new List<FieldIdentifier>();
        editContext.OnFieldChanged += (_, args) => changed.Add(args.FieldIdentifier);
        var remainder = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var observed = new List<(string EventValue, string? ModelValue)>();
        var deliveries = 0;
        var form = Render<EditForm>(p => p.Add(x => x.EditContext, editContext)
            .Add(x => x.ChildContent, _ => builder =>
            {
                builder.OpenComponent<MdTextField>(0);
                builder.AddComponentParameter(1, nameof(MdTextField.Value), model.Text);
                builder.AddComponentParameter(2, nameof(MdTextField.ValueExpression), (Expression<Func<string>>)(() => model.Text!));
                builder.AddComponentParameter(3, nameof(MdTextField.EmptyCommitsNull), emptyCommitsNull);
                builder.AddComponentParameter(4, nameof(MdTextField.ValueChanged), EventCallback.Factory.Create<string>(this, (string value) =>
                {
                    deliveries++;
                    model.Text = value;
                    return remainder.Task;
                }));
                builder.AddComponentParameter(5, nameof(MdTextField.OnMdChange),
                    EventCallback.Factory.Create<MdTextFieldChangeEventArgs>(this, args => observed.Add((args.Value, model.Text))));
                builder.CloseComponent();
            }));
        var field = form.FindComponent<MdTextField>();

        try
        {
            await Connect(field, module);
            AssertValue(Sent(module)[1], 3, 0, 0, "");
            var endpoint = Endpoint(module);
            var edit = new EditMessage(ControlId(module), 0, 0, 1, JsonSerializer.SerializeToElement(""));
            var outcome = Assert.IsType<OutcomeMessage>(await Deliver(endpoint, edit));
            Assert.Equal(OutcomeKind.Accepted, outcome.Kind);
            Assert.False(remainder.Task.IsCompleted);
            Assert.Equal(expected, model.Text);
            Assert.Equal(new FieldIdentifier(model, nameof(TextModel.Text)), Assert.Single(changed));

            Assert.Null(await Deliver(endpoint, new CommandMessage("mdChange", JsonSerializer.SerializeToElement(new { detail = "" }))));
            Assert.Equal(("", expected), Assert.Single(observed));
            form.Render();
            var ack = Assert.Single(Sent(module).OfType<ValueMessage>(), message => message.Directive == ValueDirective.AckOnly);
            Assert.Equal((0L, 0L, 1L), (ack.Generation, ack.Revision, ack.Sequence));
            Assert.Equal("", ack.Value.GetString());
            Assert.Equal(OutcomeKind.Superseded, Assert.IsType<OutcomeMessage>(await Deliver(endpoint, edit)).Kind);
            Assert.Equal(1, deliveries);
        }
        finally
        {
            remainder.TrySetResult();
        }
    }

    [Fact]
    public async Task CallbackRemainderFaultIsDispatchedThroughRenderer()
    {
        StartInteractive();
        var module = new RecordingModule();
        var error = new InvalidOperationException("Callback failed");
        var remainder = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var field = Render<MdTextField>(p => p.Add(x => x.ValueChanged, (string _) => remainder.Task));
        await Connect(field, module);

        var edit = new EditMessage(ControlId(module), 0, 0, 1, JsonSerializer.SerializeToElement("draft"));
        Assert.Equal(OutcomeKind.Accepted, Assert.IsType<OutcomeMessage>(await Deliver(Endpoint(module), edit)).Kind);

        remainder.SetException(error);
        Assert.Same(error, await Renderer.UnhandledException.WaitAsync(Timeout, Xunit.TestContext.Current.CancellationToken));
    }

    [Theory]
    [InlineData("connected")]
    [InlineData("duplicate")]
    public async Task RemovalDuringConnectDiscardsQueuedSendsAndReleasesReferenceOnce(string result)
    {
        StartInteractive();
        var module = new DeferredConnectModule();
        module.Recorder.ProductConnectResult = result;
        var field = Render<MdTextField>();
        var activation = Connect(field, module);
        await module.ConnectStarted.Task.WaitAsync(Timeout, Xunit.TestContext.Current.CancellationToken);
        var reference = Assert.IsType<DotNetObjectReference<JsControlChannel>>(module.Recorder.Calls[0].Args[2]);
        var endpoint = reference.Value;
        field.Render(p => p.Add(x => x.Value, "pending"));
        var removed = RemoveComponents();
        await Renderer.Dispatcher.InvokeAsync(() => { });

        module.AllowConnect.SetResult();
        await Task.WhenAll(activation, removed).WaitAsync(Timeout, Xunit.TestContext.Current.CancellationToken);
        var calls = module.Recorder.Calls;
        Assert.Equal("connect", calls[0].Identifier);
        if (result == "connected")
        {
            Assert.Equal(2, calls.Count);
            Assert.Equal("disconnect", calls[1].Identifier);
            Assert.Equal(calls[0].Args[1], calls[1].Args[1]);
        }
        else
        {
            Assert.Single(calls);
        }

        Assert.Throws<ObjectDisposedException>(() => reference.Value);
        Assert.Null(await Deliver(endpoint, new EditMessage(ControlId(module.Recorder), 0, 0, 1, JsonSerializer.SerializeToElement("late"))));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task DuplicateRetriesOnceUsingFreshControlAndSameRenderedLocator(bool repeatDuplicate)
    {
        StartInteractive();
        var model = new TextModel { Text = "first" };
        var field = Render<MdTextField>(p => p.Add(x => x.Value, model.Text)
            .Add(x => x.ValueExpression, () => model.Text!));
        var attach = ReadAttachId(field);
        var rejected = field.Instance.ControlIdentity;
        var connects = 0;
        var module = new RecordingModule
        {
            AnswerProductConnect = args =>
            {
                Assert.Equal(field.Find("awc-shell").GetAttribute("data-awc-id"), args[0]);
                Assert.Equal(attach, args[5]);
                return ++connects == 1 || repeatDuplicate ? "duplicate" : "connected";
            },
        };

        await Connect(field, module);
        field.WaitForAssertion(() => Assert.Equal(repeatDuplicate ? 2 : 4, module.Calls.Count));

        Assert.Equal(attach, ReadAttachId(field));
        Assert.NotEqual(rejected.Id, field.Instance.ControlIdentity.Id);
        Assert.Equal(rejected.Ordinal, field.Instance.ControlIdentity.Ordinal);
        Assert.Equal(rejected.Key, field.Instance.ControlIdentity.Key);
        var first = module.Calls[0];
        var second = module.Calls[1];
        Assert.Equal("connect", first.Identifier);
        Assert.Equal("connect", second.Identifier);
        Assert.NotEqual(first.Args[0], second.Args[0]);
        Assert.NotEqual(first.Args[1], second.Args[1]);
        Assert.Throws<ObjectDisposedException>(() => ((DotNetObjectReference<JsControlChannel>)first.Args[2]!).Value);

        if (repeatDuplicate)
        {
            Assert.Equal(2, module.Calls.Count);
        }
        else
        {
            AssertValue(Sent(module)[1], 3, 0, 0, "first");
        }
    }

    [Fact]
    public async Task FreshReplacementLeavesTheRestoreWindowAndNextOrdinalIntact()
    {
        var ledger = new ControlIdentityLedger();
        var key = IdentityKey.Create(typeof(MdTextField), new IdentityAttributes(), null);
        var firstId = Guid.NewGuid();
        var nextId = Guid.NewGuid();
        ledger.Open(new IdentityMap([new(key.Digest, firstId), new(key.Digest, nextId)]));
        var rejected = ledger.Claim(key, interactive: true);
        var window = Assert.IsType<IdentityWindow>(ledger.Window);

        var fresh = ledger.ReplaceRejected(rejected);
        Assert.Equal(firstId, rejected.Id);
        Assert.NotEqual(firstId, fresh.Id);
        Assert.Equal(rejected.Ordinal, fresh.Ordinal);
        Assert.Null(fresh.EntryIndex);
        Assert.Equal(ControlIdentityVerdict.Fresh, await fresh.Verdict);
        Assert.Same(rejected, Assert.Single(window.Claims));
        Assert.Equal(0, Assert.Single(window.Taken));

        var next = ledger.Claim(key, interactive: true);
        Assert.Equal(1, next.Ordinal);
        Assert.Equal(nextId, next.Id);
    }

    internal static string WithoutAttach(IRenderedComponent<MdTextField> field)
    {
        var locator = ReadAttachId(field);
        return field.Markup.Replace($" data-awc-attach=\"{locator}\"", "", StringComparison.Ordinal);
    }

    private static string ReadAttachId(IRenderedComponent<MdTextField> field)
    {
        var shell = field.Find("awc-shell");
        Assert.Null(shell.GetAttribute("data-awc-restore"));
        var attach = Assert.IsType<string>(shell.GetAttribute("data-awc-attach"));
        Assert.Matches("^[0-9a-f]{32}$", attach);
        Assert.NotEqual(shell.GetAttribute("data-awc-id"), attach);
        return attach;
    }

    private async Task RemoveComponents() => await DisposeComponentsAsync();

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task BrowserLifecycleReconcilesToTheCurrentModelWithoutAdmittingAnEdit(bool history)
    {
        StartInteractive();
        var module = new RecordingModule();
        var changes = new List<string>();
        var field = Render<MdTextField>(p => p.Add(x => x.Value, "initial")
            .Add(x => x.ValueChanged, (string value) => changes.Add(value)));
        await Connect(field, module);
        var endpoint = Endpoint(module);
        field.Render(p => p.Add(x => x.Value, "current"));

        var source = history ? NonEditSource.StateRestore : NonEditSource.FormReset;
        var reply = await Deliver(endpoint, new NonEditMessage(source, JsonSerializer.SerializeToElement("old browser draft")));
        AssertValue(Assert.IsType<ValueMessage>(reply), 5, 0, 1, "current");
        Assert.Equal(ValueDirective.Apply, Assert.IsType<ValueMessage>(reply).Directive);
        Assert.Empty(changes);

        var next = await Deliver(endpoint, new EditMessage(ControlId(module), 0, 1, 1,
            JsonSerializer.SerializeToElement("new user edit")));
        Assert.Equal(OutcomeKind.Accepted, Assert.IsType<OutcomeMessage>(next).Kind);
        Assert.Equal(["new user edit"], changes);
    }

    [Fact]
    public async Task BrowserRestoreUsesTheContractValueWithoutStartingAcceptance()
    {
        StartInteractive();
        var module = new RecordingModule();
        var accepts = 0;
        var contract = new Awc.Blazor.Binding.MdValueContract<string?>("baseline", (draft, _) =>
        {
            accepts++;
            return Task.FromResult(Awc.Blazor.Binding.MdEditResult<string?>.Accept(draft));
        });
        var field = Render<MdTextField>(p => p.Add(x => x.ValueContract, contract));
        await Connect(field, module);

        var reply = Assert.IsType<ValueMessage>(await Deliver(Endpoint(module),
            new NonEditMessage(NonEditSource.StateRestore, JsonSerializer.SerializeToElement("older history"))));
        AssertValue(reply, 4, 0, 0, "baseline");
        Assert.Equal(0, accepts);
        Assert.Equal("baseline", contract.Value);
    }

    [Fact]
    public async Task ContractObserverFailureReportsOnceAndLeavesTheFieldUsable()
    {
        var log = Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        var module = new RecordingModule();
        var contract = new MdValueContract<string?>("initial", (_, _) => Task.FromResult(MdEditResult<string?>.Accept()));
        var observed = new List<long>();
        contract.Outcome += outcome =>
        {
            if (outcome.Sequence == 1)
            {
                throw new InvalidOperationException("A private value must not enter diagnostics.");
            }
        };
        contract.Outcome += outcome => observed.Add(outcome.Sequence);
        var field = Render<MdTextField>(p => p.Add(x => x.ValueContract, contract));
        await Connect(field, module);
        var endpoint = Endpoint(module);
        var first = new EditMessage(ControlId(module), 0, 0, 1, JsonSerializer.SerializeToElement("first"));

        Assert.Null(await Deliver(endpoint, first));
        field.WaitForAssertion(() => Assert.Single(Sent(module).OfType<OutcomeMessage>(),
            message => message is { Sequence: 1, Kind: OutcomeKind.Accepted }));
        Assert.Null(await Deliver(endpoint, first));
        Assert.Null(await Deliver(endpoint, new EditMessage(ControlId(module), 0, 0, 2, JsonSerializer.SerializeToElement("next"))));
        field.WaitForAssertion(() => Assert.Single(Sent(module).OfType<OutcomeMessage>(),
            message => message is { Sequence: 2, Kind: OutcomeKind.Accepted }));

        Assert.Equal([1L, 2L], observed);
        Assert.Equal("next", contract.Value);
        var diagnostic = Assert.Single(log.Entries, entry => entry.EventId.Name == "AWC1014");
        Assert.Contains(nameof(MdTextField), diagnostic.Message);
        Assert.DoesNotContain("private value", diagnostic.Message);
        Assert.False(Renderer.UnhandledException.IsCompleted);
    }

    private void StartWithLibrary(IJSRuntime runtime)
    {
        Services.AddAwcBlazor();
        Services.AddScoped(_ => runtime);
        StartInteractive();
    }

    private void StartInteractive()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
    }

    private static Task Connect(IRenderedComponent<MdTextField> field, IJSObjectReference module) =>
        field.InvokeAsync(() => field.Instance.ConnectBindingAsync(() => ValueTask.FromResult(module), "Production", ScriptVerbosity.Warning));

    private static string ControlId(RecordingModule module) => Assert.IsType<string>(module.Calls[0].Args[0]);

    private static JsControlChannel Endpoint(RecordingModule module) =>
        Assert.IsType<DotNetObjectReference<JsControlChannel>>(module.Calls[0].Args[2]).Value;

    private static ToScriptMessage[] Sent(RecordingModule module) => module.Calls
        .Where(call => call.Identifier == "receive")
        .Select(call => Parse(Assert.IsType<JsonElement>(call.Args[2]).GetRawText()))
        .ToArray();

    private static async Task<ToScriptMessage?> Deliver(JsControlChannel endpoint, ToDotNetMessage message)
    {
        var reply = await endpoint.ReceiveAsync(ProtocolCodec.Serialize(message));
        return reply is null ? null : Parse(reply);
    }

    private static ToScriptMessage Parse(string json)
    {
        Assert.True(ProtocolCodec.TryParseToScript(json, out var parsed));
        return parsed;
    }

    private static void AssertValue(ToScriptMessage message, long version, long generation, long revision, string text)
    {
        var value = Assert.IsType<ValueMessage>(message);
        Assert.Equal((version, generation, revision), (value.StateVersion, value.Generation, value.Revision));
        Assert.Equal(ValueDirective.Apply, value.Directive);
        Assert.Equal(text, value.Value.GetString());
    }

    private sealed class TextModel
    {
        public string? Text { get; set; }
        public string? Other { get; set; }
    }

    private sealed class ImportFailureHost : ComponentBase
    {
        private int _count;

        protected override void BuildRenderTree(RenderTreeBuilder builder)
        {
            builder.OpenComponent<MdTextField>(0);
            builder.AddComponentParameter(1, nameof(MdTextField.Label), _count.ToString());
            builder.CloseComponent();
            builder.OpenElement(2, "button");
            builder.AddAttribute(3, "onclick", EventCallback.Factory.Create(this, () => { _count++; }));
            builder.AddContent(4, _count);
            builder.CloseElement();
        }
    }

    private sealed class LibraryImportRuntime(Task<IJSObjectReference> result) : IJSRuntime
    {
        public List<string> Imports { get; } = [];

        public async ValueTask<TValue> InvokeAsync<TValue>(string identifier, object?[]? args)
        {
            Assert.Equal("import", identifier);
            Imports.Add(Assert.IsType<string>(Assert.Single(args!)));
            return Assert.IsAssignableFrom<TValue>(await result);
        }

        public ValueTask<TValue> InvokeAsync<TValue>(string identifier, CancellationToken cancellationToken, object?[]? args) =>
            InvokeAsync<TValue>(identifier, args);
    }

    private sealed class DeferredConnectModule : IJSObjectReference
    {
        public RecordingModule Recorder { get; } = new();
        public TaskCompletionSource ConnectStarted { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public TaskCompletionSource AllowConnect { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public async ValueTask<TValue> InvokeAsync<TValue>(string identifier, object?[]? args)
        {
            var value = await Recorder.InvokeAsync<TValue>(identifier, args);
            if (identifier == "connect")
            {
                ConnectStarted.SetResult();
                await AllowConnect.Task.WaitAsync(Timeout, Xunit.TestContext.Current.CancellationToken);
            }

            return value;
        }

        public ValueTask<TValue> InvokeAsync<TValue>(string identifier, CancellationToken cancellationToken, object?[]? args) =>
            InvokeAsync<TValue>(identifier, args);

        public ValueTask<IJSObjectReference> InvokeConstructorAsync(string identifier, object?[]? args) => throw new NotSupportedException();

        public ValueTask<IJSObjectReference> InvokeConstructorAsync(string identifier, CancellationToken cancellationToken, object?[]? args) =>
            throw new NotSupportedException();

        public ValueTask<TValue> GetValueAsync<TValue>(string identifier) => throw new NotSupportedException();

        public ValueTask<TValue> GetValueAsync<TValue>(string identifier, CancellationToken cancellationToken) => throw new NotSupportedException();

        public ValueTask SetValueAsync<TValue>(string identifier, TValue value) => throw new NotSupportedException();

        public ValueTask SetValueAsync<TValue>(string identifier, TValue value, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public ValueTask DisposeAsync() => throw new InvalidOperationException("The module is shared.");
    }
}
