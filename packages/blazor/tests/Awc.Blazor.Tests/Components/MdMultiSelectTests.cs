using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Interop;
using Awc.Blazor.Tests.Prerendering;
using Awc.Blazor.Prerendering;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.JSInterop;
using Xunit;


namespace Awc.Blazor.Tests.Components;

public sealed class MdMultiSelectTests : BunitContext
{
    [Fact]
    public void PublishesOnlyTheShellAndOrderedRegistrationsAsChildrenChange()
    {
        var peer = StartServer();
        string[] model = ["missing", "b", "a"];
        var changes = new List<string[]>();
        var set = Render<MdMultiSelect>(p => p.Add(x => x.Value, model)
            .Add(x => x.ValueChanged, changes.Add).Add(x => x.Role, "group").Add(x => x.Filterable, true)
            .AddUnmatched("aria-label", "Options")
            .Add(x => x.ChildContent, Options("a", "b")));
        Assert.Single(set.FindAll("awc-shell"));
        Assert.Empty(set.FindAll("awc-select-option"));
        set.WaitForAssertion(() => Assert.Equal(2, Sent(peer).Length));

        var snapshot = Assert.Single(Sent(peer).OfType<SnapshotMessage>());
        var properties = snapshot.Presentation.GetProperty("properties");
        Assert.True(properties.GetProperty("filterable").GetBoolean());
        Assert.Equal("group", snapshot.Presentation.GetProperty("attributes").GetProperty("role").GetString());
        Assert.Equal("Options", snapshot.Presentation.GetProperty("attributes").GetProperty("aria-label").GetString());
        var children = Assert.IsAssignableFrom<IReadOnlyList<ChildEntry>>(snapshot.Children);
        Assert.Equal(["a", "b"], children.Select(child => child.Key));
        Assert.True(JsonElement.DeepEquals(children[1].Data, JsonSerializer.SerializeToElement(new
        {
            value = "b", label = "b", disabled = true, icon = "label", iconColor = "red", supportingText = "Secondary",
        })));
        Assert.Equal(["missing", "b", "a"], ReadValue(Assert.Single(Sent(peer).OfType<ValueMessage>())));
        Assert.Same(model, set.Instance.Value);

        set.Render(p => p.Add(x => x.ChildContent, Options("b", "c", "a")));
        set.WaitForAssertion(() => Assert.Equal(["b", "c", "a"], Sent(peer).OfType<SnapshotMessage>()
            .Last().Children!.Select(child => child.Key)));
        set.Render(p => p.Add(x => x.ChildContent, Options("c", "a")));
        set.WaitForAssertion(() => Assert.Equal(["c", "a"], Sent(peer).OfType<SnapshotMessage>()
            .Last().Children!.Select(child => child.Key)));
        Assert.Single(Sent(peer).OfType<ValueMessage>());
        Assert.Empty(changes);
        Assert.Equal(["missing", "b", "a"], model);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void NestedPickersRegisterOptionsOnlyWithTheirNearestParent(bool outerMultiSelect)
    {
        var peer = StartServer();
        var host = Render<NestedPickers>(p => p.Add(x => x.OuterMultiSelect, outerMultiSelect));
        host.WaitForAssertion(() =>
        {
            var snapshots = Sent(peer).OfType<SnapshotMessage>().ToLookup(snapshot =>
                snapshot.Presentation.GetProperty("properties").GetProperty("label").GetString());
            Assert.Equal(2, snapshots.Count);
            var select = snapshots["Single"];
            var multi = snapshots["Multi"];
            Assert.All(select, snapshot => Assert.All(snapshot.Children!, child => Assert.Equal("single-alias", child.Key)));
            Assert.All(multi, snapshot => Assert.All(snapshot.Children!, child => Assert.Equal("multi-value", child.Key)));

            var singleOption = Assert.Single(select.Last().Children!);
            Assert.Equal("single-alias", singleOption.Key);
            Assert.Equal("single-value", singleOption.Data.GetProperty("value").GetString());
            var multiOption = Assert.Single(multi.Last().Children!);
            Assert.Equal("multi-value", multiOption.Key);
            Assert.Equal("multi-value", multiOption.Data.GetProperty("value").GetString());
        });
    }

    [Theory]
    [InlineData("alias")]
    [InlineData("")]
    public void MultiSelectRejectsAnExplicitKeyThatDiffersFromValue(string key)
    {
        StartServer();
        var error = Assert.Throws<InvalidOperationException>(() => Render<MdMultiSelect>(p =>
            p.Add(x => x.ChildContent, Option("value", key))));
        Assert.Equal("MdSelectOption.Key in MdMultiSelect must equal Value when specified.", error.Message);
    }

    [Fact]
    public async Task EditAcknowledgesBySequenceBeforeCallbackFinishesAndReleasesSubmit()
    {
        var peer = StartServer();
        var model = new Model { Selection = ["a"] };
        var form = new EditContext(model);
        var field = new FieldIdentifier(model, nameof(Model.Selection));
        var changes = new List<FieldIdentifier>();
        var callback = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        form.OnFieldChanged += (_, args) => changes.Add(args.FieldIdentifier);
        var component = Render<EditForm>(p => p.Add(x => x.EditContext, form)
            .Add(x => x.ChildContent, _ => builder =>
            {
                builder.OpenComponent<MdMultiSelect>(0);
                builder.AddComponentParameter(1, nameof(MdMultiSelect.Value), model.Selection);
                builder.AddComponentParameter(2, nameof(MdMultiSelect.ValueExpression),
                    (System.Linq.Expressions.Expression<Func<string[]>>)(() => model.Selection));
                builder.AddComponentParameter(3, nameof(MdMultiSelect.ValueChanged),
                    EventCallback.Factory.Create<string[]>(this, value =>
                    {
                        model.Selection = [.. value];
                        value[0] = "mutated callback array";
                        return callback.Task;
                    }));
                builder.AddComponentParameter(4, nameof(MdMultiSelect.ChildContent), Options("a", "b"));
                builder.CloseComponent();
            }));
        component.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        var set = component.FindComponent<MdMultiSelect>();
        var submit = new SubmitRequestedMessage("form", After: new SubmitWatermark(0, 0, 1));
        Assert.Null(await Receive(peer, submit));
        Assert.Empty(Sent(peer).OfType<SubmitDecisionMessage>());

        var edit = NewEdit(peer, 1, ["b"]);
        Assert.Equal(OutcomeKind.Accepted, Assert.IsType<OutcomeMessage>(await Receive(peer, edit)).Kind);
        Assert.False(callback.Task.IsCompleted);
        Assert.Equal(["b"], model.Selection);
        Assert.Equal(["b"], Assert.IsType<string[]>(set.Instance.Value));
        Assert.Equal(field, Assert.Single(changes));
        Assert.True(form.IsModified(field));
        component.Render();
        component.WaitForAssertion(() => Assert.Contains(Sent(peer).OfType<ValueMessage>(),
            value => value.Directive == ValueDirective.AckOnly && value.Sequence == 1 && value.Revision == 0));
        component.WaitForAssertion(() => Assert.Contains(Sent(peer).OfType<SubmitDecisionMessage>(),
            decision => decision.FormKey == "form" && decision.Decision == SubmitDecision.Release));
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, edit with { Intent = "retry" })).Kind);
        Assert.Single(changes);
        callback.SetResult();
    }

    [Fact]
    public async Task ParameterMutationAndResetApplyAuthoritativelyWithoutAliasing()
    {
        var peer = StartServer();
        string[] model = ["a", "outside"];
        var changes = new List<string[]>();
        var set = Render<MdMultiSelect>(p => p.Add(x => x.Value, model)
            .Add(x => x.ValueChanged, changes.Add).Add(x => x.ChildContent, Options("a", "b")));
        set.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        // Observe the private binding snapshot without replacing the public parameter.
        var snapshotField = typeof(MdMultiSelect).GetField("_selection",
            System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic)!;
        var snapshot = snapshotField.GetValue(set.Instance);
        Assert.NotSame(model, snapshot);
        set.Render(p => p.Add(x => x.Value, new[] { "a", "outside" }));
        Assert.Same(snapshot, snapshotField.GetValue(set.Instance));
        Assert.Single(Sent(peer).OfType<ValueMessage>());
        model[0] = "b";
        set.Render(p => p.Add(x => x.Value, model));
        Assert.Equal(["b", "outside"], ReadValue(Sent(peer).OfType<ValueMessage>().Last()));
        Assert.Equal(1, Sent(peer).OfType<ValueMessage>().Last().Revision);
        Assert.Empty(changes);

        await set.Instance.ResetAsync(["b", "outside"]);
        var reset = Sent(peer).OfType<ValueMessage>().Last();
        Assert.Equal((ValueDirective.Apply, 2L), (reset.Directive, reset.Revision));
        Assert.Empty(changes);
        Assert.Equal(OutcomeKind.Superseded,
            Assert.IsType<OutcomeMessage>(await Receive(peer, NewEdit(peer, 1, ["a"], revision: 1))).Kind);
        Assert.Null(await Receive(peer, NewEdit(peer, 2, ["a", "a"], revision: 2)));

        string[] input = ["a", "still out of the set"];
        await set.Instance.ResetAsync(input);
        input[0] = "changed by caller";
        Assert.Equal(["a", "still out of the set"], Assert.Single(changes));
        Assert.Equal(["a", "still out of the set"], Assert.IsType<string[]>(set.Instance.Value));
        var report = new NonEditMessage(NonEditSource.FormReset, JsonSerializer.SerializeToElement(Array.Empty<string>()));
        var repair = Assert.IsType<ValueMessage>(await Receive(peer, report));
        Assert.Equal(3, repair.Revision);
        Assert.Equal(["a", "still out of the set"], ReadValue(repair));
    }

    [Fact]
    public async Task RebindingAnEqualSelectionSupersedesEditsForThePreviousModel()
    {
        var peer = StartServer();
        var first = new Model { Selection = ["a"] };
        var second = new Model { Selection = ["a"] };
        var set = Render<MdMultiSelect>(p => p.Add(x => x.Value, first.Selection)
            .Add(x => x.ValueExpression, () => first.Selection)
            .Add(x => x.ValueChanged, value => { first.Selection = value; })
            .Add(x => x.ChildContent, Options("a", "b")));
        set.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        var obsolete = NewEdit(peer, 1, ["b"]);

        set.Render(p => p.Add(x => x.Value, second.Selection).Add(x => x.ValueExpression, () => second.Selection)
            .Add(x => x.ValueChanged, value => { second.Selection = value; }));
        var apply = Sent(peer).OfType<ValueMessage>().Last();
        Assert.Equal((1L, 0L, ValueDirective.Apply), (apply.Generation, apply.Revision, apply.Directive));
        Assert.Equal(OutcomeKind.Superseded, Assert.IsType<OutcomeMessage>(await Receive(peer, obsolete)).Kind);
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, obsolete with { BindingGeneration = 1 })).Kind);
        Assert.Equal(["a"], first.Selection);
        Assert.Equal(["b"], second.Selection);
    }

    [Theory]
    [InlineData("duplicate")]
    [InlineData("")]
    [InlineData(null)]
    [InlineData("lone surrogate")]
    public void RejectsMalformedModelAndResetArraysBeforeSending(string? invalid)
    {
        var peer = StartServer();
        if (invalid == "lone surrogate")
        {
            invalid = "\uD800";
        }

        string[] value = ["duplicate", invalid!];
        var set = Render<MdMultiSelect>();
        set.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        Assert.Throws<ArgumentException>("value", () => { _ = set.Instance.ResetAsync(value); });
        Assert.Throws<ArgumentException>("Value", () => set.Render(p => p.Add(x => x.Value, value)));
        Assert.Empty(ReadValue(Assert.Single(Sent(peer).OfType<ValueMessage>())));
    }

    [Fact]
    public void EmptyIsTheDefaultAndAnExplicitNullModelOrResetIsRejected()
    {
        var peer = StartServer();
        var set = Render<MdMultiSelect>();
        set.WaitForAssertion(() => Assert.Empty(ReadValue(Assert.Single(Sent(peer).OfType<ValueMessage>()))));
        Assert.Empty(set.Instance.Value!);
        Assert.Throws<ArgumentNullException>("value", () => { _ = set.Instance.ResetAsync(null!); });
        var parameters = ParameterView.FromDictionary(new Dictionary<string, object?> { [nameof(MdMultiSelect.Value)] = null });
        Assert.Throws<ArgumentNullException>("Value", () => { _ = set.Instance.SetParametersAsync(parameters); });
    }

    [Theory]
    [InlineData("", false, false, null, null, false)]
    [InlineData("", true, false, null, "Please select at least one option.", false)]
    [InlineData("missing", false, false, null, "One or more selected options are no longer available.", false)]
    [InlineData("a", true, false, null, null, false)]
    [InlineData("b", true, false, null, null, false)]
    [InlineData("", true, true, null, null, false)]
    [InlineData("missing", true, true, null, null, false)]
    [InlineData("", true, false, "External validation", "External validation", false)]
    [InlineData("missing", true, false, "External validation", "External validation", false)]
    [InlineData("", true, true, "External validation", "External validation", false)]
    [InlineData("a", true, false, null, "Authored error", true)]
    public async Task StaticValidationMatchesFirstInteractiveSnapshotWithoutChangingTheFormOrModel(
        string selected, bool required, bool disabled, string? external, string? expected, bool authoredError)
    {
        var model = new Model { Selection = selected.Length == 0 ? [] : [selected] };
        var original = model.Selection;
        var originalValues = original.ToArray();
        var form = new EditContext(model);
        var field = new FieldIdentifier(model, nameof(Model.Selection));
        var messages = new ValidationMessageStore(form);
        if (external is not null) messages.Add(field, external);
        var initialMessages = form.GetValidationMessages().ToArray();
        var validationNotifications = 0;
        var fieldNotifications = 0;
        var callbacks = 0;
        form.OnValidationStateChanged += (_, _) => validationNotifications++;
        form.OnFieldChanged += (_, _) => fieldNotifications++;
        RenderFragment<EditContext> content = _ => builder =>
        {
            builder.OpenComponent<MdMultiSelect>(0);
            builder.AddComponentParameter(1, nameof(MdMultiSelect.Value), model.Selection);
            builder.AddComponentParameter(2, nameof(MdMultiSelect.ValueExpression),
                (System.Linq.Expressions.Expression<Func<string[]>>)(() => model.Selection));
            builder.AddComponentParameter(3, nameof(MdMultiSelect.ValueChanged),
                EventCallback.Factory.Create<string[]>(this, value => { callbacks++; model.Selection = value; }));
            builder.AddComponentParameter(4, nameof(MdMultiSelect.Required), required);
            builder.AddComponentParameter(5, nameof(MdMultiSelect.Disabled), disabled);
            builder.AddComponentParameter(6, nameof(MdMultiSelect.Error), authoredError);
            builder.AddComponentParameter(7, nameof(MdMultiSelect.ErrorText), "Authored error");
            builder.AddComponentParameter(8, nameof(MdMultiSelect.ChildContent), Options("a", "b"));
            builder.CloseComponent();
        };

        var port = new CapturingPrerenderer(AwcPrerenderResult.Placeholder(""));
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddAwcBlazor();
        services.Replace(ServiceDescriptor.Scoped<IAwcPrerenderer>(_ => port));
        await using (var provider = services.BuildServiceProvider())
        {
            await StaticRender.HtmlAsync<EditForm>(provider, new Dictionary<string, object?>
            {
                [nameof(EditForm.EditContext)] = form,
                [nameof(EditForm.ChildContent)] = content,
            });
        }
        var initial = Assert.IsType<AwcCatalogPrerenderRequest>(Assert.Single(port.Requests)).Snapshot;
        var properties = initial.GetProperty("presentation").GetProperty("properties");
        Assert.Equal(expected is not null, properties.GetProperty("error").GetBoolean());
        Assert.Equal(expected ?? "Authored error", properties.GetProperty("errorText").GetString());
        Assert.Equal(initialMessages, form.GetValidationMessages().ToArray());
        Assert.Equal(0, validationNotifications);
        Assert.Equal(0, fieldNotifications);
        Assert.False(form.IsModified());
        Assert.Equal(0, callbacks);
        Assert.Same(original, model.Selection);
        Assert.Equal(originalValues, model.Selection);
        Assert.Equal(originalValues, initial.GetProperty("value").EnumerateArray().Select(value => value.GetString()!));

        var peer = StartServer();
        var live = Render<EditForm>(p => p.Add(x => x.EditContext, form).Add(x => x.ChildContent, content));
        live.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        var snapshot = Sent(peer).OfType<SnapshotMessage>().First();
        Assert.True(JsonElement.DeepEquals(properties, snapshot.Presentation.GetProperty("properties")));
        Assert.True(JsonElement.DeepEquals(initial.GetProperty("value"), Assert.Single(Sent(peer).OfType<ValueMessage>()).Value));
        var children = Assert.IsAssignableFrom<IReadOnlyList<ChildEntry>>(snapshot.Children);
        Assert.Equal(initial.GetProperty("children").GetArrayLength(), children.Count);
        foreach (var (child, index) in children.Select((child, index) => (child, index)))
        {
            Assert.Equal(initial.GetProperty("children")[index].GetProperty("key").GetString(), child.Key);
            Assert.True(JsonElement.DeepEquals(initial.GetProperty("children")[index].GetProperty("data"), child.Data));
        }
        Assert.Same(original, model.Selection);
        Assert.Equal(originalValues, model.Selection);
        Assert.Equal(0, callbacks);
        Assert.Equal(0, fieldNotifications);
        Assert.False(form.IsModified());
    }

    private RecordingModule StartServer()
    {
        var module = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(module));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        return module;
    }

    private static RenderFragment Options(params string[] keys) => builder =>
    {
        foreach (var key in keys)
        {
            builder.OpenComponent<MdSelectOption>(0);
            builder.SetKey(key);
            builder.AddComponentParameter(1, nameof(MdSelectOption.Value), key);
            builder.AddComponentParameter(2, nameof(MdSelectOption.Label), key);
            builder.AddComponentParameter(3, nameof(MdSelectOption.Disabled), key == "b");
            if (key == "b")
            {
                builder.AddComponentParameter(4, nameof(MdSelectOption.Key), key);
                builder.AddComponentParameter(5, nameof(MdSelectOption.Icon), "label");
                builder.AddComponentParameter(6, nameof(MdSelectOption.IconColor), "red");
                builder.AddComponentParameter(7, nameof(MdSelectOption.SupportingText), "Secondary");
            }

            builder.CloseComponent();
        }
    };

    private static RenderFragment Option(string value, string? key) => builder =>
    {
        builder.OpenComponent<MdSelectOption>(0);
        builder.AddComponentParameter(1, nameof(MdSelectOption.Value), value);
        builder.AddComponentParameter(2, nameof(MdSelectOption.Label), value);
        builder.AddComponentParameter(3, nameof(MdSelectOption.Key), key);
        builder.CloseComponent();
    };

    private sealed class NestedPickers : ComponentBase
    {
        [Parameter] public bool OuterMultiSelect { get; set; }

        protected override void BuildRenderTree(RenderTreeBuilder builder) =>
            builder.AddContent(0, Picker(OuterMultiSelect, includeInner: true));

        private static RenderFragment Picker(bool multi, bool includeInner) => builder =>
        {
            var type = multi ? typeof(MdMultiSelect) : typeof(MdSelect<string>);
            builder.OpenComponent(0, type);
            builder.AddComponentParameter(1, "Label", multi ? "Multi" : "Single");
            builder.AddComponentParameter(2, "ChildContent", (RenderFragment)(children =>
            {
                children.AddContent(0, multi ? Option("multi-value", "multi-value") : Option("single-value", "single-alias"));
                if (includeInner)
                {
                    children.AddContent(1, Picker(!multi, includeInner: false));
                }
            }));
            builder.CloseComponent();
        };
    }

    private static object? ConnectionArgument(RecordingModule peer, int index) =>
        peer.Calls.Single(call => call.Identifier == "connect").Args[index];

    private static EditMessage NewEdit(RecordingModule peer, long sequence, string[] value, long revision = 0) =>
        new(Assert.IsType<string>(ConnectionArgument(peer, 0)), 0, revision, sequence, JsonSerializer.SerializeToElement(value));

    private static async Task<ToScriptMessage?> Receive(RecordingModule peer, ToDotNetMessage message)
    {
        var endpoint = Assert.IsType<DotNetObjectReference<JsControlChannel>>(ConnectionArgument(peer, 2)).Value;
        var reply = await endpoint.ReceiveAsync(ProtocolCodec.Serialize(message));
        return reply is null ? null : Parse(reply);
    }

    private static ToScriptMessage[] Sent(RecordingModule peer) => peer.Calls.Where(call => call.Identifier == "receive")
        .Select(call => Parse(Assert.IsType<JsonElement>(call.Args[2]).GetRawText())).ToArray();

    private static ToScriptMessage Parse(string text)
    {
        Assert.True(ProtocolCodec.TryParseToScript(text, out var parsed));
        return parsed;
    }

    private static string[] ReadValue(ValueMessage message) => message.Value.EnumerateArray().Select(key => key.GetString()!).ToArray();

    private sealed class Model
    {
        public string[] Selection { get; set; } = [];
    }
}
