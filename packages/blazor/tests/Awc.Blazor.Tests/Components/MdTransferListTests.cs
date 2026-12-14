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

public sealed class MdTransferListTests : BunitContext
{
    private static readonly MdTransferListItem Alpha = new("alpha", "Alpha");
    private static readonly MdTransferListItem Beta = new("beta", "Beta", "Description");
    private static readonly MdTransferListItem Locked = new("locked", "Locked", Disabled: true);

    [Fact]
    public async Task EditFormWaitsForOneAtomicTargetSequenceAndProjectsItemsAsCoreJson()
    {
        var peer = ConfigureServer();
        var model = new Roster { Target = ["beta"] };
        var context = new EditContext(model);
        Expression<Func<string[]>> expression = () => model.Target;
        var fieldId = FieldIdentifier.Create(expression);
        var changes = new List<FieldIdentifier>();
        context.OnFieldChanged += (_, args) => changes.Add(args.FieldIdentifier);
        var form = Render<EditForm>(p => p.Add(x => x.EditContext, context).Add(x => x.ChildContent, _ => builder =>
        {
            builder.OpenComponent<MdTransferList>(0);
            builder.AddComponentParameter(1, nameof(MdTransferList.Value), model.Target);
            builder.AddComponentParameter(2, nameof(MdTransferList.ValueExpression), expression);
            builder.AddComponentParameter(3, nameof(MdTransferList.ValueChanged),
                EventCallback.Factory.Create<string[]>(this, value => model.Target = value));
            builder.AddComponentParameter(4, nameof(MdTransferList.Items), new[] { Alpha, Beta, Locked });
            builder.CloseComponent();
        }));
        var field = form.FindComponent<MdTransferList>();
        field.WaitForAssertion(() => Assert.Equal(2, Sent(peer).Length));
        Assert.Null(typeof(MdTransferList).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Equal("awc-transfer-list", field.Find("awc-shell").GetAttribute("data-awc-kind"));
        var props = Assert.Single(Sent(peer).OfType<SnapshotMessage>()).Presentation.GetProperty("properties");
        Assert.False(props.TryGetProperty("value", out _));
        var items = Json(props.GetProperty("items").GetString()!);
        Assert.Equal("Description", items[1].GetProperty("description").GetString());
        Assert.True(items[2].GetProperty("disabled").GetBoolean());

        var released = new TaskCompletionSource<SubmitDecisionMessage>(TaskCreationOptions.RunContinuationsAsynchronously);
        // Delivery through interop does not cause a render.
        peer.Fail = identifier =>
        {
            if (identifier == "receive" && peer.Calls[^1].Args[2] is JsonElement payload &&
                Parse(payload.GetRawText()) is SubmitDecisionMessage decision)
            {
                released.TrySetResult(decision);
            }

            return null;
        };
        await Receive(peer, new SubmitRequestedMessage("submit", After: new SubmitWatermark(0, 0, 1)));
        Assert.Empty(Sent(peer).OfType<SubmitDecisionMessage>());
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, 1, """["beta","alpha"]"""))).Kind);
        var release = await released.Task.WaitAsync(TimeSpan.FromSeconds(5), Xunit.TestContext.Current.CancellationToken);
        Assert.Equal("submit", release.FormKey);
        Assert.Equal(SubmitDecision.Release, release.Decision);
        Assert.Equal(["beta", "alpha"], model.Target);
        Assert.Equal(fieldId, Assert.Single(changes));

        field.Render(p => p.Add(x => x.Value, new[] { "beta", "alpha" }));
        field.WaitForAssertion(() => Assert.Contains(Sent(peer).OfType<ValueMessage>(),
            message => message.Directive == ValueDirective.AckOnly && message.Revision == 0));
    }

    [Fact]
    public async Task ChangingItemsRetainsUnavailableModelKeysAndRejectsMovesThatChangeThem()
    {
        var peer = ConfigureServer();
        var values = new List<string[]>();
        var field = Render<MdTransferList>(p => p.Add(x => x.Items, new[] { Alpha, Beta, Locked })
            .Add(x => x.Value, new[] { "beta" }).Add(x => x.ValueChanged, values.Add));
        field.WaitForAssertion(() => Assert.Equal(2, Sent(peer).Length));
        field.Render(p => p.Add(x => x.Items, new[] { Alpha, Locked }));
        field.WaitForAssertion(() => Assert.Equal(2, Sent(peer).OfType<SnapshotMessage>().Count()));
        Assert.Single(Sent(peer).OfType<ValueMessage>());
        string[] invalid = ["""["alpha"]""", """["beta","locked"]""", """["beta","alpha","alpha"]"""];
        for (var index = 0; index < invalid.Length; index++)
        {
            Assert.Equal(OutcomeKind.Rejected,
                Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, index + 1, invalid[index]))).Kind);
        }

        Assert.Empty(values);
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, 4, """["beta","alpha"]"""))).Kind);
        Assert.Equal(["beta", "alpha"], Assert.Single(values));
    }

    [Fact]
    public void DuplicateItemKeysFailBeforeAttaching()
    {
        ConfigureServer();
        Assert.Throws<ArgumentException>(() => Render<MdTransferList>(p =>
            p.Add(x => x.Items, new[] { Alpha, Alpha with { Label = "Duplicate" } })));
    }

    private RecordingModule ConfigureServer()
    {
        var peer = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(peer));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        return peer;
    }

    private static EditMessage Edit(RecordingModule peer, long sequence, string value) =>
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

    private sealed class Roster
    {
        public string[] Target { get; set; } = [];
    }
}
