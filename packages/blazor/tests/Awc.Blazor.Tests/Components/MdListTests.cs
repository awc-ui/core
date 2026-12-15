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

public sealed class MdListTests : BunitContext
{
    [Fact]
    public async Task DeclarativeRowsRegisterDirectlyAndOnlyTheCurrentKeyReceivesTheCommand()
    {
        var peer = ConfigureServer();
        var clicks = new List<string>();
        RenderFragment Register(bool insert) => builder =>
        {
            if (insert)
            {
                builder.OpenComponent<MdListItem>(0);
                builder.AddComponentParameter(1, nameof(MdListItem.Headline), "Positional row");
                builder.CloseComponent();
            }

            builder.OpenComponent<MdListItem>(2);
            builder.SetKey("note");
            builder.AddComponentParameter(3, nameof(MdListItem.Key), "note");
            builder.AddComponentParameter(4, nameof(MdListItem.Headline), "New note");
            builder.AddComponentParameter(5, nameof(MdListItem.Type), MdListItemType.Button);
            builder.AddComponentParameter(6, nameof(MdListItem.OnMdClick),
                EventCallback.Factory.Create<MdListItemClickEventArgs>(this, args => clicks.Add(args.Key)));
            builder.CloseComponent();
        };

        var list = Render<MdList>(p => p.Add(x => x.ChildContent, Register(false)));
        list.WaitForAssertion(() => Assert.Equal(["note"], Snapshots(peer).Last().Children!.Select(child => child.Key)));
        Assert.Null(typeof(MdList).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Null(typeof(MdListItem).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Equal("awc-list", list.Find("awc-shell").GetAttribute("data-awc-kind"));
        Assert.Empty(list.FindAll("awc-list-item"));

        list.Render(p => p.Add(x => x.ChildContent, Register(true)));
        list.WaitForAssertion(() => Assert.Equal(["position:0", "note"], Snapshots(peer).Last().Children!.Select(child => child.Key)));
        var note = Snapshots(peer).Last().Children!.Single(child => child.Key == "note");
        await Receive(peer, RowCommand("mdClick", note));
        await Receive(peer, RowCommand("mdClick", note with { Key = "removed" }));
        Assert.Equal("note", Assert.Single(clicks));
    }

    [Fact]
    public async Task KeyedMethodsUseTheActionChannelAndSelectionCommandsExcludeDisabledRows()
    {
        var peer = ConfigureServer();
        var selections = new List<MdListSelectEventArgs>();
        var alpha = new MdListItemData("alpha", "Alpha");
        var locked = new MdListItemData("locked", "Locked") { Disabled = true };
        var list = Render<MdList>(p => p.Add(x => x.Items, new[] { alpha, locked })
            .Add(x => x.SelectionMode, MdListSelectionMode.MultiSelect).Add(x => x.OnMdSelect, selections.Add));
        list.WaitForAssertion(() => Assert.Single(Snapshots(peer)));

        var result = list.Instance.SelectItemAsync("alpha", Xunit.TestContext.Current.CancellationToken);
        list.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<MethodCallMessage>()));
        var method = Sent(peer).OfType<MethodCallMessage>().Single();
        Assert.Equal("selectItem", method.Name);
        Assert.Equal("alpha", method.Args[0].GetString());
        await Receive(peer, new MethodResultMessage(method.CorrelationId, MethodResultStatus.Ok, Json("true")));
        Assert.True(await result);
        Assert.Empty(selections);

        var children = Snapshots(peer).Last().Children!;
        await Receive(peer, RowCommand("mdSelect", children.Single(child => child.Key == "locked"), selected: true));
        await Receive(peer, RowCommand("mdSelect", children.Single(child => child.Key == "alpha"), selected: true));
        Assert.True(Assert.Single(selections).Selected);
        Assert.Equal("alpha", selections[0].Key);
    }

