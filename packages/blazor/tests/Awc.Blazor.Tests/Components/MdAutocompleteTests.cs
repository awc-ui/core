using System.Diagnostics.CodeAnalysis;
using System.Linq.Expressions;
using System.Reflection;
using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Prerendering;
using Awc.Blazor.Tests.Interop;
using Awc.Blazor.Tests.Prerendering;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class MdAutocompleteTests : BunitContext
{
    [Fact]
    public void StaticCatalogSnapshotShowsRecoverableLoadingWithoutInteractiveAttach()
    {
        var port = new CapturingPrerenderer(default(AwcPrerenderResult)!);
        Services.AddSingleton<IAwcPrerenderer>(port);
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));

        var field = Render<MdAutocomplete>();

        Assert.Equal(typeof(MdInputBase<string>), field.Instance.GetType().BaseType);
        field.WaitForAssertion(() => Assert.Equal(new AwcUiStrings().Slow, field.Find("[data-awc-catalog-status][role=status]").TextContent));
        Assert.Null(typeof(MdAutocomplete).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Equal("awc-autocomplete", Assert.IsType<AwcCatalogPrerenderRequest>(Assert.Single(port.Requests)).Tag);
        Assert.NotNull(field.Find("awc-shell > awc-autocomplete[data-awc-catalog-pending]"));
        Assert.Equal("awc-autocomplete", field.Find("awc-shell").GetAttribute("data-awc-kind"));
    }

    [Fact]
    public async Task InitialSnapshotCarriesOrderedOptionsAndQueryNotificationsDoNotCommit()
    {
        var peer = StartServer();
        var modelChanges = new List<string>();
        var committed = new List<string>();
        var queries = new List<string>();
        var commands = new List<string>();
        var field = Render<MdAutocomplete>(p => p
            .Add(x => x.Label, "City")
            .Add(x => x.SupportingText, "Choose a city")
            .Add(x => x.Variant, MdAutocompleteVariant.Outlined)
            .Add(x => x.FreeSolo, true)
            .Add(x => x.SoftDisabled, true)
            .Add(x => x.Options,
            [
                new("bos") { Key = "east", Label = "Boston", Disabled = true, Icon = "place", IconColor = "red", SupportingText = "MA" },
                new("sea") { Label = "Seattle" },
            ])
            .Add(x => x.ValueChanged, modelChanges.Add)
            .Add(x => x.OnMdChange, (MdAutocompleteChangeEventArgs args) => committed.Add(args.Value))
            .Add(x => x.OnMdInput, (MdAutocompleteInputEventArgs args) => queries.Add(args.Value))
            .Add(x => x.OnMdOpen, (MdAutocompleteOpenEventArgs _) => commands.Add("open"))
            .Add(x => x.OnMdClose, (MdAutocompleteCloseEventArgs _) => commands.Add("close"))
            .Add(x => x.OnMdClear, (MdAutocompleteClearEventArgs _) => commands.Add("clear")));
        field.WaitForAssertion(() => Assert.True(Sent(peer).Length >= 2));

        Assert.Equal("awc-autocomplete", field.Find("awc-shell").GetAttribute("data-awc-kind"));
        var snapshot = Assert.IsType<SnapshotMessage>(Sent(peer)[0]);
        Assert.Equal(["east", "sea"], snapshot.Children!.Select(option => option.Key));
        var option = snapshot.Children![0].Data;
        Assert.True(JsonElement.DeepEquals(option,
            Json("""{"value":"bos","label":"Boston","disabled":true,"icon":"place","iconColor":"red","supportingText":"MA"}""")));
        var properties = snapshot.Presentation.GetProperty("properties");
        Assert.Equal("City", properties.GetProperty("label").GetString());
        Assert.Equal("Choose a city", properties.GetProperty("supportingText").GetString());
        Assert.Equal("outlined", properties.GetProperty("variant").GetString());
        Assert.True(properties.GetProperty("freeSolo").GetBoolean());
        Assert.True(properties.GetProperty("softDisabled").GetBoolean());
        Assert.True(properties.GetProperty("clearable").GetBoolean());
        Assert.False(properties.TryGetProperty("value", out _));
        Assert.False(properties.TryGetProperty("options", out _));
        Assert.Equal("", Assert.IsType<ValueMessage>(Sent(peer)[1]).Value.GetString());

        field.Render(p => p.Add(x => x.SoftDisabled, false));
        Assert.Null(await Receive(peer, new NotificationMessage("mdInput", Json("""{"detail":"Por"}"""))));
        Assert.Equal(["Por"], queries);
        Assert.Empty(modelChanges);
        Assert.Empty(committed);
        Assert.Equal("", field.Instance.Value);

        var edit = Edit(peer, "Portland", sequence: 1);
        Assert.Equal(OutcomeKind.Accepted, Assert.IsType<OutcomeMessage>(await Receive(peer, edit)).Kind);
        Assert.Equal(OutcomeKind.Superseded, Assert.IsType<OutcomeMessage>(await Receive(peer, edit)).Kind);
        Assert.Equal(["Portland"], committed);
        Assert.Equal(["Portland"], modelChanges);
        foreach (var name in new[] { "mdOpen", "mdClose", "mdClear" })
        {
            Assert.Null(await Receive(peer, new CommandMessage(name, Json("{}"))));
        }

        Assert.Equal(["open", "close", "clear"], commands);
        Assert.Equal("Portland", field.Instance.Value);
        Assert.Equal(OutcomeKind.Rejected,
            Assert.IsType<OutcomeMessage>(await Receive(peer, edit with { Sequence = 2, Value = Json("[\"bos\"]") })).Kind);
        Assert.Equal(["Portland"], modelChanges);
    }

    [Fact]
    public async Task SameValueResetSendsNewRevisionAndSupersedesOldEdits()
    {
        var peer = StartServer();
        var modelChanges = new List<string>();
        var field = Render<MdAutocomplete>(p => p
            .Add(x => x.Value, "bos")
            .Add(x => x.ValueChanged, modelChanges.Add));
        field.WaitForAssertion(() => Assert.True(Sent(peer).Length >= 2));

        await field.Instance.ResetAsync("bos");
        var reset = Sent(peer).OfType<ValueMessage>().Last();
        Assert.Equal((0L, 1L, ValueDirective.Apply, "bos"), (reset.Generation, reset.Revision, reset.Directive, reset.Value.GetString()));
        Assert.Empty(modelChanges);
        Assert.Equal(OutcomeKind.Superseded,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "sea", sequence: 1))).Kind);

        var reconcile = Assert.IsType<ValueMessage>(await Receive(peer,
            new NonEditMessage(NonEditSource.FormReset, Json("\"\""))));
        Assert.Equal((1L, "bos"), (reconcile.Revision, reconcile.Value.GetString()));
        Assert.Empty(modelChanges);
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "sea", sequence: 2, revision: 1))).Kind);
        Assert.Equal(["sea"], modelChanges);
    }

    [Fact]
    public async Task EditFormUsesCommittedSelectionForRequiredAndAppliesCustomValidity()
    {
        var peer = StartServer();
        var model = new Model();
        var form = new EditContext(model);
        Expression<Func<string>> expression = () => model.City;
        var fieldId = FieldIdentifier.Create(expression);
        var fieldChanges = new List<FieldIdentifier>();
        var validity = new List<MdAutocompleteValidityChangeEventArgs>();
        form.OnFieldChanged += (_, args) => fieldChanges.Add(args.FieldIdentifier);
        var host = Render<EditForm>(p => p.Add(x => x.EditContext, form).Add(x => x.ChildContent, _ => builder =>
        {
            builder.OpenComponent<MdAutocomplete>(0);
            builder.AddComponentParameter(1, nameof(MdAutocomplete.Value), model.City);
            builder.AddComponentParameter(2, nameof(MdAutocomplete.ValueExpression), expression);
            builder.AddComponentParameter(3, nameof(MdAutocomplete.ValueChanged),
                EventCallback.Factory.Create<string>(this, value => { model.City = value; }));
            builder.AddComponentParameter(4, nameof(MdAutocomplete.Required), true);
            builder.AddComponentParameter(5, nameof(MdAutocomplete.ValueMissingLabel), "Choose a city.");
            builder.AddComponentParameter(6, nameof(MdAutocomplete.OnMdValidityChange),
                EventCallback.Factory.Create<MdAutocompleteValidityChangeEventArgs>(this, validity.Add));
            builder.CloseComponent();
        }));
        var field = host.FindComponent<MdAutocomplete>();
        field.WaitForAssertion(() => Assert.True(Sent(peer).Length >= 2));
        var properties = Properties(peer);
        Assert.Equal("model.City", properties.GetProperty("name").GetString());
        Assert.True(properties.GetProperty("required").GetBoolean());
        Assert.True(properties.GetProperty("error").GetBoolean());
        Assert.Equal("Choose a city.", properties.GetProperty("errorText").GetString());
        Assert.Equal(["Choose a city."], form.GetValidationMessages(fieldId));

        await Receive(peer, new NotificationMessage("mdInput", Json("""{"detail":"Boston"}""")));
        Assert.Equal(["Choose a city."], form.GetValidationMessages(fieldId));
        Assert.Empty(fieldChanges);
        Assert.Equal(OutcomeKind.Accepted, Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "bos", sequence: 1))).Kind);
        Assert.Equal("bos", model.City);
        Assert.Equal(fieldId, Assert.Single(fieldChanges));
        Assert.Empty(form.GetValidationMessages(fieldId));

        await Receive(peer, new SubmitRequestedMessage("1", After: new SubmitWatermark(0, 0, 1)));
        field.WaitForAssertion(() => Assert.Contains(Sent(peer).OfType<SubmitDecisionMessage>(), x => x.Decision == SubmitDecision.Release));

        await Receive(peer, new NotificationMessage("mdValidityChange",
            Json("""{"detail":{"valid":false,"validationMessage":"Unavailable today.","flags":{"customError":true}}}""")));
        Assert.Equal(["Unavailable today."], form.GetValidationMessages(fieldId));
        Assert.True(Assert.Single(validity).Flags["customError"]);
        field.WaitForAssertion(() => Assert.Equal("Unavailable today.", Properties(peer).GetProperty("errorText").GetString()));

        await Receive(peer, new NotificationMessage("mdValidityChange",
            Json("""{"detail":{"valid":true,"validationMessage":"","flags":{}}}""")));
        Assert.True(validity[^1].Valid);
        Assert.Empty(form.GetValidationMessages(fieldId));
        field.WaitForAssertion(() => Assert.False(Properties(peer).GetProperty("error").GetBoolean()));
    }

    [Fact]
    public async Task ManagedMethodsUseNativeNamesAndTypedResults()
    {
        var peer = StartServer();
        var field = Render<MdAutocomplete>();
        var cancellation = Xunit.TestContext.Current.CancellationToken;
        var calls = new Dictionary<string, Task>
        {
            ["focusInput"] = field.Instance.FocusAsync(cancellation),
            ["showMenu"] = field.Instance.ShowAsync(cancellation),
            ["closeMenu"] = field.Instance.CloseAsync(cancellation),
            ["setCustomValidity"] = field.Instance.SetCustomValidityAsync("Choose a city.", cancellation),
        };
        var check = field.Instance.CheckValidityAsync(cancellation);
        var report = field.Instance.ReportValidityAsync(cancellation);
        calls.Add("checkValidity", check);
        calls.Add("reportValidity", report);
        field.WaitForAssertion(() => Assert.Equal(calls.Count, Sent(peer).OfType<MethodCallMessage>().Count()));

        foreach (var call in Sent(peer).OfType<MethodCallMessage>().Reverse())
        {
            Assert.Contains(call.Name, calls.Keys);
            if (call.Name == "setCustomValidity")
            {
                Assert.Equal("Choose a city.", Assert.Single(call.Args.EnumerateArray()).GetString());
            }
            else
            {
                Assert.Equal(0, call.Args.GetArrayLength());
            }

            var reply = call.Name switch
            {
                "checkValidity" => "true",
                "reportValidity" => "false",
                _ => "null",
            };
            await Receive(peer, new MethodResultMessage(call.CorrelationId, MethodResultStatus.Ok, Json(reply)));
        }

        await Task.WhenAll(calls.Values).WaitAsync(TimeSpan.FromSeconds(10), cancellation);
        Assert.True(await check);
        Assert.False(await report);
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

    private static EditMessage Edit(RecordingModule peer, string value, long sequence, long revision = 0) =>
        new(Assert.IsType<string>(peer.Calls[0].Args[0]), 0, revision, sequence, JsonSerializer.SerializeToElement(value));

    private static async Task<ToScriptMessage?> Receive(RecordingModule peer, ToDotNetMessage message)
    {
        var endpoint = Assert.IsType<DotNetObjectReference<JsControlChannel>>(peer.Calls[0].Args[2]).Value;
        var reply = await endpoint.ReceiveAsync(ProtocolCodec.Serialize(message));
        return reply is null ? null : Parse(reply);
    }

    private static ToScriptMessage[] Sent(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive")
        .Select(call => Parse(Assert.IsType<JsonElement>(call.Args[2]).GetRawText())).ToArray();

    private static JsonElement Properties(RecordingModule peer) =>
        Sent(peer).OfType<SnapshotMessage>().Last().Presentation.GetProperty("properties");

    private static ToScriptMessage Parse(string text)
    {
        Assert.True(ProtocolCodec.TryParseToScript(text, out var message));
        return message;
    }

    private static JsonElement Json(string text)
    {
        using var document = JsonDocument.Parse(text);
        return document.RootElement.Clone();
    }

    private sealed class Model
    {
        public string City { get; set; } = "";
    }
}
