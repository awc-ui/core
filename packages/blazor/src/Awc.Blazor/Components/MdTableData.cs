using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Internal.Protocol;

namespace Awc.Blazor.Components;

/// <summary>Ordered, keyed rows for the supported sections of a structural table.</summary>
public sealed record MdTableData
{
    /// <summary>Column heading rows. Null omits the header group.</summary>
    public IReadOnlyList<MdTableRowData>? Head { get; init; }

    /// <summary>Data rows in their display order.</summary>
    public IReadOnlyList<MdTableRowData> Body { get; init; } = [];

    /// <summary>The absolute range represented by <see cref="Body"/> when it contains a contiguous subset.</summary>
    public MdTableBodyWindow? BodyWindow { get; init; }

    /// <summary>Summary or totals rows. Null omits the footer group.</summary>
    public IReadOnlyList<MdTableRowData>? Foot { get; init; }
}

/// <summary>Coordinates of an app-provided read-only body subset in the full ordered dataset.</summary>
/// <param name="Offset">The zero-based index of the first supplied body row.</param>
/// <param name="TotalRows">The full number of body rows, excluding headings and footers.</param>
public readonly record struct MdTableBodyWindow(int Offset, int TotalRows);

/// <summary>A row keyed within its section.</summary>
/// <param name="Key">A stable key unique in the section.</param>
/// <param name="Cells">Cells in display order.</param>
public sealed record MdTableRowData(string Key, IReadOnlyList<MdTableCellData> Cells)
{
    /// <summary>Uses the Core highlight presentation.</summary>
    public bool Highlight { get; init; }

    /// <summary>Plain text in the expanded row slot. Null omits disclosure.</summary>
    public string? Details { get; init; }

    /// <summary>The committed disclosure state.</summary>
    public bool Expanded { get; init; }
}

/// <summary>A text cell keyed within its row.</summary>
/// <param name="Key">A stable key unique in the row.</param>
/// <param name="Text">Plain text displayed in the cell.</param>
public sealed record MdTableCellData(string Key, string Text)
{
    /// <summary>Horizontal alignment.</summary>
    public MdTableCellAlign Align { get; init; } = MdTableCellAlign.Start;

    /// <summary>Uses the Core numeric presentation.</summary>
    public bool Numeric { get; init; }

    /// <summary>Truncates text on one line when it exceeds the cell width.</summary>
    public bool Ellipsis { get; init; }

    /// <summary>Uses the rowheader role in a body or footer row. Header-group cells are column headers.</summary>
    public bool RowHeader { get; init; }

    /// <summary>A sort control in a header cell.</summary>
    public MdTableSortLabelData? SortLabel { get; init; }

    /// <summary>A disclosure control inside a body cell.</summary>
    public MdTableExpandToggleData? ExpandToggle { get; init; }

    /// <summary>A Core selection checkbox's accessible name.</summary>
    public string? SelectionLabel { get; init; }
}

/// <summary>Presentation of the inner Core table in <c>MdTableContainer</c>.</summary>
public sealed record MdTableSettings
{
    /// <summary>Accessible table name. Defaults to the caption or Core's fallback.</summary>
    public string Label { get; init; } = "";

    /// <summary>Visible caption.</summary>
    public string Caption { get; init; } = "";

    /// <summary>Accessible summary of the table's structure.</summary>
    public string Summary { get; init; } = "";

    /// <summary>Minimum table width, for example <c>42rem</c>.</summary>
    public string MinWidth { get; init; } = "";

    /// <summary>CSS grid column template. Takes precedence over <see cref="Columns"/>.</summary>
    public string ColumnTemplate { get; init; } = "";

    /// <summary>Number of equally sized columns. Zero uses the first row's cell count.</summary>
    public int Columns { get; init; }

    /// <summary>Alternates body row background colors.</summary>
    public bool Striped { get; init; }

    /// <summary>Hides dividers between rows.</summary>
    public bool NoDividers { get; init; }
}

internal enum TableSection { Head, Body, Foot }

