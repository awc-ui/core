using System.Diagnostics.CodeAnalysis;
using System.Reflection;
using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class MdStepperTests : BunitContext
{
    [Fact]
    public void StaticCatalogSnapshotShowsRecoverableLoadingWithoutInteractiveAttach()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));

        var field = Render<MdStepper>(p => p.Add(x => x.Value, "shipping").Add(x => x.ChildContent, Items("shipping")));

        Assert.Null(typeof(MdStepper).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Null(typeof(MdStep).GetCustomAttribute<ExperimentalAttribute>());
        field.WaitForAssertion(() => Assert.Equal(new AwcUiStrings().Slow, field.Find("[data-awc-catalog-status][role=status]").TextContent));
        var shell = field.Find("awc-shell");
        Assert.NotNull(shell.QuerySelector("awc-stepper[data-awc-catalog-pending]"));
        Assert.Equal("awc-stepper", shell.GetAttribute("data-awc-kind"));
        Assert.False(shell.HasAttribute("data-awc-attach"));
        Assert.DoesNotContain("shipping", field.Markup);
    }

    [Fact]
    public void InteractiveNonServerRendererIsRejected()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("WebAssembly", isInteractive: true));

        Assert.Contains("Interactive Server",
            Assert.Throws<InvalidOperationException>(() => Render<MdStepper>()).Message);
    }

    [Fact]
    public void PublishesOrderedStepRegistrationsAndAnIndependentActiveKey()
    {
        var peer = StartServer();
        var component = Render<MdStepper>(parameters => parameters
            .Add(x => x.Value, "shipping")
            .Add(x => x.NextDisabled, true)
            .Add(x => x.ChildContent, Items("account", "shipping")));
        component.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        Assert.Empty(component.FindAll("awc-step"));
        var first = Assert.Single(Sent(peer).OfType<SnapshotMessage>());
        Assert.True(first.Presentation.GetProperty("properties").GetProperty("nextDisabled").GetBoolean());
        Assert.Equal(["account", "shipping"], first.Children!.Select(item => item.Key));
        var details = first.Children!.Last().Data;
        Assert.Equal("Caption shipping", details.GetProperty("label").GetString());
        Assert.Equal("<b>shipping</b>", details.GetProperty("contentText").GetString());
        Assert.False(details.TryGetProperty("active", out _));

        component.Render(parameters => parameters.Add(x => x.StepOrder, new[] { "shipping", "account" }));
        component.WaitForAssertion(() => Assert.Equal(["shipping", "account"],
            Sent(peer).OfType<SnapshotMessage>().Last().Children!.Select(item => item.Key)));
        Assert.Single(Sent(peer).OfType<ValueMessage>());
        Assert.Equal("shipping", component.Instance.Value);
    }

    [Fact]
    public async Task AdmitsAKeyAndDispatchesNavigationAndFinishCommands()
    {
        var peer = StartServer();
        var values = new List<string?>();
        var navigations = new List<MdStepperChangeEventArgs>();
        var finishes = new List<MdStepperCompleteEventArgs>();
        var component = Render<MdStepper>(parameters => parameters
            .Add(x => x.Value, "account")
            .Add(x => x.ChildContent, Items("account", "shipping"))
            .Add(x => x.ValueChanged, values.Add)
            .Add(x => x.OnStepChange, navigations.Add)
            .Add(x => x.OnMdComplete, finishes.Add));
        component.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        var edit = Edit(peer, "\"shipping\"", 1);
        Assert.Equal(OutcomeKind.Accepted, Assert.IsType<OutcomeMessage>(await Receive(peer, edit)).Kind);
        Assert.Equal("shipping", Assert.Single(values));
        Assert.Empty(navigations);
        Assert.Null(await Receive(peer, new CommandMessage("mdStepChange",
            Json("""{"detail":{"key":"shipping","previousKey":"account"}}"""))));
        Assert.Equal(new MdStepperChangeEventArgs("shipping", "account"), Assert.Single(navigations));
        await Receive(peer, new CommandMessage("mdComplete", Json("{}")));
        Assert.Single(finishes);
        await Receive(peer, new CommandMessage("mdStepChange", Json("""{"detail":{"index":2}}""")));
        Assert.Single(navigations);

        await component.Instance.ResetAsync("shipping");
        Assert.Equal(1L, Sent(peer).OfType<ValueMessage>().Last().Revision);
        Assert.Equal(OutcomeKind.Superseded, Assert.IsType<OutcomeMessage>(
            await Receive(peer, Edit(peer, "\"account\"", 2))).Kind);
        Assert.Single(values);
    }

    [Fact]
    public void RejectsNestedDeclarations()
    {
        StartServer();
        Assert.Throws<InvalidOperationException>(() => Render<MdStepper>(parameters =>
            parameters.Add(x => x.ChildContent, builder =>
            {
                builder.OpenElement(0, "div");
                builder.AddContent(1, Items("nested"));
                builder.CloseElement();
            })));
    }

    private static RenderFragment Items(params string[] keys) => builder =>
    {
        foreach (var key in keys)
        {
            builder.OpenComponent<MdStep>(0);
            builder.SetKey(key);
            builder.AddComponentParameter(1, nameof(MdStep.Key), key);
            builder.AddComponentParameter(2, nameof(MdStep.Label), $"Caption {key}");
            builder.AddComponentParameter(3, nameof(MdStep.ContentText), $"<b>{key}</b>");
            builder.CloseComponent();
        }
    };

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

}
