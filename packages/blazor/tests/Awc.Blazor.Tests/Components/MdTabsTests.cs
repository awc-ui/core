using System.Diagnostics.CodeAnalysis;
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
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class MdTabsTests : BunitContext
{
    private static readonly MdTabData[] Initial = [new("one", "One", "<b>One</b>", "home"),
        new("blocked", "Blocked", Disabled: true), new("three", "Three")];

    [Fact]
    public void CatalogPrerenderRequestKeepsOrderedDataAndRegistrationOnlyChildren()
    {
        var port = new CapturingPrerenderer(AwcPrerenderResult.Failure(AwcPrerenderResultKind.Internal));
        Services.AddSingleton<IAwcPrerenderer>(port);
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));
        var result = Render<MdTabs>(p => p.Add(x => x.ActiveTabIndex, 2).Add(x => x.ChildContent, builder =>
        {
            builder.OpenComponent<MdTab>(0);
            builder.AddComponentParameter(1, nameof(MdTab.Key), "alpha");
            builder.AddComponentParameter(2, nameof(MdTab.Label), "Alpha");
            builder.AddComponentParameter(3, nameof(MdTab.PanelText), "Alpha body");
            builder.CloseComponent();
        }));
        result.WaitForAssertion(() => Assert.Single(port.Requests));
        var tabs = Assert.IsType<AwcCatalogPrerenderRequest>(Assert.Single(port.Requests));
        Assert.Equal(0, tabs.Snapshot.GetProperty("value").GetInt32());
        var child = Assert.Single(tabs.Snapshot.GetProperty("children").EnumerateArray());
        Assert.Equal("alpha", child.GetProperty("key").GetString());
        Assert.Equal("Alpha body", child.GetProperty("data").GetProperty("panelText").GetString());
        Assert.Single(result.FindAll("awc-shell"));
        Assert.Empty(result.FindAll("awc-tab"));
        Assert.Null(typeof(MdTabs).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Null(typeof(MdTab).GetCustomAttribute<ExperimentalAttribute>());
    }

    [Fact]
    public async Task ReorderRebasesByKeyAndSupersedesEarlierCoordinates()
    {
        var peer = StartServer();
        var edits = new List<int>();
        var structures = new List<int>();
        var result = Render<MdTabs>(p => p.Add(x => x.Tabs, Initial)
            .Add(x => x.ActiveTabIndexChanged, edits.Add).Add(x => x.OnStructureChanged, structures.Add));
        result.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        Assert.Equal(0, Sent(peer).OfType<ValueMessage>().Single().Value.GetInt32());
        Assert.Equal(new[] { "one", "blocked", "three" }, Sent(peer).OfType<SnapshotMessage>().Single().Children!.Select(child => child.Key));
        Assert.Equal(OutcomeKind.Accepted, Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, 2, 1))).Kind);
        result.Render(p => p.Add(x => x.ActiveTabIndex, 2));
        result.WaitForAssertion(() => Assert.Contains(Sent(peer).OfType<ValueMessage>(), value => value.Directive == ValueDirective.AckOnly));

        result.Render(p => p.Add(x => x.Tabs, new[] { Initial[2], Initial[0], Initial[1] }));
        result.WaitForAssertion(() => Assert.Contains(Sent(peer).OfType<ValueMessage>(), value => value.Revision == 1 && value.Value.GetInt32() == 0));
        Assert.Equal(OutcomeKind.Superseded, Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, 0, 2))).Kind);
        await Receive(peer, new NonEditMessage(NonEditSource.Structure, JsonSerializer.SerializeToElement(0), 0));
        Assert.Empty(structures);
        var applied = new NonEditMessage(NonEditSource.Structure, JsonSerializer.SerializeToElement(0), 1);
        await Receive(peer, applied);
        await Receive(peer, applied);
        Assert.Equal(new[] { 2, 0 }, edits);
        Assert.Equal(new[] { 0 }, structures);
        Assert.Equal(0, result.Instance.ActiveTabIndex);
    }

    [Fact]
    public async Task RestoreUsesTheCommittedIndexAndEqualResetAdvancesRevision()
    {
        var peer = StartServer();
        var calls = new List<int>();
        var result = Render<MdTabs>(p => p.Add(x => x.Tabs, Initial).Add(x => x.ActiveTabIndexChanged, calls.Add));
        result.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        Assert.Equal(OutcomeKind.Accepted, Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, 2, 1))).Kind);
        var repair = Assert.IsType<ValueMessage>(await Receive(peer,
            new NonEditMessage(NonEditSource.StateRestore, JsonSerializer.SerializeToElement(2))));
        Assert.Equal(0, repair.Value.GetInt32()); // Parent has not acknowledged 2.
        Assert.Equal(new[] { 2 }, calls);
        await result.Instance.ResetAsync(0);
        var reset = Sent(peer).OfType<ValueMessage>().Last();
        Assert.Equal(1, reset.Revision);
        Assert.Equal(0, reset.Value.GetInt32());
        Assert.Equal(OutcomeKind.Superseded, Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, 2, 2))).Kind);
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

    private static EditMessage Edit(RecordingModule peer, int index, long sequence) =>
        new(Assert.IsType<string>(peer.Calls[0].Args[0]), 0, 0, sequence, JsonSerializer.SerializeToElement(index));

    private static async Task<ToScriptMessage?> Receive(RecordingModule peer, ToDotNetMessage message)
    {
        var endpoint = Assert.IsType<DotNetObjectReference<JsControlChannel>>(peer.Calls[0].Args[2]).Value;
        var reply = await endpoint.ReceiveAsync(ProtocolCodec.Serialize(message));
        return reply is null ? null : Parse(reply);
    }

    private static ToScriptMessage[] Sent(RecordingModule peer) => peer.Calls.Where(call => call.Identifier == "receive")
        .Select(call => Parse(Assert.IsType<JsonElement>(call.Args[2]).GetRawText())).ToArray();

    private static ToScriptMessage Parse(string text)
    {
        Assert.True(ProtocolCodec.TryParseToScript(text, out var message));
        return message;
    }
}