internal static class TableSnapshot
{
    internal static IReadOnlyList<ChildEntry> Create(MdTableData? data,
        IReadOnlyList<TableSectionDeclaration> declarations, MdTableSortState? sort = null, MdTableSelectionMode selection = MdTableSelectionMode.None,
        MdTableSettings? settings = null, MdTableToolbar? toolbar = null, MdTablePagination? pagination = null)
    {
        if (settings is { Columns: < 0 })
        {
            throw new ArgumentOutOfRangeException(nameof(settings), "Table columns must be nonnegative.");
        }

        var window = data?.BodyWindow;
        if (window is { } range &&
            (range.Offset < 0 || range.TotalRows <= 0 ||
             data!.Body is not { Count: > 0 } body || body.Count > range.TotalRows - range.Offset))
        {
            throw new ArgumentOutOfRangeException(nameof(data), "The supplied body must be a nonempty contiguous subset within the total body row count.");
        }

        var entries = new List<ChildEntry>(7);
        if (sort is { Direction: not MdTableSortDirection.None } || selection != MdTableSelectionMode.None)
        {
            entries.Add(Entry("controls", json =>
            {
                json.WriteString("sortBy", sort?.Column ?? "");
                json.WriteString("sortOrder", sort?.CoreDirection ?? "none");
                json.WriteString("selection", selection switch
                {
                    MdTableSelectionMode.None => "none",
                    MdTableSelectionMode.Single => "single",
                    MdTableSelectionMode.Multiple => "multiple",
                    _ => throw new ArgumentOutOfRangeException(nameof(selection)),
                });
            }));
        }
        if (toolbar is not null) entries.Add(Entry("toolbar", toolbar.Write));
        if (pagination is not null) entries.Add(Entry("pagination", pagination.Write));
        if (settings is not null)
        {
            entries.Add(Entry("table", json =>
            {
                json.WriteString("label", settings.Label);
                json.WriteString("caption", settings.Caption);
                json.WriteString("summary", settings.Summary);
                json.WriteString("minWidth", settings.MinWidth);
                json.WriteString("columnTemplate", settings.ColumnTemplate);
                json.WriteNumber("columns", settings.Columns);
                json.WriteBoolean("striped", settings.Striped);
                json.WriteBoolean("noDividers", settings.NoDividers);
            }));
        }

        foreach (var section in new[] { TableSection.Head, TableSection.Body, TableSection.Foot })
        {
            IReadOnlyList<MdTableRowData>? rows;
            if (data is not null)
            {
                rows = section switch { TableSection.Head => data.Head, TableSection.Body => data.Body, _ => data.Foot };
            }
            else
            {
                var declarationsOfKind = declarations.Where(item => item.Kind == section).ToArray();
                if (declarationsOfKind.Length > 1)
                {
                    throw new InvalidOperationException("Declare at most one head, body, and foot per table.");
                }
                rows = declarationsOfKind.SingleOrDefault()?.ReadRows();
            }

            if (rows is not null)
            {
                var key = section.ToString().ToLowerInvariant();
                entries.Add(Entry(key, json =>
                {
                    if (section == TableSection.Body && window is { } bodyWindow)
                    {
                        json.WriteStartObject("window");
                        json.WriteNumber("offset", bodyWindow.Offset);
                        json.WriteNumber("totalRows", bodyWindow.TotalRows);
                        json.WriteEndObject();
                    }
                    WriteRows(json, rows, section, selection);
                }));
            }
        }

        return entries;
    }


