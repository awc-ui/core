using System.Text.Json;
using System.Threading.Channels;
using Awc.Blazor.Binding;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class MdTextFieldContractBindingTests : BunitContext
{
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(5);

    [Fact]
    public async Task ProductEndpointReleasesAdmissionAndPushesNormalizedOutcomeWithoutCallingValueChanged()
    {
        var peer = StartServer();
        var pending = Pending();
        var draft = "";
        var invocations = 0;
        var contract = new MdValueContract<string?>("initial", (value, _) =>
        {
            invocations++;
            draft = value!;
            return pending.Task;
        });
        var ordinaryChanges = 0;
        var field = Render<MdTextField>(p => p.Add(x => x.ValueContract, contract)
            .Add(x => x.Value, "ordinary baseline")
            .Add(x => x.ValueChanged, (string _) => ordinaryChanges++));
        var baseline = await peer.Next<ValueMessage>();
        Assert.Equal((0L, 0L, "initial"), (baseline.Generation, baseline.Revision, baseline.Value.GetString()));

        Assert.Null(await peer.Edit(1, " raw "));
        Assert.Equal(" raw ", draft);
        Assert.Equal("initial", contract.Value);
        Assert.False(peer.OutcomesAvailable);

        field.Render(p => p.Add(x => x.Label, "parent rerender"));
        pending.SetResult(MdEditResult<string?>.Accept("canonical"));
        var accepted = await peer.Next<OutcomeMessage>();
        Assert.Equal((1L, OutcomeKind.Accepted, 0L, 0L),
            (accepted.Sequence, accepted.Kind, accepted.BindingGeneration, accepted.BaseRevision));
        Assert.Equal("canonical", accepted.Value.GetString());
        Assert.True(JsonElement.DeepEquals(peer.WireMessage(accepted.StateVersion), JsonSerializer.SerializeToElement(new
        {
            type = "outcome",
            stateVersion = accepted.StateVersion,
            sequence = 1,
            kind = "accepted",
            bindingGeneration = 0,
            baseRevision = 0,
            value = "canonical",
        })));
        Assert.Equal("canonical", contract.Value);

        Assert.Null(await peer.Edit(1, " raw "));
        Assert.Equal("canonical", (await peer.Next<OutcomeMessage>()).Value.GetString());
        Assert.Equal(1, invocations);
        Assert.Equal(0, ordinaryChanges);
    }

    [Fact]
    public async Task SameValueResetWinsAndASecondEditCanSupersedeWhileTheFirstValidatorIsPending()
    {
        var peer = StartServer();
        var slow = Pending();
        var resetPending = Pending();
        var contract = new MdValueContract<string?>("initial", (value, _) => value switch
        {
            "slow" => slow.Task,
            "pending reset" => resetPending.Task,
            _ => Task.FromResult(MdEditResult<string?>.Accept()),
        });
        Render<MdTextField>(p => p.Add(x => x.ValueContract, contract));
        await peer.Next<ValueMessage>();

        Assert.Null(await peer.Edit(1, "slow"));
        Assert.Null(await peer.Edit(2, "latest"));
        var latest = await peer.Next<OutcomeMessage>(o => o.Sequence == 2);
        Assert.Equal(OutcomeKind.Accepted, latest.Kind);
        Assert.Equal(JsonValueKind.Undefined, latest.Value.ValueKind);
        Assert.Equal(OutcomeKind.Superseded, (await peer.Next<OutcomeMessage>(o => o.Sequence == 1)).Kind);
        slow.SetResult(MdEditResult<string?>.Accept("stale"));

        Assert.Null(await peer.Edit(3, "pending reset"));
        contract.Reset("latest");
        var reset = await peer.Next<ValueMessage>();
        Assert.Equal((0L, 1L, "latest"), (reset.Generation, reset.Revision, reset.Value.GetString()));
        var superseded = await peer.Next<OutcomeMessage>(o => o.Sequence == 3);
        Assert.Equal((OutcomeKind.Superseded, 0L), (superseded.Kind, superseded.BaseRevision));
        Assert.True(JsonElement.DeepEquals(peer.WireMessage(superseded.StateVersion), JsonSerializer.SerializeToElement(new
        {
            type = "outcome",
            stateVersion = superseded.StateVersion,
            sequence = 3,
            kind = "superseded",
            bindingGeneration = 0,
            baseRevision = 0,
        })));
        resetPending.SetResult(MdEditResult<string?>.Accept("also stale"));
        Assert.Equal("latest", contract.Value);
        Assert.Equal(1, contract.Revision);
    }

    [Fact]
    public async Task ReplacementAndReturningToOrdinaryBindingAdvanceTheWireGeneration()
    {
        var peer = StartServer();
        var pending = Pending();
        var original = new MdValueContract<string?>("initial", (_, _) => pending.Task);
        var replacement = new MdValueContract<string?>("replacement", (_, _) => Task.FromResult(MdEditResult<string?>.Accept()));
        replacement.Reset("reset before attach");
        var field = Render<MdTextField>(p => p.Add(x => x.ValueContract, original));
        await peer.Next<ValueMessage>();

        Assert.Null(await peer.Edit(1, "pending"));
        field.Render(p => p.Add(x => x.ValueContract, replacement));
        var rebound = await peer.Next<ValueMessage>();
        Assert.Equal((1L, 1L, "reset before attach"), (rebound.Generation, rebound.Revision, rebound.Value.GetString()));
        var stale = await peer.Next<OutcomeMessage>();
        Assert.Equal((0L, 0L, OutcomeKind.Superseded), (stale.BindingGeneration, stale.BaseRevision, stale.Kind));
        pending.SetResult(MdEditResult<string?>.Accept("stale"));
        Assert.Equal("initial", original.Value);

        Assert.Null(await peer.Edit(1, "current", generation: 1, revision: 1));
        Assert.Equal(OutcomeKind.Accepted, (await peer.Next<OutcomeMessage>()).Kind);
        Assert.Equal("current", replacement.Value);

        var immediate = "";
        field.Render(p => p.Add(x => x.ValueContract, (MdValueContract<string?>?)null)
            .Add(x => x.Value, "ordinary baseline").Add(x => x.ValueChanged, (string value) => { immediate = value; }));
        var ordinary = await peer.Next<ValueMessage>();
        Assert.Equal((2L, 0L, "ordinary baseline"), (ordinary.Generation, ordinary.Revision, ordinary.Value.GetString()));
        var reply = await peer.Edit(1, "ordinary draft", generation: 2);
        Assert.True(ProtocolCodec.TryParseToScript(reply, out var message));
        var accepted = Assert.IsType<OutcomeMessage>(message);
        Assert.Equal(OutcomeKind.Accepted, accepted.Kind);
        Assert.Null(accepted.BindingGeneration);
        Assert.Equal("ordinary draft", immediate);
    }

    [Fact]
    public async Task ReplacingTheBoundFieldAdvancesTheGenerationOfTheSameContract()
    {
        var peer = StartServer();
        var pending = Pending();
        var first = new FieldModel();
        var replacement = new FieldModel();
        var contract = new MdValueContract<string?>("initial", (value, _) => value == "pending"
            ? pending.Task
            : Task.FromResult(MdEditResult<string?>.Accept()));
        var field = Render<MdTextField>(p => p.Add(x => x.ValueContract, contract)
            .Add(x => x.ValueExpression, () => first.Value));
        await peer.Next<ValueMessage>();
        Assert.Null(await peer.Edit(1, "pending"));

        field.Render(p => p.Add(x => x.ValueExpression, () => replacement.Value));
        var rebound = await peer.Next<ValueMessage>();
        Assert.Equal((1L, 0L, "initial"), (rebound.Generation, rebound.Revision, rebound.Value.GetString()));
        var stale = await peer.Next<OutcomeMessage>();
        Assert.Equal((0L, OutcomeKind.Superseded), (stale.BindingGeneration, stale.Kind));
        pending.SetResult(MdEditResult<string?>.Accept("stale"));

        Assert.Null(await peer.Edit(1, "current", generation: 1));
        Assert.Equal(OutcomeKind.Accepted, (await peer.Next<OutcomeMessage>()).Kind);
        Assert.Equal("current", contract.Value);
    }

    [Fact]
    public async Task ResetsWhileConnectIsPendingCoalesceAndKeepTheLatestRevision()
    {
        var peer = StartServer();
        var begin = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var complete = new TaskCompletionSource<string?>(TaskCreationOptions.RunContinuationsAsynchronously);
        peer.Module.AwaitProductConnect = (_, cancellation) =>
        {
            begin.SetResult();
            return new(complete.Task.WaitAsync(cancellation));
        };
        var contract = new MdValueContract<string?>("baseline", (_, _) => Task.FromResult(MdEditResult<string?>.Accept()));
        var field = Render<MdTextField>(p => p.Add(x => x.ValueContract, contract));
        await begin.Task.WaitAsync(Timeout, Xunit.TestContext.Current.CancellationToken);

        contract.Reset("first reset");
        contract.Reset("latest reset");
        contract.Reset("latest reset");
        await field.InvokeAsync(() => { });
        Assert.Single(peer.Module.Calls);

        complete.SetResult("connected");
        var baseline = await peer.Next<ValueMessage>();
        var latest = await peer.Next<ValueMessage>();
        Assert.Equal((0L, "baseline"), (baseline.Revision, baseline.Value.GetString()));
        Assert.Equal((3L, "latest reset"), (latest.Revision, latest.Value.GetString()));
        Assert.Null(await peer.Edit(1, "pre-attach draft"));
        Assert.Equal(OutcomeKind.Superseded, (await peer.Next<OutcomeMessage>()).Kind);
        Assert.Equal("latest reset", contract.Value);
    }

    [Theory]
    [InlineData(MdEditOutcomeKind.Rejected, "Choose another value.")]
    [InlineData(MdEditOutcomeKind.Retryable, null)]
    [InlineData(MdEditOutcomeKind.Cancelled, null)]
    public async Task ProductProjectsNonSuccessWithoutCommittingOrReplaying(MdEditOutcomeKind expected, string? reason)
    {
        var wireKind = Enum.Parse<OutcomeKind>(expected.ToString());
        var peer = StartServer(options => options.AbandonmentCeiling = TimeSpan.FromMilliseconds(30));
        var pending = Pending();
        var count = 0;
        var contract = new MdValueContract<string?>("initial", (_, _) =>
        {
            count++;
            return expected switch
            {
                MdEditOutcomeKind.Rejected => Task.FromResult(MdEditResult<string?>.Reject(reason!)),
                MdEditOutcomeKind.Retryable => Task.FromResult(MdEditResult<string?>.Retryable()),
                _ => pending.Task,
            };
        });
        Render<MdTextField>(p => p.Add(x => x.ValueContract, contract));
        await peer.Next<ValueMessage>();

        Assert.Null(await peer.Edit(1, "candidate"));
        var outcome = await peer.Next<OutcomeMessage>();
        Assert.Equal((wireKind, reason, 0L, 0L), (outcome.Kind, outcome.Message, outcome.BindingGeneration, outcome.BaseRevision));
        Assert.Equal(JsonValueKind.Undefined, outcome.Value.ValueKind);
        Assert.Null(await peer.Edit(1, "candidate"));
        Assert.Equal(wireKind, (await peer.Next<OutcomeMessage>()).Kind);
        pending.TrySetResult(MdEditResult<string?>.Accept("stale"));
        Assert.Equal(1, count);
        Assert.Equal("initial", contract.Value);
    }

    [Fact]
    public async Task CurrentRejectionUpdatesTheFormAndCoreAndAcceptancePreservesAppMessages()
    {
        var peer = StartServer();
        var model = new FieldModel();
        var context = new EditContext(model);
        var field = new FieldIdentifier(model, nameof(FieldModel.Value));
        var contract = new MdValueContract<string?>("initial", (value, _) => Task.FromResult(value switch
        {
            "first" => MdEditResult<string?>.Reject("First contract message."),
            "second" => MdEditResult<string?>.Reject("Second contract message."),
            _ => MdEditResult<string?>.Accept(),
        }));
        var form = Render<EditForm>(p => p.Add(x => x.EditContext, context)
            .Add(x => x.ChildContent, ValidationContent(model, contract)));
        await peer.Next<ValueMessage>();

        Assert.Null(await peer.Edit(1, "first"));
        Assert.Equal(OutcomeKind.Rejected, (await peer.Next<OutcomeMessage>()).Kind);
        var invalid = await peer.Next<SnapshotMessage>(m => ErrorText(m) == "First contract message.");
        Assert.True(invalid.Presentation.GetProperty("properties").GetProperty("error").GetBoolean());
        Assert.Equal("First contract message.", form.Find(".validation-message").TextContent);
        Assert.Equal("initial", contract.Value);
        Assert.False(context.IsModified(field));

        Assert.Null(await peer.Edit(2, "second"));
        Assert.Equal(OutcomeKind.Rejected, (await peer.Next<OutcomeMessage>()).Kind);
        Assert.Equal("Second contract message.", form.Find(".validation-message").TextContent);

        var otherField = new FieldIdentifier(model, nameof(FieldModel.Other));
        var app = new ValidationMessageStore(context);
        await form.InvokeAsync(() =>
        {
            app.Add(field, "App field message.");
            app.Add(otherField, "App message for another field.");
            context.NotifyValidationStateChanged();
        });

        Assert.Null(await peer.Edit(3, "accepted"));
        Assert.Equal(OutcomeKind.Accepted, (await peer.Next<OutcomeMessage>()).Kind);
        Assert.Equal("accepted", contract.Value);
        Assert.True(context.IsModified(field));
        Assert.Equal("App field message.", Assert.Single(context.GetValidationMessages(field)));
        Assert.Equal("App message for another field.", Assert.Single(context.GetValidationMessages(otherField)));
        Assert.Equal("App field message.", form.Find(".validation-message").TextContent);
        var appError = await peer.Next<SnapshotMessage>(m => ErrorText(m) == "App field message.");
        Assert.True(appError.Presentation.GetProperty("properties").GetProperty("error").GetBoolean());
    }

    [Fact]
    public async Task AResetClearsValidationAndALateRejectionCannotBringItBack()
    {
        var peer = StartServer();
        var model = new FieldModel();
        var context = new EditContext(model);
        var field = new FieldIdentifier(model, nameof(FieldModel.Value));
        var late = Pending();
        var contract = new MdValueContract<string?>("initial", (value, _) => value == "late"
            ? late.Task
            : Task.FromResult(MdEditResult<string?>.Reject("Contract error.")));
        var form = Render<EditForm>(p => p.Add(x => x.EditContext, context)
            .Add(x => x.ChildContent, ValidationContent(model, contract)));
        await peer.Next<ValueMessage>();

        Assert.Null(await peer.Edit(1, "invalid"));
        Assert.Equal(OutcomeKind.Rejected, (await peer.Next<OutcomeMessage>()).Kind);
        var invalid = await peer.Next<SnapshotMessage>(m => ErrorText(m) == "Contract error.");
        Assert.Null(await peer.Edit(2, "late"));
        contract.Reset(contract.Value);

        var reset = await peer.Next<ValueMessage>();
        Assert.Equal(1, reset.Revision);
        Assert.Equal(OutcomeKind.Superseded, (await peer.Next<OutcomeMessage>()).Kind);
        var cleared = await peer.Next<SnapshotMessage>(m => m.StateVersion > invalid.StateVersion && ErrorText(m) == "");
        Assert.False(cleared.Presentation.GetProperty("properties").GetProperty("error").GetBoolean());

        late.SetResult(MdEditResult<string?>.Reject("Stale rejection."));
        form.WaitForAssertion(() =>
        {
            Assert.Empty(context.GetValidationMessages(field));
            Assert.DoesNotContain(form.FindAll(".validation-message"), element => !string.IsNullOrWhiteSpace(element.TextContent));
        });
        Assert.Equal("initial", contract.Value);
    }

    [Fact]
    public async Task RemovingInputClearsOnlyItsMessageAndTheFormContinuesReceivingValidation()
    {
        var peer = StartServer();
        var model = new FieldModel();
        var context = new EditContext(model);
        var field = new FieldIdentifier(model, nameof(FieldModel.Value));
        var contract = new MdValueContract<string?>("initial",
            (_, _) => Task.FromResult(MdEditResult<string?>.Reject("Contract error.")));
        var form = Render<EditForm>(p => p.Add(x => x.EditContext, context)
            .Add(x => x.ChildContent, ValidationContent(model, contract)));
        await peer.Next<ValueMessage>();
        Assert.Null(await peer.Edit(1, "invalid"));
        Assert.Equal(OutcomeKind.Rejected, (await peer.Next<OutcomeMessage>()).Kind);

        var app = new ValidationMessageStore(context);
        await form.InvokeAsync(() =>
        {
            app.Add(field, "App validation.");
            context.NotifyValidationStateChanged();
        });
        form.Render(p => p.Add(x => x.ChildContent, ValidationContent(model, contract, showField: false)));
        form.WaitForAssertion(() => Assert.Equal("App validation.", Assert.Single(context.GetValidationMessages(field))));

        var receives = peer.Module.Calls.Count(call => call.Identifier == "receive");
        await form.InvokeAsync(() =>
        {
            app.Clear(field);
            app.Add(field, "Updated app validation.");
            context.NotifyValidationStateChanged();
        });
        Assert.Equal("Updated app validation.", form.Find(".validation-message").TextContent);
        Assert.Equal(receives, peer.Module.Calls.Count(call => call.Identifier == "receive"));
    }

    private static string? ErrorText(SnapshotMessage message) =>
        message.Presentation.GetProperty("properties").GetProperty("errorText").GetString();

    private static RenderFragment<EditContext> ValidationContent(
        FieldModel model, MdValueContract<string?> contract, bool showField = true) => _ => builder =>
    {
        if (showField)
        {
            builder.OpenComponent<MdTextField>(0);
            builder.AddComponentParameter(1, nameof(MdTextField.ValueContract), contract);
            builder.AddComponentParameter(2, nameof(MdTextField.ValueExpression),
                (System.Linq.Expressions.Expression<Func<string>>)(() => model.Value));
            builder.CloseComponent();
        }

        builder.OpenComponent<ValidationMessage<string>>(3);
        builder.AddComponentParameter(4, nameof(ValidationMessage<string>.For),
            (System.Linq.Expressions.Expression<Func<string>>)(() => model.Value));
        builder.CloseComponent();
    };

    [Fact]
    public async Task DisposalCancelsAcceptanceAndClosesTheActualEndpoint()
    {
        var peer = StartServer();
        var pending = Pending();
        var token = default(CancellationToken);
        var disposed = new TaskCompletionSource<MdEditOutcome<string?>>(TaskCreationOptions.RunContinuationsAsynchronously);
        var contract = new MdValueContract<string?>("initial", (_, cancellation) =>
        {
            token = cancellation;
            return pending.Task;
        });
        contract.Outcome += outcome => disposed.TrySetResult(outcome);
        Render<MdTextField>(p => p.Add(x => x.ValueContract, contract));
        await peer.Next<ValueMessage>();

        Assert.Null(await peer.Edit(1, "pending"));
        var endpoint = peer.Endpoint;
        await DisposeComponentsAsync();
        var outcome = await disposed.Task.WaitAsync(Timeout, Xunit.TestContext.Current.CancellationToken);
        Assert.Equal(MdEditOutcomeKind.Disposed, outcome.Result.Kind);
        Assert.True(token.IsCancellationRequested);
        Assert.Single(peer.Module.Calls, call => call.Identifier == "disconnect");
        pending.SetResult(MdEditResult<string?>.Accept("late result"));
        Assert.Null(await endpoint.ReceiveAsync(ProtocolCodec.Serialize(peer.EditMessage(2, "too late", 0, 0))));
        Assert.False(peer.OutcomesAvailable);
        Assert.Equal("initial", contract.Value);
    }

    [Fact]
    public async Task ReusingTheContractFailsAndNamesBothFieldOwners()
    {
        var peer = StartServer();
        var contract = new MdValueContract<string?>("initial", (_, _) => Task.FromResult(MdEditResult<string?>.Accept()));
        var first = Render<MdTextField>(p => p.Add(x => x.ValueContract, contract));
        await peer.Next<ValueMessage>();
        var firstId = first.Find("awc-shell").GetAttribute("data-awc-id")!;

        var failure = Record.Exception(() => Render<MdTextField>(p => p.Add(x => x.ValueContract, contract)));
        var error = Assert.IsType<ValueContractOwnershipException>(failure ??
            await Renderer.UnhandledException.WaitAsync(Timeout, Xunit.TestContext.Current.CancellationToken));
        Assert.Contains(firstId, error.CurrentOwner, StringComparison.Ordinal);
        Assert.Contains(nameof(MdTextField), error.RequestedOwner, StringComparison.Ordinal);
        Assert.NotEqual(error.CurrentOwner, error.RequestedOwner);
        Assert.Single(peer.Module.Calls, call => call.Identifier == "connect");
    }

    private ProductPeer StartServer(Action<AwcBlazorOptions>? configure = null)
    {
        var peer = new ProductPeer();
        Services.AddAwcBlazor(configure);
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(peer.Module));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        return peer;
    }

    private static TaskCompletionSource<MdEditResult<string?>> Pending() =>
        new(TaskCreationOptions.RunContinuationsAsynchronously);

    private sealed class FieldModel
    {
        public string Value { get; set; } = "";
        public string Other { get; set; } = "";
    }

    private sealed class ProductPeer
    {
        private readonly Channel<ToScriptMessage> _sent = Channel.CreateUnbounded<ToScriptMessage>();
        private readonly List<ToScriptMessage> _buffered = [];
        public RecordingModule Module { get; } = new();

        public ProductPeer() => Module.Fail = identifier =>
        {
            if (identifier == "receive")
            {
                var json = Assert.IsType<JsonElement>(Module.Calls[^1].Args[2]).GetRawText();
                Assert.True(ProtocolCodec.TryParseToScript(json, out var message));
                _sent.Writer.TryWrite(message);
            }

            return null;
        };

        public JsControlChannel Endpoint =>
            Assert.IsType<DotNetObjectReference<JsControlChannel>>(Module.Calls[0].Args[2]).Value;

        public IEnumerable<OutcomeMessage> SentOutcomes => Module.Calls.Where(call => call.Identifier == "receive")
            .Select(call => ProtocolCodec.TryParseToScript(Assert.IsType<JsonElement>(call.Args[2]).GetRawText(), out var message) ? message : null)
            .OfType<OutcomeMessage>();

        public bool OutcomesAvailable => SentOutcomes.Any();

        public JsonElement WireMessage(long stateVersion) => Module.Calls
            .Where(call => call.Identifier == "receive")
            .Select(call => Assert.IsType<JsonElement>(call.Args[2]))
            .Single(message => message.GetProperty("stateVersion").GetInt64() == stateVersion);

        public EditMessage EditMessage(long sequence, string value, long generation, long revision) =>
            new(Assert.IsType<string>(Module.Calls[0].Args[0]), generation, revision, sequence, JsonSerializer.SerializeToElement(value));

        public Task<string?> Edit(long sequence, string value, long generation = 0, long revision = 0) =>
            Endpoint.ReceiveAsync(ProtocolCodec.Serialize(EditMessage(sequence, value, generation, revision)));

        public async Task<T> Next<T>(Func<T, bool>? match = null) where T : ToScriptMessage
        {
            bool Matches(ToScriptMessage message) => message is T typed && (match is null || match(typed));
            var buffered = _buffered.FindIndex(Matches);
            if (buffered >= 0)
            {
                var message = (T)_buffered[buffered];
                _buffered.RemoveAt(buffered);
                return message;
            }

            using var cancellation = CancellationTokenSource.CreateLinkedTokenSource(Xunit.TestContext.Current.CancellationToken);
            cancellation.CancelAfter(Timeout);
            while (true)
            {
                var message = await _sent.Reader.ReadAsync(cancellation.Token);
                if (Matches(message))
                {
                    return (T)message;
                }

                _buffered.Add(message);
            }
        }
    }
}