    [Fact]
    public async Task RazorKeysRetainIdentityWhileUnkeyedRowsKeepTheirPosition()
    {
        var peer = ConfigureServer();
        var clicks = new List<string>();
        RenderFragment Register(string[] keyed, string positional) => builder =>
        {
            foreach (var name in keyed)
            {
                builder.OpenComponent<MdListItem>(0);
                builder.SetKey(name);
                builder.AddComponentParameter(1, nameof(MdListItem.Headline), name);
                builder.AddComponentParameter(2, nameof(MdListItem.Type), MdListItemType.Button);
                builder.CloseComponent();
            }

            builder.OpenComponent<MdListItem>(3);
            builder.AddComponentParameter(4, nameof(MdListItem.Headline), positional);
            builder.AddComponentParameter(5, nameof(MdListItem.Type), MdListItemType.Button);
            builder.CloseComponent();

            builder.OpenComponent<MdListItem>(6);
            builder.AddComponentParameter(7, nameof(MdListItem.Key), "position:0");
            builder.AddComponentParameter(8, nameof(MdListItem.Headline), "Explicit");
            builder.CloseComponent();
        };

        var list = Render<MdList>(p => p.Add(x => x.ChildContent, Register(["Alpha", "Beta"], "Unkeyed"))
            .Add(x => x.OnItemClick, args => clicks.Add(args.Key)));
        ChildEntry[] Rows() => Snapshots(peer).Last().Children!.ToArray();
        ChildEntry Row(string headline) => Rows().Single(child => child.Data.GetProperty("headline").GetString() == headline);
        void ExpectOrder(params string[] labels) => list.WaitForAssertion(() =>
            Assert.Equal(labels, Rows().Select(child => child.Data.GetProperty("headline").GetString())));

        ExpectOrder("Alpha", "Beta", "Unkeyed", "Explicit");
        var alpha = Row("Alpha");
        var beta = Row("Beta");
        Assert.StartsWith("registration:", alpha.Key);
        Assert.Equal("position:2", Row("Unkeyed").Key);
        Assert.Equal("position:0", Row("Explicit").Key);

        list.Render(p => p.Add(x => x.ChildContent, Register(["New", "Beta", "Alpha"], "Unkeyed")));
        ExpectOrder("New", "Beta", "Alpha", "Unkeyed", "Explicit");
        Assert.Equal(alpha.Key, Row("Alpha").Key);
        Assert.Equal(beta.Key, Row("Beta").Key);
        Assert.Equal("position:3", Row("Unkeyed").Key);
        await Receive(peer, RowCommand("mdClick", alpha));
        Assert.Equal([alpha.Key], clicks);

        var old = Row("Unkeyed");
        list.Render(p => p.Add(x => x.ChildContent, Register(["New", "Alpha", "Beta"], "Rebound")));
        ExpectOrder("New", "Alpha", "Beta", "Rebound", "Explicit");
        Assert.Equal(old.Key, Row("Rebound").Key);
        await Receive(peer, RowCommand("mdClick", old));
        Assert.Equal([alpha.Key], clicks);
        await Receive(peer, RowCommand("mdClick", Row("Rebound")));
        Assert.Equal([alpha.Key, old.Key], clicks);
    }

    [Fact]
    public async Task ARemovedAndReinsertedExplicitKeyRejectsThePriorRowsCommand()
    {
        var peer = ConfigureServer();
        var clicks = new List<string>();
        var item = new MdListItemData("old-key", "Action") { Type = MdListItemType.Button };
        var list = Render<MdList>(p => p.Add(x => x.Items, new[] { item })
            .Add(x => x.OnItemClick, args => clicks.Add(args.Key)));
        list.WaitForAssertion(() => Assert.Single(Snapshots(peer).Last().Children!));
        var old = Snapshots(peer).Last().Children!.Single();
        list.Render(p => p.Add(x => x.Items, Array.Empty<MdListItemData>()));
        list.WaitForAssertion(() => Assert.Empty(Snapshots(peer).Last().Children!));
        list.Render(p => p.Add(x => x.Items, new[] { item }));
        list.WaitForAssertion(() => Assert.Single(Snapshots(peer).Last().Children!));
        await Receive(peer, RowCommand("mdClick", old));
        Assert.Empty(clicks);
        var current = Snapshots(peer).Last().Children!.Single();
        await Receive(peer, RowCommand("mdClick", current));
        Assert.Equal(["old-key"], clicks);
    }

    [Fact]
    public void ItemsTakePrecedenceOverDeclarativeChildren()
    {
        var peer = ConfigureServer();
        var list = Render<MdList>(p => p.Add(x => x.Items, new[] { new MdListItemData("one", "One") })
            .Add(x => x.ChildContent, (RenderFragment)(builder => builder.AddMarkupContent(0, "<button>Deferred</button>"))));
        list.WaitForAssertion(() => Assert.Equal("one", Assert.Single(Assert.Single(Snapshots(peer)).Children!).Key));
        Assert.Empty(list.FindAll("button"));
    }

    [Fact]
    public void ArbitraryChildContentIsRejectedBeforeItCanEnterTheList()
    {
        ConfigureServer();
        var error = Assert.Throws<InvalidOperationException>(() => Render<MdList>(p =>
            p.Add(x => x.ChildContent, (RenderFragment)(builder => builder.AddMarkupContent(0, "<button>Deferred</button>")))));
        Assert.Contains("Only direct MdListItem declarations", error.Message);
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

    private static SnapshotMessage[] Snapshots(RecordingModule peer) => Sent(peer).OfType<SnapshotMessage>().ToArray();

    private static ToScriptMessage[] Sent(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive")
        .Select(call =>
        {
            Assert.True(ProtocolCodec.TryParseToScript(Assert.IsType<JsonElement>(call.Args[2]).GetRawText(), out var message));
            return message;
        })
        .ToArray();

    private static Task<string?> Receive(RecordingModule peer, ToDotNetMessage message) =>
        Assert.IsType<DotNetObjectReference<JsControlChannel>>(peer.Calls[0].Args[2]).Value
            .ReceiveAsync(ProtocolCodec.Serialize(message));

    private static CommandMessage RowCommand(string name, ChildEntry child, bool? selected = null) =>
        new(name, JsonSerializer.SerializeToElement(new
        {
            version = child.Data.GetProperty("version").GetString(),
            detail = selected is bool state ? (object)new { selected = state } : new { },
        }), child.Key);

    private static JsonElement Json(string value)
    {
        using var document = JsonDocument.Parse(value);
        return document.RootElement.Clone();
    }
}