    private static void WriteRows(Utf8JsonWriter json, IReadOnlyList<MdTableRowData> rows, TableSection section,
        MdTableSelectionMode selection)
    {
        var rowKeys = new HashSet<string>(StringComparer.Ordinal);
        json.WriteStartArray("rows");
        foreach (var row in rows)
        {
            ArgumentNullException.ThrowIfNull(row);
            RequireKey(row.Key, rowKeys, "row");
            json.WriteStartObject();
            json.WriteString("key", row.Key);
            json.WriteBoolean("highlight", row.Highlight);
            if (section != TableSection.Body && (row.Details is not null || row.Expanded) ||
                row.Expanded && row.Details is null)
                throw new ArgumentException("Only a body row with Details can be expanded.");
            json.WriteString("details", row.Details);
            json.WriteBoolean("expanded", row.Expanded);
            var cellKeys = new HashSet<string>(StringComparer.Ordinal);
            json.WriteStartArray("cells");
            foreach (var cell in row.Cells)
            {
                ArgumentNullException.ThrowIfNull(cell);
                RequireKey(cell.Key, cellKeys, "cell");
                json.WriteStartObject();
                json.WriteString("key", cell.Key);
                json.WriteString("text", cell.Text ?? "");
                json.WriteString("align", CellAlignment(cell.Align));
                json.WriteBoolean("numeric", cell.Numeric);
                json.WriteBoolean("ellipsis", cell.Ellipsis);
                json.WriteBoolean("rowHeader", cell.RowHeader);
                WriteControl(json, cell, row, section, selection);
                json.WriteEndObject();
            }
            json.WriteEndArray();
            json.WriteEndObject();
        }
        json.WriteEndArray();
    }

    private static void WriteControl(Utf8JsonWriter json, MdTableCellData cell, MdTableRowData row,
        TableSection section, MdTableSelectionMode selection)
    {
        var count = (cell.SortLabel is null ? 0 : 1) + (cell.ExpandToggle is null ? 0 : 1) +
            (cell.SelectionLabel is null ? 0 : 1);
        if (count > 1) throw new ArgumentException("A table cell can supply one control.");
        if (cell.SortLabel is { } sort)
        {
            if (section != TableSection.Head || string.IsNullOrWhiteSpace(sort.Column) ||
                string.IsNullOrWhiteSpace(sort.Label) || sort.Density is < -4 or > 0)
                throw new ArgumentException("Sort labels require a column and accessible label in a header cell.");
            json.WriteStartObject("sort");
            json.WriteString("column", sort.Column);
            json.WriteString("label", sort.Label);
            json.WriteBoolean("disabled", sort.Disabled);
            json.WriteString("defaultOrder", sort.DefaultOrder);
            json.WriteString("iconPosition", sort.IconPosition);
            json.WriteString("icon", sort.Icon);
            json.WriteString("inactiveIcon", sort.InactiveIcon);
            json.WriteString("sortedAscendingLabel", sort.SortedAscendingLabel);
            json.WriteString("sortedDescendingLabel", sort.SortedDescendingLabel);
            json.WriteNumber("density", sort.Density);
            json.WriteEndObject();
        }
        else if (cell.ExpandToggle is { } expand)
        {
            if (section != TableSection.Body || row.Details is null || string.IsNullOrWhiteSpace(expand.ButtonLabel))
                throw new ArgumentException("A disclosure needs a named toggle inside a body row with Details.");
            json.WriteStartObject("expand");
            json.WriteString("buttonLabel", expand.ButtonLabel);
            json.WriteString("icon", expand.Icon);
            json.WriteEndObject();
        }
        else if (cell.SelectionLabel is { } label && selection != MdTableSelectionMode.None)
        {
            if (section == TableSection.Foot || string.IsNullOrWhiteSpace(label))
                throw new ArgumentException("A selection checkbox needs a name in a header or body cell.");
            json.WriteString("select", label);
        }
    }

    private static void RequireKey(string key, HashSet<string> keys, string kind)
    {
        if (string.IsNullOrEmpty(key) || !ProtocolValidator.IsWellFormed(key) || !keys.Add(key))
        {
            throw new ArgumentException($"Each table {kind} requires a well-formed nonempty key unique within its parent.");
        }
    }

    private static string CellAlignment(MdTableCellAlign align) => MdTableCell.ToCoreLiteral(align);

    internal static ChildEntry Entry(string key, Action<Utf8JsonWriter> write)
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            write(json);
            json.WriteEndObject();
        }
        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return new(key, document.RootElement.Clone());
    }
}
