using System.Diagnostics.CodeAnalysis;
using System.Linq.Expressions;
using System.Reflection;
using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Interop;
using Awc.Blazor.Prerendering;
using Awc.Blazor.Tests.Prerendering;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class MdColorPickerTests : BunitContext
{
    [Fact]
    public void StaticCatalogSnapshotShowsRecoverableLoadingWithoutInteractiveAttach()
    {
        var port = new CapturingPrerenderer(default(AwcPrerenderResult)!);
        Services.AddSingleton<IAwcPrerenderer>(port);
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));

        var picker = Render<MdColorPicker>(p => p.Add(x => x.Value, "#12AB3480"));
        picker.WaitForAssertion(() => Assert.Equal(new AwcUiStrings().Slow, picker.Find("[data-awc-catalog-status][role=status]").TextContent));
        Assert.Null(typeof(MdColorPicker).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Equal("awc-color-picker", Assert.IsType<AwcCatalogPrerenderRequest>(Assert.Single(port.Requests)).Tag);
        Assert.NotNull(picker.Find("awc-shell > awc-color-picker[data-awc-catalog-pending]"));
        Assert.False(picker.Find("awc-shell").HasAttribute("data-awc-attach"));
        Assert.DoesNotContain("#12AB3480", picker.Markup);
    }

    [Fact]
    public void InteractiveWebAssemblyIsRejected()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("WebAssembly", isInteractive: true));
        Assert.Contains("Interactive Server", Assert.Throws<InvalidOperationException>(() => Render<MdColorPicker>()).Message);
    }

    [Fact]
    public async Task InitialSelectionAndTypedPresetsDoNotWriteTheModel()
    {
        var peer = StartServer();
        var values = new List<string>();
        var picker = Render<MdColorPicker>(p => p
            .Add(x => x.Value, "#126a7080")
            .Add(x => x.ValueChanged, values.Add)
            .Add(x => x.Presets, new[] { "#126a7080", "#abcdefFF", "#ABCDEF" })
            .Add(x => x.AdditionalAttributes, new Dictionary<string, object>
            {
                ["VARIANT"] = "popover", ["open"] = true, ["value"] = "#000000",
                ["format"] = "rgb", ["presets"] = "#FF0000", ["awc-managed-value"] = "invalid",
            }));

        picker.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        var initial = Sent(peer).OfType<ValueMessage>().Single();
        Assert.Equal(0, initial.Revision);
        Assert.Equal("#126A7080", initial.Value.GetString());
        var presentation = Assert.Single(Sent(peer).OfType<SnapshotMessage>()).Presentation;
        Assert.Empty(presentation.GetProperty("attributes").EnumerateObject());
        Assert.Equal(new[] { "#126A7080", "#ABCDEF" }, presentation.GetProperty("properties")
            .GetProperty("presets").EnumerateArray().Select(preset => preset.GetString()));
        Assert.Equal("awc-color-picker", picker.Find("awc-shell").GetAttribute("data-awc-kind"));
        Assert.Empty(values);

        await Receive(peer, new NotificationMessage("mdInput", Json("""{"detail":{"value":"#010203"}}""")));
        Assert.Empty(values);
        Assert.Equal(OutcomeKind.Rejected,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "\"rgb(1,2,3)\"", 1))).Kind);
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "\"#010203\"", 2))).Kind);
        Assert.Equal(new[] { "#010203" }, values);
        picker.Render(p => p.Add(x => x.Value, "#010203"));
        picker.WaitForAssertion(() => Assert.Contains(Sent(peer).OfType<ValueMessage>(),
            value => value.Directive == ValueDirective.AckOnly && value.Sequence == 2));
    }

    [Fact]
    public async Task EqualResetAdvancesRevisionAndSupersedesAnEarlierEdit()
    {
        var peer = StartServer();
        var values = new List<string>();
        var picker = Render<MdColorPicker>(p => p.Add(x => x.Value, "#112233").Add(x => x.ValueChanged, values.Add));
        picker.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        await picker.Instance.ResetAsync("#112233FF");
        Assert.Empty(values);
        var reset = Sent(peer).OfType<ValueMessage>().Last();
        Assert.Equal(1, reset.Revision);
        Assert.Equal(ValueDirective.Apply, reset.Directive);
        Assert.Equal("#112233", reset.Value.GetString());
        Assert.Equal(OutcomeKind.Superseded,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "\"#FFFFFF\"", 1))).Kind);
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "\"#FF3300\"", 2, revision: 1))).Kind);
        Assert.Equal(new[] { "#FF3300" }, values);
    }

    [Fact]
    public async Task CommitUpdatesEditContextOnceAndNativeResetDoesNotWriteTheModel()
    {
        var peer = StartServer();
        var model = new Palette();
        var context = new EditContext(model);
        Expression<Func<string>> expression = () => model.Color;
        var changed = new List<FieldIdentifier>();
        context.OnFieldChanged += (_, args) => changed.Add(args.FieldIdentifier);
        var form = Render<EditForm>(p => p.Add(x => x.EditContext, context).Add(x => x.ChildContent, _ => builder =>
        {
            builder.OpenComponent<MdColorPicker>(0);
            builder.AddComponentParameter(1, nameof(MdColorPicker.Value), model.Color);
            builder.AddComponentParameter(2, nameof(MdColorPicker.ValueExpression), expression);
            builder.AddComponentParameter(3, nameof(MdColorPicker.ValueChanged),
                EventCallback.Factory.Create<string>(this, value => model.Color = value));
            builder.CloseComponent();
        }));
        form.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));

        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "\"#EEDDCC\"", 1))).Kind);
        Assert.Equal("#EEDDCC", model.Color);
        Assert.Equal(FieldIdentifier.Create(expression), Assert.Single(changed));
        Assert.Null(await Receive(peer, new NonEditMessage(NonEditSource.FormReset, Json("\"#123456\""))));
        Assert.Equal("#EEDDCC", model.Color);
        Assert.Single(changed);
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
        new(Assert.IsType<string>(peer.Calls[0].Args[0]), 0, revision, sequence, Json(value));

    private static async Task<ToScriptMessage?> Receive(RecordingModule peer, ToDotNetMessage message)
    {
        var endpoint = Assert.IsType<DotNetObjectReference<JsControlChannel>>(peer.Calls[0].Args[2]).Value;
        var reply = await endpoint.ReceiveAsync(ProtocolCodec.Serialize(message));
        return reply is null ? null : Parse(reply);
    }

    private static ToScriptMessage[] Sent(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive")
        .Select(call => Parse(Assert.IsType<JsonElement>(call.Args[2]).GetRawText())).ToArray();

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

    private sealed class Palette
    {
        public string Color { get; set; } = "#112233";
    }
}
