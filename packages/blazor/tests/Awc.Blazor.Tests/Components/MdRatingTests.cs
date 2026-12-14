using System.Diagnostics.CodeAnalysis;
using System.Linq.Expressions;
using System.Reflection;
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

public sealed class MdRatingTests : BunitContext
{
    [Fact]
    public async Task NullableRatingUsesNumericEditsAndKeepsLifecycleRepairsOutOfTheModel()
    {
        var peer = StartServer();
        var values = new List<double?>();
        var previews = new List<double?>();
        var field = Render<MdRating<double?>>(p => p
            .Add(x => x.Precision, 0.5)
            .Add(x => x.DefaultValue, 1)
            .Add(x => x.ValueChanged, values.Add)
            .Add(x => x.OnMdHover, (MdRatingHoverEventArgs e) => previews.Add(e.Value))
            .Add(x => x.AdditionalAttributes, new Dictionary<string, object>
            {
                ["name"] = "score",
                ["VaLuE"] = "7",
            }));

        field.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        Assert.Null(typeof(MdRating<double?>).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Equal("awc-rating", field.Find("awc-shell").GetAttribute("data-awc-kind"));
        Assert.Equal(JsonValueKind.Null, Sent(peer).OfType<ValueMessage>().Single().Value.ValueKind);
        var props = Assert.Single(Sent(peer).OfType<SnapshotMessage>()).Presentation.GetProperty("properties");
        Assert.False(props.TryGetProperty("value", out _));
        Assert.Equal("score", props.GetProperty("name").GetString());
        Assert.Equal(0.5, props.GetProperty("precision").GetDouble());

        await Receive(peer, new NotificationMessage("mdHover", Json("""{"detail":2.5}""")));
        await Receive(peer, new NotificationMessage("mdHover", Json("""{"detail":null}""")));
        Assert.Equal([2.5, null], previews);
        Assert.Empty(values);

        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "2.5", 1))).Kind);
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "1", 2))).Kind);
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "0", 3))).Kind);
        Assert.Equal([2.5, 1, 0], values);
        var beforeAck = Assert.IsType<ValueMessage>(
            await Receive(peer, new NonEditMessage(NonEditSource.StateRestore, Json("4"))));
        Assert.Equal(JsonValueKind.Null, beforeAck.Value.ValueKind);

        field.Render(p => p.Add(x => x.Value, 0d));
        field.WaitForAssertion(() => Assert.Contains(Sent(peer).OfType<ValueMessage>(),
            x => x.Directive == ValueDirective.AckOnly));
        foreach (var source in new[] { NonEditSource.FormReset, NonEditSource.StateRestore })
        {
            var repair = Assert.IsType<ValueMessage>(await Receive(peer, new NonEditMessage(source, Json("4"))));
            Assert.Equal(0d, repair.Value.GetDouble());
            Assert.Equal(0, repair.Revision);
        }

        Assert.Equal(3, values.Count);
        await field.Instance.ResetAsync(null);
        await field.Instance.ResetAsync(null);
        Assert.Equal([2.5, 1, 0, null], values);
        var reset = Sent(peer).OfType<ValueMessage>().Last();
        Assert.Equal(2, reset.Revision);
        Assert.Equal(JsonValueKind.Null, reset.Value.ValueKind);
        Assert.Equal(OutcomeKind.Superseded,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "2", 4))).Kind);
    }

    [Fact]
    public async Task IntegerRatingReportsParseErrorsAndRecoversOnSameValueEdit()
    {
        var peer = StartServer();
        var model = new Model { Score = 2 };
        var form = new EditContext(model);
        Expression<Func<int?>> expression = () => model.Score;
        var fieldId = FieldIdentifier.Create(expression);
        var host = Render<EditForm>(p => p.Add(x => x.EditContext, form).Add(x => x.ChildContent, _ => builder =>
        {
            builder.OpenComponent<MdRating<int?>>(0);
            builder.AddComponentParameter(1, nameof(MdRating<int?>.Value), model.Score);
            builder.AddComponentParameter(2, nameof(MdRating<int?>.ValueExpression), expression);
            builder.AddComponentParameter(3, nameof(MdRating<int?>.ValueChanged),
                EventCallback.Factory.Create<int?>(this, value => { model.Score = value; }));
            builder.AddComponentParameter(4, nameof(MdRating<int?>.Precision), 0.5);
            builder.CloseComponent();
        }));
        host.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));

        Assert.Equal(OutcomeKind.Rejected,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "2.5", 1))).Kind);
        Assert.Equal("The Score field is not valid.", Assert.Single(form.GetValidationMessages(fieldId)));
        Assert.Equal(2, model.Score);
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "2", 2))).Kind);
        Assert.Empty(form.GetValidationMessages(fieldId));
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "3", 3))).Kind);
        Assert.Equal(3, model.Score);
    }

    [Theory]
    [InlineData(0, 1, 0, "Max")]
    [InlineData(5, 0.25, 0, "Precision")]
    [InlineData(5, double.NaN, 0, "Precision")]
    [InlineData(5, 1, -1, "DefaultValue")]
    [InlineData(5, 1, 6, "DefaultValue")]
    public void InvalidConfigurationIsRejected(int max, double precision, double defaultValue, string parameter)
    {
        StartServer();
        var error = Assert.Throws<ArgumentOutOfRangeException>(() => Render<MdRating<double>>(p => p
            .Add(x => x.Max, max)
            .Add(x => x.Precision, precision)
            .Add(x => x.DefaultValue, defaultValue)));
        Assert.Equal(parameter, error.ParamName);
    }

    [Fact]
    public async Task FocusUsesCoreMethodAndResetRejectsAnOutOfBoundsValue()
    {
        var peer = StartServer();
        var field = Render<MdRating<int>>();
        var cancellation = Xunit.TestContext.Current.CancellationToken;
        var focus = field.Instance.FocusAsync(cancellation);
        field.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<MethodCallMessage>()));

        var call = Assert.Single(Sent(peer).OfType<MethodCallMessage>());
        Assert.Equal("focusRating", call.Name);
        Assert.Equal(0, call.Args.GetArrayLength());
        await Receive(peer, new MethodResultMessage(call.CorrelationId, MethodResultStatus.Ok, Json("null")));
        await focus.WaitAsync(TimeSpan.FromSeconds(10), cancellation);

        await Assert.ThrowsAsync<ArgumentOutOfRangeException>(() => field.Instance.ResetAsync(6));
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

    private static EditMessage Edit(RecordingModule peer, string value, long sequence) =>
        new(Assert.IsType<string>(peer.Calls[0].Args[0]), 0, 0, sequence, Json(value));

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
