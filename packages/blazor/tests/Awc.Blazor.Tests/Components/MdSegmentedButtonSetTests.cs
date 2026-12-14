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

public sealed class MdSegmentedButtonSetTests : BunitContext
{
    [Fact]
    public void PublishesOnlyTheShellAndOrderedRegistrationsAsChildrenChange()
    {
        var peer = StartServer();
        string[] model = ["missing", "b", "a"];
        var changes = new List<string[]>();
        var set = Render<MdSegmentedButtonSet>(p => p.Add(x => x.Value, model)
            .Add(x => x.ValueChanged, changes.Add).Add(x => x.Multiselect, true).Add(x => x.Density, -2)
            .AddUnmatched("aria-label", "Options")
            .Add(x => x.ChildContent, Segments("a", "b")));
        Assert.Single(set.FindAll("awc-shell"));
        Assert.Empty(set.FindAll("awc-segmented-button"));
        set.WaitForAssertion(() => Assert.Equal(2, Sent(peer).Length));

        var snapshot = Assert.Single(Sent(peer).OfType<SnapshotMessage>());
        var properties = snapshot.Presentation.GetProperty("properties");
        Assert.True(properties.GetProperty("multiselect").GetBoolean());
        Assert.Equal(-2, properties.GetProperty("density").GetInt32());
        Assert.Equal("Options", snapshot.Presentation.GetProperty("attributes").GetProperty("aria-label").GetString());
        var children = Assert.IsAssignableFrom<IReadOnlyList<ChildEntry>>(snapshot.Children);
        Assert.Equal(["a", "b"], children.Select(child => child.Key));
        Assert.True(JsonElement.DeepEquals(children[1].Data, JsonSerializer.SerializeToElement(new
        {
            label = "", ariaLabel = "Bravo", icon = "star", disabled = true, softDisabled = true,
            noCheckmark = true, ripple = false, density = -1,
        })));
        Assert.Equal(["missing", "b", "a"], ReadValue(Assert.Single(Sent(peer).OfType<ValueMessage>())));
        Assert.Same(model, set.Instance.Value);

        set.Render(p => p.Add(x => x.ChildContent, Segments("b", "c", "a")));
        set.WaitForAssertion(() => Assert.Equal(["b", "c", "a"], Sent(peer).OfType<SnapshotMessage>()
            .Last().Children!.Select(child => child.Key)));
        set.Render(p => p.Add(x => x.ChildContent, Segments("c", "a")));
        set.WaitForAssertion(() => Assert.Equal(["c", "a"], Sent(peer).OfType<SnapshotMessage>()
            .Last().Children!.Select(child => child.Key)));
        Assert.Single(Sent(peer).OfType<ValueMessage>());
        Assert.Empty(changes);
        Assert.Equal(["missing", "b", "a"], model);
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
                builder.OpenComponent<MdSegmentedButtonSet>(0);
                builder.AddComponentParameter(1, nameof(MdSegmentedButtonSet.Value), model.Selection);
                builder.AddComponentParameter(2, nameof(MdSegmentedButtonSet.ValueExpression),
                    (System.Linq.Expressions.Expression<Func<string[]>>)(() => model.Selection));
                builder.AddComponentParameter(3, nameof(MdSegmentedButtonSet.ValueChanged),
                    EventCallback.Factory.Create<string[]>(this, value =>
                    {
                        model.Selection = [.. value];
                        value[0] = "mutated callback array";
                        return callback.Task;
                    }));
                builder.AddComponentParameter(4, nameof(MdSegmentedButtonSet.ChildContent), Segments("a", "b"));
                builder.CloseComponent();
            }));
        component.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        var set = component.FindComponent<MdSegmentedButtonSet>();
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
        var set = Render<MdSegmentedButtonSet>(p => p.Add(x => x.Value, model)
            .Add(x => x.ValueChanged, changes.Add).Add(x => x.ChildContent, Segments("a", "b")));
        set.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        set.Render(p => p.Add(x => x.Value, new[] { "a", "outside" }));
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
        var set = Render<MdSegmentedButtonSet>(p => p.Add(x => x.Value, first.Selection)
            .Add(x => x.ValueExpression, () => first.Selection)
            .Add(x => x.ValueChanged, value => { first.Selection = value; })
            .Add(x => x.ChildContent, Segments("a", "b")));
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
        var set = Render<MdSegmentedButtonSet>();
        set.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        Assert.Throws<ArgumentException>("value", () => { _ = set.Instance.ResetAsync(value); });
        Assert.Throws<ArgumentException>("Value", () => set.Render(p => p.Add(x => x.Value, value)));
        Assert.Single(Sent(peer).OfType<ValueMessage>());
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

    private static RenderFragment Segments(params string[] keys) => builder =>
    {
        foreach (var key in keys)
        {
            builder.OpenComponent<MdSegmentedButton>(0);
            builder.SetKey(key);
            builder.AddComponentParameter(1, nameof(MdSegmentedButton.Value), key);
            if (key == "b")
            {
                builder.AddComponentParameter(2, nameof(MdSegmentedButton.AriaLabel), "Bravo");
                builder.AddComponentParameter(3, nameof(MdSegmentedButton.Icon), "star");
                builder.AddComponentParameter(4, nameof(MdSegmentedButton.Disabled), true);
                builder.AddComponentParameter(5, nameof(MdSegmentedButton.SoftDisabled), true);
                builder.AddComponentParameter(6, nameof(MdSegmentedButton.NoCheckmark), true);
                builder.AddComponentParameter(7, nameof(MdSegmentedButton.Ripple), false);
                builder.AddComponentParameter(8, nameof(MdSegmentedButton.Density), -1);
            }
            else
            {
                builder.AddComponentParameter(9, nameof(MdSegmentedButton.Label), key);
            }

            builder.CloseComponent();
        }
    };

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
