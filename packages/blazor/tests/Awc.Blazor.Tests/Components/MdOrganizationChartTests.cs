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

public sealed class MdOrganizationChartTests : BunitContext
{
    [Fact]
    public void StaticCatalogSnapshotShowsRecoverableLoadingWithoutInteractiveAttach()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));
        var chart = Render<MdOrganizationChart>(p => p.Add(x => x.Nodes, new[] { new MdOrganizationChartNode("root", "Director") }));
        chart.WaitForAssertion(() => Assert.Equal(new AwcUiStrings().Slow, chart.Find("[data-awc-catalog-status][role=status]").TextContent));
        Assert.Null(typeof(MdOrganizationChart).GetCustomAttribute<ExperimentalAttribute>());
        Assert.NotNull(chart.Find("awc-shell > awc-organization-chart[data-awc-catalog-pending]"));
        Assert.Equal("awc-organization-chart", chart.Find("awc-shell").GetAttribute("data-awc-kind"));
        Assert.DoesNotContain("Director", chart.Markup);
    }

    [Fact]
    public void EncodesTypedHierarchyAndRejectsDuplicateOrOverdeepNodes()
    {
        var node = new MdOrganizationChartNode("child", "<b>Report & more</b>") { Selectable = false };
        var root = new MdOrganizationChartNode("root", "Director") { Children = [node], Expanded = false };
        var previous = new Dictionary<string, uint>();
        uint lastToken = 0;
        var snapshot = MdOrganizationChart.EncodeNodes([root], previous, ref lastToken, out var tokens);
        var encoded = snapshot.Data.GetProperty("nodes")[0];
        Assert.Equal("<b>Report & more</b>", encoded.GetProperty("children")[0].GetProperty("name").GetString());
        Assert.False(encoded.GetProperty("expanded").GetBoolean());
        Assert.Equal(2, tokens.Count);
        Assert.Equal(tokens["root"], encoded.GetProperty("token").GetUInt32());
        Assert.Equal(tokens["child"], encoded.GetProperty("children")[0].GetProperty("token").GetUInt32());
        Assert.NotEqual(tokens["root"], tokens["child"]);
        Assert.Throws<ArgumentException>(() => MdOrganizationChart.EncodeNodes([root, node], previous, ref lastToken, out _));
        for (var index = 0; index < MdOrganizationChart.MaximumDepth; index++)
        {
            root = new($"parent-{index}", $"Parent {index}") { Children = [root] };
        }
        Assert.Throws<ArgumentException>(() => MdOrganizationChart.EncodeNodes([root], previous, ref lastToken, out _));
    }

    [Fact]
    public async Task PublishesTreeAndDeliversOnlyCurrentNodeCommands()
    {
        var peer = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(peer));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        var selection = new List<(string Id, string[] Selected)>();
        var toggles = new List<string>();
        var staff = new MdOrganizationChartNode(new string('x', 610), "Staff");
        var other = new MdOrganizationChartNode(new string('y', 610), "Other");
        var lead = new MdOrganizationChartNode("lead", "Lead") { Children = [staff, other] };
        var chart = Render<MdOrganizationChart>(p => p
            .Add(x => x.Nodes, new[] { lead })
            .Add(x => x.OnMdNodeToggle, (MdOrganizationChartNodeToggleEventArgs args) => toggles.Add(args.Id))
            .Add(x => x.OnMdSelectionChange, (MdOrganizationChartSelectionChangeEventArgs args) =>
                selection.Add((args.Id, args.SelectedIds))));
        chart.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        var initial = Snapshots(peer)[0].Children![0].Data.GetProperty("nodes")[0];
        Assert.Equal("lead", initial.GetProperty("id").GetString());
        var leadToken = initial.GetProperty("token").GetUInt32();
        var staffToken = initial.GetProperty("children")[0].GetProperty("token").GetUInt32();
        var otherToken = initial.GetProperty("children")[1].GetProperty("token").GetUInt32();

        var endpoint = Assert.IsType<DotNetObjectReference<JsControlChannel>>(peer.Calls[0].Args[2]).Value;
        await Receive(endpoint, "mdNodeToggle", JsonSerializer.Serialize(new { detail = new { token = leadToken, expanded = false } }));
        await Receive(endpoint, "mdNodeToggle", """{"detail":{"token":0,"expanded":false}}""");
        Assert.Equal("lead", Assert.Single(toggles));

        chart.Render(p => p.Add(x => x.Nodes, new[] { lead with { Children = [other, staff] } }));
        chart.WaitForAssertion(() => Assert.Equal(2, Snapshots(peer).Length));
        var reordered = Snapshots(peer)[1].Children![0].Data.GetProperty("nodes")[0].GetProperty("children");
        Assert.Equal(otherToken, reordered[0].GetProperty("token").GetUInt32());
        Assert.Equal(staffToken, reordered[1].GetProperty("token").GetUInt32());

        await ReceiveSelection(endpoint, otherToken, staffToken, otherToken);
        await ReceiveSelection(endpoint, otherToken, staffToken, staffToken);
        await ReceiveSelection(endpoint, otherToken, staffToken, 0);
        await Receive(endpoint, "mdSelectionChange", JsonSerializer.Serialize(new { detail = new { token = otherToken, selectedTokens = new[] { staffToken.ToString() } } }));
        await ReceiveSelection(endpoint, staffToken);
        Assert.Collection(selection,
            change => { Assert.Equal(other.Id, change.Id); Assert.Equal([staff.Id, other.Id], change.Selected); },
            change => { Assert.Equal(staff.Id, change.Id); Assert.Empty(change.Selected); });

        chart.Render(p => p.Add(x => x.Nodes, new[] { lead with { Children = [other] } }));
        chart.WaitForAssertion(() => Assert.Equal(3, Snapshots(peer).Length));
        await ReceiveSelection(endpoint, staffToken);
        await ReceiveSelection(endpoint, otherToken, staffToken);
        chart.Render(p => p.Add(x => x.Nodes, new[] { lead }));
        chart.WaitForAssertion(() => Assert.Equal(4, Snapshots(peer).Length));
        var newStaffToken = Snapshots(peer)[3].Children![0].Data.GetProperty("nodes")[0]
            .GetProperty("children")[0].GetProperty("token").GetUInt32();
        Assert.NotEqual(staffToken, newStaffToken);
        await ReceiveSelection(endpoint, staffToken);
        Assert.Equal(2, selection.Count);
        await ReceiveSelection(endpoint, newStaffToken, newStaffToken);
        Assert.Equal(3, selection.Count);
        Assert.Equal([staff.Id], selection[2].Selected);
    }

    private static SnapshotMessage[] Snapshots(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive")
        .Select(call =>
        {
            Assert.True(ProtocolCodec.TryParseToScript(Assert.IsType<JsonElement>(call.Args[2]).GetRawText(), out var parsed));
            return parsed;
        }).OfType<SnapshotMessage>().ToArray();

    private static Task ReceiveSelection(JsControlChannel endpoint, uint token, params uint[] selectedTokens) =>
        Receive(endpoint, "mdSelectionChange", JsonSerializer.Serialize(new { detail = new { token, selectedTokens } }));

    private static async Task Receive(JsControlChannel endpoint, string name, string json)
    {
        using var document = JsonDocument.Parse(json);
        Assert.Null(await endpoint.ReceiveAsync(ProtocolCodec.Serialize(new CommandMessage(name, document.RootElement))));
    }
}
