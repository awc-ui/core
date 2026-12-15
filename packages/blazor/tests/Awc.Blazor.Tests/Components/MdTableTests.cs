using System.Diagnostics.CodeAnalysis;
using System.Reflection;
using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class MdTableTests : BunitContext
{
    [Fact]
    public void StaticShellShowsRecoverableLoadingAndTypesNeedNoExperimentalSuppression()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));
        var table = Render<MdTable>(p => p.Add(x => x.ChildContent, Sections(("a", "Atlas"))));
        table.WaitForAssertion(() => Assert.NotNull(table.Find("awc-shell > awc-table[data-awc-catalog-pending]")));
        Assert.Equal("awc-table", table.Find("awc-shell").GetAttribute("data-awc-kind"));
        Assert.Equal(new AwcUiStrings().Slow, table.Find("[data-awc-catalog-status][role=status]").TextContent);
        Assert.DoesNotContain("Atlas", table.Markup);
        var types = new[] { typeof(MdTable), typeof(MdTableHead), typeof(MdTableBody), typeof(MdTableFoot),
            typeof(MdTableRow), typeof(MdTableCell), typeof(MdTableContainer) };
        Assert.All(types, type => Assert.Null(type.GetCustomAttribute<ExperimentalAttribute>()));
    }

    [Fact]
    public void PublishesNestedRegistrationsAndRefreshesRetainedCells()
    {
        var peer = StartServer();
        var table = Render<MdTable>(p => p.Add(x => x.ChildContent, Sections(("a", "Atlas"), ("b", "Boreal"))));
        Assert.Empty(table.FindAll("awc-table-row"));
        table.WaitForAssertion(() =>
        {
            Assert.Equal(["head", "body"], Snapshot(peer).Children!.Select(child => child.Key));
            Assert.Equal(["Atlas", "Boreal"], Labels(Snapshot(peer)));
        });

        table.Render(p => p.Add(x => x.ChildContent, Sections(("c", "Cirrus"), ("a", "<b>Ready</b>"))));
        table.WaitForAssertion(() => Assert.Equal(["Cirrus", "<b>Ready</b>"], Labels(Snapshot(peer))));
        Assert.Equal(["c", "a"], Body(Snapshot(peer)).EnumerateArray().Select(row => row.GetProperty("key").GetString()));
    }

    [Fact]
    public void ContainerProjectsInnerSettingsAndDataWinsOverDeclarations()
    {
        var peer = StartServer();
        var initial = new MdTableData { Body = [Row("a", "A"), Row("b", "B")] };
        var table = Render<MdTableContainer>(p => p.Add(x => x.Table, new MdTableSettings { Caption = "Inventory", Columns = 1 })
            .Add(x => x.MaxHeight, "12rem").Add(x => x.ChildContent, Sections(("omitted", "Ignored"))).Add(x => x.Data, initial));
        table.WaitForAssertion(() => Assert.Equal(["A", "B"], Labels(Snapshot(peer))));
        Assert.Equal("Inventory", Snapshot(peer).Children![0].Data.GetProperty("caption").GetString());
        Assert.Equal("12rem", Snapshot(peer).Presentation.GetProperty("properties").GetProperty("maxHeight").GetString());
        table.Render(p => p.Add(x => x.Data, initial with { Body = [.. initial.Body.Reverse()] }));
        table.WaitForAssertion(() => Assert.Equal(["B", "A"], Labels(Snapshot(peer))));
    }

    [Fact]
    public void RejectsWrongDirectChildTypeAndDuplicateDataKeys()
    {
        StartServer();
        Assert.Throws<InvalidOperationException>(() => Render<MdTable>(p => p.Add(x => x.ChildContent, builder =>
        {
            builder.OpenComponent<MdTableCell>(0);
            builder.CloseComponent();
        })));

        var duplicate = new MdTableData { Body = [Row("same", "A"), Row("same", "B")] };
        Assert.Throws<ArgumentException>(() => TableSnapshot.Create(duplicate, []));
    }

    [Fact]
    public void BodyWindowPublishesCoordinatesWithTheRowsAndValidatesBounds()
    {
        var data = new MdTableData { Body = [Row("middle", "Record 24")], BodyWindow = new(24, 5000) };
        var body = Assert.Single(TableSnapshot.Create(data, []));
        var window = body.Data.GetProperty("window");
        Assert.Equal(24, window.GetProperty("offset").GetInt32());
        Assert.Equal(5000, window.GetProperty("totalRows").GetInt32());
        Assert.Equal("middle", body.Data.GetProperty("rows")[0].GetProperty("key").GetString());

        Assert.Throws<ArgumentOutOfRangeException>(() => TableSnapshot.Create(data with { BodyWindow = new(5000, 5000) }, []));
        Assert.Throws<ArgumentOutOfRangeException>(() => TableSnapshot.Create(data with { BodyWindow = new(-1, 5000) }, []));
        Assert.Throws<ArgumentOutOfRangeException>(() => TableSnapshot.Create(data with { Body = [] }, []));
        Assert.False(Assert.Single(TableSnapshot.Create(data with { BodyWindow = null }, [])).Data.TryGetProperty("window", out _));
    }

    private static RenderFragment Sections(params (string Key, string Label)[] body) => builder =>
    {
        builder.OpenComponent<MdTableHead>(0);
        builder.AddComponentParameter(1, nameof(MdTableHead.ChildContent), Rows([("head", "Project")]));
        builder.CloseComponent();
        builder.OpenComponent<MdTableBody>(2);
        builder.AddComponentParameter(3, nameof(MdTableBody.ChildContent), Rows(body));
        builder.CloseComponent();
    };

    private static RenderFragment Rows((string Key, string Label)[] rows) => builder =>
    {
        foreach (var (key, label) in rows)
        {
            builder.OpenComponent<MdTableRow>(0);
            builder.SetKey(key);
            builder.AddComponentParameter(1, nameof(MdTableRow.Key), key);
            builder.AddComponentParameter(2, nameof(MdTableRow.ChildContent), (RenderFragment)(cell =>
            {
                cell.OpenComponent<MdTableCell>(0);
                cell.AddComponentParameter(1, nameof(MdTableCell.Text), label);
                cell.CloseComponent();
            }));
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

    private static MdTableRowData Row(string key, string text) => new(key, [new("label", text)]);
    private static JsonElement Body(SnapshotMessage snapshot) => snapshot.Children!.Single(child => child.Key == "body")
        .Data.GetProperty("rows");
    private static IEnumerable<string?> Labels(SnapshotMessage snapshot) => Body(snapshot).EnumerateArray()
        .Select(row => row.GetProperty("cells")[0].GetProperty("text").GetString());

    private static SnapshotMessage Snapshot(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive")
        .Select(call =>
        {
            Assert.True(ProtocolCodec.TryParseToScript(Assert.IsType<JsonElement>(call.Args[2]).GetRawText(), out var message));
            return message;
        })
        .OfType<SnapshotMessage>().Last();
}
