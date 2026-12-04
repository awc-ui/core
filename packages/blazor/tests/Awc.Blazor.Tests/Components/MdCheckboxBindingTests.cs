using System.Linq.Expressions;
using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class MdCheckboxBindingTests : BunitContext
{
    [Fact]
    public async Task ProductChannelBindsCheckedAndClearsMixedOnlyOncePerUserToggle()
    {
        var peer = StartServer();
        var checkedChanges = new List<bool>();
        var mixedChanges = new List<bool>();
        var mixedSeenByCheckedHandler = new List<bool>();
        var commands = new List<(bool Checked, bool Indeterminate)>();
        MdCheckbox? component = null;
        var checkedWork = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var mixedWork = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var field = Render<MdCheckbox>(p => p.Add(x => x.Value, false)
            .Add(x => x.Indeterminate, true).Add(x => x.Label, "Allow access")
            .Add(x => x.SubmissionValue, "allow")
            .Add(x => x.ValueChanged, (bool value) =>
            {
                checkedChanges.Add(value);
                mixedSeenByCheckedHandler.Add(component!.Indeterminate);
                return checkedWork.Task;
            })
            .Add(x => x.IndeterminateChanged, (bool value) => { mixedChanges.Add(value); return mixedWork.Task; })
            .Add(x => x.OnMdChange, (MdCheckboxChangeEventArgs args) => commands.Add((args.Checked, args.Indeterminate))));
        field.WaitForAssertion(() => Assert.Equal(2, Sent(peer).Length));
        component = field.Instance;
        var initial = Assert.IsType<SnapshotMessage>(Sent(peer)[0]);
        Assert.Equal("Allow access", initial.Presentation.GetProperty("checkboxLabel").GetString());
        var properties = initial.Presentation.GetProperty("properties");
        Assert.True(properties.GetProperty("indeterminate").GetBoolean());
        Assert.Equal("allow", properties.GetProperty("value").GetString());
        Assert.False(properties.TryGetProperty("checked", out _));
        var baseline = Assert.IsType<ValueMessage>(Sent(peer)[1]);
        Assert.False(baseline.Value.GetBoolean());

        var edit = NewEdit(peer, 1, true);
        Assert.Equal(OutcomeKind.Accepted, (await Receive(peer, edit))?.Kind);
        Assert.False(checkedWork.Task.IsCompleted);
        Assert.False(mixedWork.Task.IsCompleted);
        Assert.Equal((true, false), Assert.Single(commands));
        Assert.Equal([false], mixedSeenByCheckedHandler);
        checkedWork.SetResult();
        mixedWork.SetResult();
        Assert.True(field.Instance.Value);
        Assert.False(field.Instance.Indeterminate);
        Assert.Equal([true], checkedChanges);
        Assert.Equal([false], mixedChanges);
        Assert.Equal(OutcomeKind.Superseded, (await Receive(peer, edit))?.Kind);
        Assert.Equal([true], checkedChanges);
        Assert.Equal([false], mixedChanges);
        Assert.Equal((true, false), Assert.Single(commands));
        Assert.Equal(OutcomeKind.Accepted, (await Receive(peer, edit with { Intent = "retry" }))?.Kind);
        Assert.Equal([true], checkedChanges);
        Assert.Equal([false], mixedChanges);
        Assert.Equal((true, false), Assert.Single(commands));

        field.Render(p => p.Add(x => x.Value, true).Add(x => x.Indeterminate, false).Add(x => x.Label, "Grant access"));
        var latest = Assert.IsType<SnapshotMessage>(Sent(peer)[^1]);
        Assert.Equal("Grant access", latest.Presentation.GetProperty("checkboxLabel").GetString());
        Assert.False(latest.Presentation.GetProperty("properties").GetProperty("indeterminate").GetBoolean());
    }

    [Fact]
    public async Task MixedOnlyWritesDoNotInvokeCheckedAndOlderToggleCannotClearThem()
    {
        var peer = StartServer();
        var checkedChanged = 0;
        var mixedChanges = new List<bool>();
        var field = Render<MdCheckbox>(p => p.Add(x => x.Value, true)
            .Add(x => x.ValueChanged, (bool _) => { checkedChanged++; })
            .Add(x => x.IndeterminateChanged, mixedChanges.Add));
        field.WaitForAssertion(() => Assert.Equal(2, Sent(peer).Length));
        Assert.Equal("on", Assert.IsType<SnapshotMessage>(Sent(peer)[0]).Presentation
            .GetProperty("properties").GetProperty("value").GetString());
        var previous = NewEdit(peer, 1, false);

        field.Render(p => p.Add(x => x.Indeterminate, true));
        var publish = Sent(peer).OfType<ValueMessage>().Last();
        Assert.Equal(ValueDirective.Apply, publish.Directive);
        Assert.Equal(1, publish.Revision);
        Assert.True(publish.Value.GetBoolean());
        Assert.Equal(OutcomeKind.Superseded, (await Receive(peer, previous))?.Kind);
        Assert.True(field.Instance.Indeterminate);
        Assert.Empty(mixedChanges);

        Assert.Equal(OutcomeKind.Accepted, (await Receive(peer, NewEdit(peer, 2, true, revision: 1)))?.Kind);
        Assert.True(field.Instance.Value);
        Assert.False(field.Instance.Indeterminate);
        Assert.Equal(0, checkedChanged);
        Assert.Equal([false], mixedChanges);
    }

    [Fact]
    public async Task IndeterminateRevisionTracksOnlyAuthoritativeMixedWritesAndBindingReplacement()
    {
        var peer = StartServer();
        var original = new Model();
        var replacement = new Model();
        var field = Render<MdCheckbox>(p => p.Add(x => x.Indeterminate, true)
            .Add(x => x.ValueExpression, () => original.Enabled));
        field.WaitForAssertion(() => Assert.Equal(2, Sent(peer).Length));
        Assert.Equal((0L, true), MixedPresentation(peer));

        Assert.Equal(OutcomeKind.Accepted, (await Receive(peer, NewEdit(peer, 1, true)))?.Kind);
        Assert.Equal((0L, false), MixedPresentation(peer));

        field.Render(p => p.Add(x => x.Label, "Unrelated render"));
        Assert.Equal((0L, false), MixedPresentation(peer));
        field.Render(p => p.Add(x => x.Indeterminate, false).Add(x => x.Label, "Model acknowledged the toggle"));
        Assert.Equal((0L, false), MixedPresentation(peer));

        field.Render(p => p.Add(x => x.Indeterminate, true));
        Assert.Equal((1L, true), MixedPresentation(peer));
        field.Render(p => p.Add(x => x.Value, false).Add(x => x.Label, "Checked write"));
        Assert.Equal((1L, true), MixedPresentation(peer));

        field.Render(p => p.Add(x => x.Indeterminate, false));
        Assert.Equal((2L, false), MixedPresentation(peer));
        field.Render(p => p.Add(x => x.ValueExpression, () => replacement.Enabled));
        Assert.Equal((3L, false), MixedPresentation(peer));
    }

    [Fact]
    public async Task RapidTogglesKeepTheirTypedEventsInOrderAndRejectLegacyCommands()
    {
        var peer = StartServer(out var logs);
        var calls = new List<string>();
        var field = Render<MdCheckbox>(p => p.Add(x => x.Indeterminate, true)
            .Add(x => x.ValueChanged, (bool value) => calls.Add($"checked={value}"))
            .Add(x => x.IndeterminateChanged, (bool value) => calls.Add($"mixed={value}"))
            .Add(x => x.OnMdChange, (MdCheckboxChangeEventArgs args) => calls.Add($"change={args.Checked},{args.Indeterminate}")));
        field.WaitForAssertion(() => Assert.Equal(2, Sent(peer).Length));

        await SendLegacyCommand(peer);
        await SendLegacyCommand(peer);
        Assert.Single(logs.Entries, log => log.EventId.Id == 1002 && log.Message.Contains("checkbox.command.mdChange"));
        Assert.True(field.Instance.Indeterminate);
        Assert.False(field.Instance.Value);
        Assert.Empty(calls);

        Assert.Equal(OutcomeKind.Accepted, (await Receive(peer, NewEdit(peer, 1, true)))?.Kind);
        Assert.Equal(OutcomeKind.Accepted, (await Receive(peer, NewEdit(peer, 2, false)))?.Kind);
        Assert.Equal(OutcomeKind.Accepted, (await Receive(peer, NewEdit(peer, 3, true, mixed: true)))?.Kind);
        Assert.Equal(OutcomeKind.Accepted, (await Receive(peer, NewEdit(peer, 4, true, mixed: true)))?.Kind);
        Assert.Equal(["checked=True", "mixed=False", "change=True,False", "checked=False", "change=False,False",
            "checked=True", "mixed=True", "change=True,True", "change=True,True"], calls);
    }

    [Fact]
    public async Task ANewMixedWriteWinsAcrossRetryOfAnAdmittedToggle()
    {
        var peer = StartServer();
        var mixedChanges = new List<bool>();
        var commands = new List<(bool Checked, bool Indeterminate)>();
        var field = Render<MdCheckbox>(p => p.Add(x => x.Indeterminate, false)
            .Add(x => x.IndeterminateChanged, mixedChanges.Add)
            .Add(x => x.OnMdChange, (MdCheckboxChangeEventArgs args) => commands.Add((args.Checked, args.Indeterminate))));
        field.WaitForAssertion(() => Assert.Equal(2, Sent(peer).Length));

        var edit = NewEdit(peer, 1, true);
        Assert.Equal(OutcomeKind.Accepted, (await Receive(peer, edit))?.Kind);
        field.Render(p => p.Add(x => x.Indeterminate, true));
        Assert.Equal(OutcomeKind.Accepted, (await Receive(peer, edit with { Intent = "retry" }))?.Kind);

        Assert.True(field.Instance.Value);
        Assert.True(field.Instance.Indeterminate);
        Assert.Empty(mixedChanges);
        Assert.Equal((true, false), Assert.Single(commands));
    }

    [Fact]
    public async Task EditFormGetsFieldChangesAndOwnsErrorPresentation()
    {
        var peer = StartServer();
        var model = new Model();
        var context = new EditContext(model);
        Expression<Func<bool>> expression = () => model.Enabled;
        var fieldId = FieldIdentifier.Create(expression);
        var changes = new List<FieldIdentifier>();
        context.OnFieldChanged += (_, args) => changes.Add(args.FieldIdentifier);
        var messages = new ValidationMessageStore(context);
        messages.Add(fieldId, "Please enable access.");

        var form = Render<EditForm>(p => p.Add(x => x.EditContext, context).Add(x => x.ChildContent, _ => builder =>
        {
            builder.OpenComponent<MdCheckbox>(0);
            builder.AddComponentParameter(1, nameof(MdCheckbox.Value), model.Enabled);
            builder.AddComponentParameter(2, nameof(MdCheckbox.ValueExpression), expression);
            builder.AddComponentParameter(3, nameof(MdCheckbox.ValueChanged),
                EventCallback.Factory.Create<bool>(this, value => { model.Enabled = value; }));
            builder.AddComponentParameter(4, nameof(MdCheckbox.Required), true);
            builder.AddComponentParameter(5, nameof(MdCheckbox.ErrorText), "Outside a form.");
            builder.CloseComponent();
        }));
        var field = form.FindComponent<MdCheckbox>();
        field.WaitForAssertion(() => Assert.Equal(2, Sent(peer).Length));
        var properties = Assert.IsType<SnapshotMessage>(Sent(peer)[0]).Presentation.GetProperty("properties");
        Assert.True(properties.GetProperty("required").GetBoolean());
        Assert.True(properties.GetProperty("error").GetBoolean());
        Assert.Equal("Please enable access.", properties.GetProperty("errorText").GetString());

        Assert.Equal(OutcomeKind.Accepted, (await Receive(peer, NewEdit(peer, 1, true)))?.Kind);
        Assert.True(model.Enabled);
        Assert.Equal(fieldId, Assert.Single(changes));
        var submit = new SubmitRequestedMessage("1", After: new SubmitWatermark(0, 0, 1));
        Assert.Null(await Endpoint(peer).ReceiveAsync(ProtocolCodec.Serialize(submit)));
        field.WaitForAssertion(() => Assert.Contains(Sent(peer).OfType<SubmitDecisionMessage>(),
            decision => decision.FormKey == "1" && decision.Decision == SubmitDecision.Release));
        await form.InvokeAsync(() =>
        {
            messages.Clear(fieldId);
            context.NotifyValidationStateChanged();
        });

        field.WaitForAssertion(() =>
        {
            var cleared = Sent(peer).OfType<SnapshotMessage>().Last().Presentation.GetProperty("properties");
            Assert.False(cleared.GetProperty("error").GetBoolean());
            Assert.Equal("", cleared.GetProperty("errorText").GetString());
        });
    }

    [Fact]
    public async Task InvalidEditIsDroppedAndRemovalClosesTheProductChannel()
    {
        var peer = StartServer(out var logs);
        var field = Render<MdCheckbox>();
        field.WaitForAssertion(() => Assert.Equal(2, Sent(peer).Length));
        var endpoint = Endpoint(peer);
        foreach (var invalidValue in new[] { "true", "4", "-1", "1.5", "\"1\"" })
        {
            using var json = JsonDocument.Parse(invalidValue);
            Assert.Null(await Receive(peer, NewEdit(peer, 1, false) with { Value = json.RootElement.Clone() }));
        }
        Assert.False(field.Instance.Value);
        Assert.Single(logs.Entries, log => log.EventId.Id == 1004 && log.Message.Contains("edit.value"));
        var late = NewEdit(peer, 1, true);
        await DisposeComponentsAsync();

        var disconnect = Assert.Single(peer.Calls, call => call.Identifier == "disconnect");
        Assert.Equal(peer.Calls[0].Args[0], disconnect.Args[0]);
        Assert.Equal(peer.Calls[0].Args[1], disconnect.Args[1]);
        Assert.Null(await endpoint.ReceiveAsync(ProtocolCodec.Serialize(late)));
    }

    [Fact]
    public async Task BrowserLifecycleRepliesWithBothCommittedFlagsAndRejectsNonBooleanDrafts()
    {
        var peer = StartServer();
        var calls = 0;
        var field = Render<MdCheckbox>(p => p.Add(x => x.Value, true).Add(x => x.Indeterminate, true)
            .Add(x => x.ValueChanged, (bool _) => { calls++; })
            .Add(x => x.IndeterminateChanged, (bool _) => { calls++; }));
        field.WaitForAssertion(() => Assert.Equal(2, Sent(peer).Length));
        var endpoint = Endpoint(peer);
        foreach (var source in new[] { NonEditSource.FormReset, NonEditSource.StateRestore })
        {
            var report = new NonEditMessage(source, JsonSerializer.SerializeToElement(false));
            var reply = Assert.IsType<string>(await endpoint.ReceiveAsync(ProtocolCodec.Serialize(report)));
            var snapshot = Assert.IsType<SnapshotMessage>(Parse(reply));
            Assert.Equal((0L, 0L), (snapshot.Generation, snapshot.Revision));
            var repair = snapshot.Presentation.GetProperty("checkboxRepair");
            Assert.True(repair.GetProperty("checked").GetBoolean());
            Assert.True(repair.GetProperty("indeterminate").GetBoolean());
            Assert.Null(await endpoint.ReceiveAsync(ProtocolCodec.Serialize(report with { Value = JsonSerializer.SerializeToElement("false") })));
        }
        Assert.Equal(0, calls);
        Assert.Equal(2, Sent(peer).Length);
    }

    private RecordingModule StartServer() => StartServer(out _);

    private RecordingModule StartServer(out LogCapture logs)
    {
        var module = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(module));
        logs = Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        return module;
    }

    private static JsControlChannel Endpoint(RecordingModule peer) =>
        Assert.IsType<DotNetObjectReference<JsControlChannel>>(peer.Calls[0].Args[2]).Value;

    private static EditMessage NewEdit(RecordingModule peer, long sequence, bool value, long revision = 0, bool mixed = false) =>
        new(Assert.IsType<string>(peer.Calls[0].Args[0]), 0, revision, sequence,
            JsonSerializer.SerializeToElement((value ? 1 : 0) + (mixed ? 2 : 0)));

    private static async Task<OutcomeMessage?> Receive(RecordingModule peer, EditMessage edit)
    {
        var reply = await Endpoint(peer).ReceiveAsync(ProtocolCodec.Serialize(edit));
        return reply is null ? null : Assert.IsType<OutcomeMessage>(Parse(reply));
    }

    private static async Task SendLegacyCommand(RecordingModule peer)
    {
        var command = new CommandMessage("mdChange", JsonSerializer.SerializeToElement(new
        {
            detail = new { @checked = true, indeterminate = false },
        }));
        Assert.Null(await Endpoint(peer).ReceiveAsync(ProtocolCodec.Serialize(command)));
    }

    private static (long Revision, bool Mixed) MixedPresentation(RecordingModule peer)
    {
        var latest = Sent(peer).OfType<SnapshotMessage>().Last().Presentation;
        return (latest.GetProperty("checkboxIndeterminateRevision").GetInt64(),
            latest.GetProperty("properties").GetProperty("indeterminate").GetBoolean());
    }

    private static ToScriptMessage[] Sent(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive").Select(call => Parse(Assert.IsType<JsonElement>(call.Args[2]).GetRawText())).ToArray();

    private static ToScriptMessage Parse(string text)
    {
        Assert.True(ProtocolCodec.TryParseToScript(text, out var parsed));
        return parsed;
    }

    private sealed class Model
    {
        public bool Enabled { get; set; }
    }
}
