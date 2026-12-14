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

public sealed class MdSliderTests : BunitContext
{
    [Fact]
    public void StaticCatalogSnapshotShowsRecoverableLoadingWithoutInteractiveAttach()
    {
        var port = new CapturingPrerenderer(default(AwcPrerenderResult)!);
        Services.AddSingleton<IAwcPrerenderer>(port);
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));

        var field = Render<MdSlider<double>>(p => p.Add(x => x.Value, 42.125).Add(x => x.Step, 0.125));

        Assert.Null(typeof(MdSlider<double>).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Equal("awc-slider", Assert.IsType<AwcCatalogPrerenderRequest>(Assert.Single(port.Requests)).Tag);
        field.WaitForAssertion(() => Assert.Equal(new AwcUiStrings().Slow, field.Find("[data-awc-catalog-status][role=status]").TextContent));
        var shell = field.Find("awc-shell");
        Assert.NotNull(shell.QuerySelector("awc-slider[data-awc-catalog-pending]"));
        Assert.Equal("awc-slider", shell.GetAttribute("data-awc-kind"));
        Assert.False(shell.HasAttribute("data-awc-attach"));
        Assert.DoesNotContain("42.125", field.Markup);
    }

    [Fact]
    public void InteractiveWebAssemblyIsRejected()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("WebAssembly", isInteractive: true));

        var error = Assert.Throws<InvalidOperationException>(() => Render<MdSlider<int>>());
        Assert.Contains("Interactive Server", error.Message);
    }

    [Fact]
    public async Task DraftsDoNotWriteTheModelAndNumericCommitsCanBeAcknowledged()
    {
        var peer = StartServer();
        var values = new List<double?>();
        var drafts = new List<double>();
        var field = Render<MdSlider<double?>>(p => p
            // The assigned mode alone does not determine whether this child prerendered.
            .SetAssignedRenderMode(new InteractiveServerRenderMode())
            .Add(x => x.Min, -5)
            .Add(x => x.Max, 5)
            .Add(x => x.Step, 0.25)
            .Add(x => x.ValueChanged, values.Add)
            .Add(x => x.OnMdInput, (MdSliderInputEventArgs e) => drafts.Add(e.Value))
            .Add(x => x.AdditionalAttributes, new Dictionary<string, object>
            {
                ["name"] = "amount",
                ["VaLuE"] = "3",
                ["RaNgE"] = true,
                ["controlled"] = true,
                ["value-end"] = "5",
            }));

        field.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        Assert.Equal("awc-slider", field.Find("awc-shell").GetAttribute("data-awc-kind"));
        Assert.Equal(JsonValueKind.Null, Sent(peer).OfType<ValueMessage>().Single().Value.ValueKind);
        var presentation = Assert.Single(Sent(peer).OfType<SnapshotMessage>()).Presentation;
        var props = presentation.GetProperty("properties");
        Assert.False(props.TryGetProperty("value", out _));
        Assert.False(props.TryGetProperty("range", out _));
        Assert.Equal("amount", props.GetProperty("name").GetString());
        Assert.Equal(0.25, props.GetProperty("step").GetDouble());
        Assert.Empty(presentation.GetProperty("attributes").EnumerateObject());

        await Receive(peer, new NotificationMessage("mdInput", Json("""{"detail":{"value":-1.25}}""")));
        await Receive(peer, new NotificationMessage("mdInput", Json("""{"detail":{"value":0}}""")));
        await Receive(peer, new NotificationMessage("mdInput", Json("""{"detail":{"value":90}}""")));
        await Receive(peer, new NotificationMessage("mdInput", Json("""{"detail":"0"}""")));
        Assert.Equal([-1.25, 0], drafts);
        Assert.Empty(values);
        Assert.Null(field.Instance.Value);

        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "0", 1))).Kind);
        Assert.Equal([0d], values);
        field.Render(p => p.Add(x => x.Value, 0d));
        field.WaitForAssertion(() => Assert.Contains(Sent(peer).OfType<ValueMessage>(),
            x => x.Directive == ValueDirective.AckOnly && x.Sequence == 1));

        field.Render(p => p.Add(x => x.ValueIndicator, true));
        field.WaitForAssertion(() => Assert.Equal(2, Sent(peer).OfType<SnapshotMessage>().Count()));
        Assert.Single(Sent(peer).OfType<ValueMessage>(), x => x.Directive == ValueDirective.Apply);
    }

    [Fact]
    public async Task ExplicitResetAdvancesRevisionAndNativeLifecycleOnlyRepairs()
    {
        var peer = StartServer();
        var values = new List<double?>();
        var field = Render<MdSlider<double?>>(p => p
            .Add(x => x.Value, 25d)
            .Add(x => x.ValueChanged, values.Add));
        field.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));

        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "40", 1))).Kind);
        foreach (var source in new[] { NonEditSource.FormReset, NonEditSource.StateRestore })
        {
            var repair = Assert.IsType<ValueMessage>(await Receive(peer, new NonEditMessage(source, Json("90"))));
            Assert.Equal(25d, repair.Value.GetDouble());
            Assert.Equal(0, repair.Revision);
        }

        Assert.Equal([40d], values);
        await field.Instance.ResetAsync(12d);
        await field.Instance.ResetAsync(12d);
        await field.Instance.ResetAsync(null);
        Assert.Equal([40d, 12d, null], values);
        var reset = Sent(peer).OfType<ValueMessage>().Last();
        Assert.Equal(3, reset.Revision);
        Assert.Equal(JsonValueKind.Null, reset.Value.ValueKind);
        Assert.Equal(OutcomeKind.Superseded,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "99", 2))).Kind);
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "0", 3, revision: 3))).Kind);
        Assert.Equal([40d, 12d, null, 0d], values);
    }

    [Fact]
    public async Task IntegerCommitValidationClearsOnLifecycleRepairAndOnValidEdit()
    {
        var peer = StartServer();
        var model = new Model { Score = 2 };
        var form = new EditContext(model);
        Expression<Func<int?>> expression = () => model.Score;
        var fieldId = FieldIdentifier.Create(expression);
        var host = Render<EditForm>(p => p.Add(x => x.EditContext, form).Add(x => x.ChildContent, _ => builder =>
        {
            builder.OpenComponent<MdSlider<int?>>(0);
            builder.AddComponentParameter(1, nameof(MdSlider<int?>.Value), model.Score);
            builder.AddComponentParameter(2, nameof(MdSlider<int?>.ValueExpression), expression);
            builder.AddComponentParameter(3, nameof(MdSlider<int?>.ValueChanged),
                EventCallback.Factory.Create<int?>(this, value => { model.Score = value; }));
            builder.AddComponentParameter(4, nameof(MdSlider<int?>.Step), 0.5);
            builder.CloseComponent();
        }));
        host.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));

        Assert.Equal(OutcomeKind.Rejected,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "2.5", 1))).Kind);
        Assert.Equal("The Score field is not valid.", Assert.Single(form.GetValidationMessages(fieldId)));
        Assert.Equal(2, model.Score);
        var repair = Assert.IsType<ValueMessage>(
            await Receive(peer, new NonEditMessage(NonEditSource.FormReset, Json("0"))));
        Assert.Equal(2, repair.Value.GetInt32());
        Assert.Empty(form.GetValidationMessages(fieldId));

        Assert.Equal(OutcomeKind.Rejected,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "null", 2))).Kind);
        Assert.Equal(OutcomeKind.Rejected,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "101", 3))).Kind);
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "3", 4))).Kind);
        Assert.Empty(form.GetValidationMessages(fieldId));
        Assert.Equal(3, model.Score);
    }

    [Theory]
    [InlineData(double.NaN, 5, 1, "Min")]
    [InlineData(0, -1, 1, "Max")]
    [InlineData(0, double.PositiveInfinity, 1, "Max")]
    [InlineData(0, 5, 0, "Step")]
    public void InvalidConfigurationIsRejected(double min, double max, double step, string parameter)
    {
        StartServer();
        var error = Assert.Throws<ArgumentOutOfRangeException>(() => Render<MdSlider<int>>(p => p
            .Add(x => x.Min, min)
            .Add(x => x.Max, max)
            .Add(x => x.Step, step)));
        Assert.Equal(parameter, error.ParamName);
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

    private sealed class Model
    {
        public int? Score { get; set; }
    }
}
