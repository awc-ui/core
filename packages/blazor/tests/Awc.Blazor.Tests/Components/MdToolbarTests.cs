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

public sealed class MdToolbarTests : BunitContext
{
    [Fact]
    public void PublishesOneShellWithDirectChildDataInSlotOrder()
    {
        var peer = StartServer();
        var leading = new MdButtonGroupItem("one", "One") { IconOnly = true, Icon = "undo" };
        var body = new MdButtonGroupItem("two", "Two");
        var trailing = new MdButtonGroupItem("three", "Three") { Disabled = true };
        var toolbar = Render<MdToolbar>(p => p.Add(x => x.LeadingItems, [leading])
            .Add(x => x.Items, [body]).Add(x => x.TrailingItems, [trailing])
            .Add(x => x.AriaLabel, "Editing").Add(x => x.Layout, MdToolbarLayout.Vertical));
        Assert.Equal("awc-toolbar", toolbar.Find("awc-shell").GetAttribute("data-awc-kind"));
        Assert.Null(toolbar.Instance.CreatePrerenderRequest());
        Assert.Empty(toolbar.FindAll("awc-toolbar, awc-button, awc-icon-button"));

        toolbar.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        var snapshot = Assert.Single(Snapshots(peer));
        var properties = snapshot.Presentation.GetProperty("properties");
        Assert.Equal("Editing", properties.GetProperty("ariaLabelProp").GetString());
        Assert.Equal("vertical", properties.GetProperty("layout").GetString());
        Assert.Equal([("one", "leading"), ("two", ""), ("three", "trailing")],
            snapshot.Children!.Select(child => (child.Key, child.Data.GetProperty("slot").GetString())));
        Assert.True(snapshot.Children![0].Data.GetProperty("iconOnly").GetBoolean());
        Assert.True(snapshot.Children![2].Data.GetProperty("disabled").GetBoolean());

        toolbar.Render(p => p.Add(x => x.Items, [body with { }]));
        Assert.Single(Snapshots(peer));

        toolbar.Render(p => p.Add(x => x.LeadingItems, []).Add(x => x.Items, [body, leading]));
        toolbar.WaitForAssertion(() => Assert.Equal(2, Snapshots(peer).Length));
        Assert.Equal([("two", ""), ("one", ""), ("three", "trailing")],
            Snapshots(peer)[1].Children!.Select(child => (child.Key, child.Data.GetProperty("slot").GetString())));
    }

    [Fact]
    public async Task DeliversEnabledChildCommandsAndIgnoresStaleOrDisabledKeys()
    {
        var peer = StartServer();
        var actions = new List<string>();
        var toolbar = Render<MdToolbar>(p => p.Add(x => x.Items, [
            new("one", "One"), new("two", "Two") { Disabled = true }, new("three", "Three"),
        ]).Add(x => x.OnAction, actions.Add));
        toolbar.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        var endpoint = Assert.IsType<DotNetObjectReference<JsControlChannel>>(
            peer.Calls.Single(call => call.Identifier == "connect").Args[2]).Value;
        var payload = JsonSerializer.SerializeToElement(new { });

        async Task Command(string name, string? key) =>
            Assert.Null(await toolbar.InvokeAsync(() => endpoint.ReceiveAsync(
                ProtocolCodec.Serialize(new CommandMessage(name, payload, key)))));

        await Command("mdClick", null);
        await Command("mdClick", "two");
        await Command("mdChange", "one");
        await Command("mdClick", "three");
        toolbar.Render(p => p.Add(x => x.Items, [new("one", "One")]));
        await Command("mdClick", "three");
        await Command("mdClick", "one");
        Assert.Equal(["three", "one"], actions);
    }

    [Fact]
    public void RejectsDuplicateKeysAcrossSlots()
    {
        StartServer();
        var error = Assert.Throws<ArgumentException>(() => Render<MdToolbar>(p =>
            p.Add(x => x.LeadingItems, [new("same", "First")])
             .Add(x => x.TrailingItems, [new("same", "Second")])));
        Assert.Equal("TrailingItems", error.ParamName);
    }

    [Fact]
    public void RejectsSelectionStateOnAnAction()
    {
        StartServer();
        var error = Assert.Throws<ArgumentException>(() => Render<MdToolbar>(p =>
            p.Add(x => x.Items, [new("action", "Action") { InitiallySelected = true }])));
        Assert.Equal("Items", error.ParamName);
        Assert.Contains("InitiallySelected", error.Message);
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

    private static SnapshotMessage[] Snapshots(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive").Select(call =>
        {
            Assert.True(ProtocolCodec.TryParseToScript(Assert.IsType<JsonElement>(call.Args[2]).GetRawText(), out var message));
            return Assert.IsType<SnapshotMessage>(message);
        }).ToArray();
}
