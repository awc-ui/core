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
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class MdSwitchTests : BunitContext
{
    [Fact]
    public async Task SwitchAdmitsBooleanCommitBeforeEditFormSubmitAndRepairsToTheAcknowledgedValue()
    {
        var peer = Configure(new RendererInfo("Server", isInteractive: true));
        var model = new Model();
        var context = new EditContext(model);
        Expression<Func<bool>> expression = () => model.Enabled;
        var fieldId = FieldIdentifier.Create(expression);
        var changes = new List<FieldIdentifier>();
        context.OnFieldChanged += (_, args) => changes.Add(args.FieldIdentifier);
        var form = Render<EditForm>(p => p.Add(x => x.EditContext, context).Add(x => x.ChildContent, _ => builder =>
        {
            builder.OpenComponent<MdSwitch>(0);
            builder.AddComponentParameter(1, nameof(MdSwitch.Value), model.Enabled);
            builder.AddComponentParameter(2, nameof(MdSwitch.ValueExpression), expression);
            builder.AddComponentParameter(3, nameof(MdSwitch.ValueChanged),
                EventCallback.Factory.Create<bool>(this, value => model.Enabled = value));
            builder.AddComponentParameter(4, nameof(MdSwitch.Required), true);
            builder.AddComponentParameter(5, nameof(MdSwitch.SubmissionValue), "weekly");
            builder.AddComponentParameter(6, nameof(MdSwitch.AdditionalAttributes), new Dictionary<string, object>
            {
                ["aria-label"] = "Send updates",
            });
            builder.CloseComponent();
        }));
        var field = form.FindComponent<MdSwitch>();
        field.WaitForAssertion(() => Assert.Equal(2, Sent(peer).Length));
        var presentation = Assert.Single(Sent(peer).OfType<SnapshotMessage>()).Presentation;
        var properties = presentation.GetProperty("properties");
        Assert.Null(typeof(MdSwitch).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Equal("awc-switch", field.Find("awc-shell").GetAttribute("data-awc-kind"));
        Assert.Equal("Send updates", presentation.GetProperty("attributes").GetProperty("aria-label").GetString());
        Assert.Equal("model.Enabled", properties.GetProperty("name").GetString());
        Assert.True(properties.GetProperty("required").GetBoolean());
        Assert.Equal("weekly", properties.GetProperty("value").GetString());
        Assert.False(properties.TryGetProperty("selected", out _));
        Assert.False(properties.TryGetProperty("checked", out _));
        Assert.False(Assert.Single(Sent(peer).OfType<ValueMessage>()).Value.GetBoolean());

        var released = new TaskCompletionSource<SubmitDecisionMessage>(TaskCreationOptions.RunContinuationsAsynchronously);
        var acknowledged = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        // Outbound protocol messages can complete without rendering the test component.
        peer.Fail = identifier =>
        {
            if (identifier == "receive" && peer.Calls[^1].Args[2] is JsonElement payload)
            {
                switch (Parse(payload.GetRawText()))
                {
                    case SubmitDecisionMessage decision:
                        released.TrySetResult(decision);
                        break;
                    case ValueMessage { Directive: ValueDirective.AckOnly }:
                        acknowledged.TrySetResult();
                        break;
                }
            }

            return null;
        };
        var attempt = new SubmitRequestedMessage("submit", After: new SubmitWatermark(0, 0, 1));
        Assert.Null(await Receive(peer, attempt));
        Assert.Empty(Sent(peer).OfType<SubmitDecisionMessage>());

        var id = Assert.IsType<string>(peer.Calls[0].Args[0]);
        Assert.Null(await Receive(peer, new EditMessage(id, 0, 0, 1, Json("\"true\""))));
        Assert.False(model.Enabled);
        Assert.Equal(OutcomeKind.Accepted, Assert.IsType<OutcomeMessage>(
            await Receive(peer, new EditMessage(id, 0, 0, 1, Json("true")))).Kind);
        var releasePacket = await released.Task.WaitAsync(TimeSpan.FromSeconds(5), Xunit.TestContext.Current.CancellationToken);
        Assert.Equal("submit", releasePacket.FormKey);
        Assert.Equal(SubmitDecision.Release, releasePacket.Decision);
        Assert.True(model.Enabled);
        Assert.Equal(fieldId, Assert.Single(changes));

        field.Render(p => p.Add(x => x.Value, true));
        await acknowledged.Task.WaitAsync(TimeSpan.FromSeconds(5), Xunit.TestContext.Current.CancellationToken);
        foreach (var source in new[] { NonEditSource.FormReset, NonEditSource.StateRestore })
        {
            var repair = Assert.IsType<ValueMessage>(await Receive(peer, new NonEditMessage(source, Json("false"))));
            Assert.Equal(ValueDirective.Apply, repair.Directive);
            Assert.Equal(0, repair.Revision);
            Assert.True(repair.Value.GetBoolean());
        }

        Assert.True(model.Enabled);
        Assert.Single(changes);
    }

    [Fact]
    public void InactiveRenderIsAnUnattachedShell()
    {
        var peer = Configure(new RendererInfo("Static", isInteractive: false));
        var field = Render<MdSwitch>();
        Assert.False(field.Find("awc-shell").HasAttribute("data-awc-attach"));
        Assert.Empty(peer.Calls);
    }

    [Fact]
    public void ActiveWebAssemblyIsRejected()
    {
        Configure(new RendererInfo("WebAssembly", isInteractive: true));
        Assert.Throws<InvalidOperationException>(() => Render<MdSwitch>());
    }

    private RecordingModule Configure(RendererInfo renderer)
    {
        var module = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(module));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(renderer);
        return module;
    }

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
        public bool Enabled { get; set; }
    }
}
