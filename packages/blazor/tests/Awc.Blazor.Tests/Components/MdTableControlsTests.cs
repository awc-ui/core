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

public sealed class MdTableControlsTests : BunitContext
{
    [Fact]
    public async Task ControlCommandsShareTheTableConnectionAndDoNotWriteTheParameters()
    {
        var peer = ConfigureServer();
        var commands = new List<string>();
        var data = new MdTableData
        {
            Head = [new("heading", [new("name", "") { SortLabel = new("name", "Project") }])],
            Body = [new("alpha", [new("name", "") { ExpandToggle = new("Details for Alpha") }]) { Details = "Alpha details" }],
        };
        RenderFragment pagination = builder =>
        {
            builder.OpenComponent<MdTablePagination>(0);
            builder.AddComponentParameter(1, nameof(MdTablePagination.Count), 8);
            builder.AddComponentParameter(2, nameof(MdTablePagination.Value), new MdTablePageState(0, 2));
            builder.AddComponentParameter(3, nameof(MdTablePagination.ValueChanged),
                EventCallback.Factory.Create<MdTablePageState>(this, page => commands.Add($"page:{page.Page}:{page.RowsPerPage}")));
            builder.CloseComponent();
        };

        var root = Render<MdTableContainer>(p => p.Add(x => x.Data, data)
            .Add(x => x.Pagination, pagination)
            .Add(x => x.Selection, MdTableSelectionMode.Multiple)
            .Add(x => x.SortChanged, state => { commands.Add($"sort:{state.Column}:{state.Direction}"); })
            .Add(x => x.OnExpandRequest, expansion => { commands.Add($"expand:{expansion.Key}:{expansion.Expanded}"); })
            .Add(x => x.OnSelectionChange, selection => { commands.Add($"select:{string.Join(",", selection.Keys)}"); }));
        root.WaitForAssertion(() =>
        {
            var entries = Snapshot(peer).Children!;
            Assert.Contains(entries, e => e.Key == "pagination" && e.Data.GetProperty("rowsPerPage").GetInt32() == 2);
            var head = entries.Single(e => e.Key == "head");
            Assert.Equal("name", head.Data.GetProperty("rows")[0].GetProperty("cells")[0]
                .GetProperty("sort").GetProperty("column").GetString());
        });

        var contexts = Snapshot(peer).Children!.Single(e => e.Key == "commands").Data;
        long Stamp(string action) => contexts.GetProperty(action).GetInt64();
        await Receive(peer, new CommandMessage("mdSortChange",
            JsonSerializer.SerializeToElement(new { column = "name", order = "asc", context = Stamp("sort") })));
        await Receive(peer, new CommandMessage("mdExpandRequest",
            JsonSerializer.SerializeToElement(new { expanded = true, context = contexts.GetProperty("expand").GetProperty("alpha").GetInt64() }), "alpha"));
        await Receive(peer, new CommandMessage("mdPageChange",
            JsonSerializer.SerializeToElement(new { page = 1, rowsPerPage = 2, context = Stamp("page") })));
        await Receive(peer, new CommandMessage("mdSelectionChange",
            JsonSerializer.SerializeToElement(new { keys = new[] { "alpha" }, context = Stamp("selection") })));
        await Receive(peer, new CommandMessage("mdPageChange",
            JsonSerializer.SerializeToElement(new { page = 4, rowsPerPage = 2, context = Stamp("page") })));
        Assert.Equal(["sort:name:Ascending", "expand:alpha:True", "page:1:2", "select:alpha"], commands);
        Assert.Equal(new("", MdTableSortDirection.None), root.Instance.Sort);
        Assert.False(data.Body[0].Expanded);
        Assert.Equal(0, Snapshot(peer).Children!.Single(e => e.Key == "pagination").Data.GetProperty("page").GetInt32());

        root.Render(p => p.Add(x => x.Sort, new("name", MdTableSortDirection.Ascending)));
        root.WaitForAssertion(() => Assert.Equal("asc", Snapshot(peer).Children!.Single(e => e.Key == "controls")
            .Data.GetProperty("sortOrder").GetString()));
        Assert.Equal(4, commands.Count);
    }

    [Fact]
    public void ExpansionStampSurvivesReorderButNotRemovalAndReinsertion()
    {
        var row = new MdTableRowData("alpha", [new("button", "") { ExpandToggle = new() }]) { Details = "Alpha" };
        var other = new MdTableRowData("beta", [new("name", "Beta")]);
        var guards = new TableCommandGuards();

        long ExpandStamp(params MdTableRowData[] rows) =>
            guards.Stamp(TableSnapshot.Create(new() { Body = rows }, []))
                .Single(entry => entry.Key == "commands").Data.GetProperty("expand").GetProperty("alpha").GetInt64();

        var initial = ExpandStamp(row, other);
        Assert.Equal(initial, ExpandStamp(other, row));
        guards.Refresh(TableSnapshot.Create(new() { Body = [other] }, []));
        Assert.False(guards.Admits(new("mdExpandRequest",
            JsonSerializer.SerializeToElement(new { context = initial, expanded = true }), "alpha")));
        Assert.NotEqual(initial, ExpandStamp(row, other));
    }

    [Fact]
    public void RegistrationDiagnosticsAndInvalidCellPlacementAreExplicit()
    {
        Assert.Null(typeof(MdTableSortLabel).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Null(typeof(MdTableExpandToggle).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Null(typeof(MdTablePagination).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Null(typeof(MdTableToolbar).GetCustomAttribute<ExperimentalAttribute>());

        var bad = new MdTableData { Body = [new("row", [new("name", "") { SortLabel = new("name", "Name") }])] };
        Assert.Throws<ArgumentException>(() => TableSnapshot.Create(bad, []));
        var lackingDetails = new MdTableData { Body = [new("row", [new("name", "") { ExpandToggle = new() }])] };
        Assert.Throws<ArgumentException>(() => TableSnapshot.Create(lackingDetails, []));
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

    private static SnapshotMessage Snapshot(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive")
        .Select(call =>
        {
            Assert.True(ProtocolCodec.TryParseToScript(Assert.IsType<JsonElement>(call.Args[2]).GetRawText(), out var message));
            return message;
        })
        .OfType<SnapshotMessage>().Last();

    private static Task<string?> Receive(RecordingModule peer, ToDotNetMessage message) =>
        Assert.IsType<DotNetObjectReference<JsControlChannel>>(peer.Calls[0].Args[2]).Value
            .ReceiveAsync(ProtocolCodec.Serialize(message));
}
