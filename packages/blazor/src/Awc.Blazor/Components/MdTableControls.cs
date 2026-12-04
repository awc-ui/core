using System.Globalization;
using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <summary>The direction of an application-owned sort.</summary>
public enum MdTableSortDirection
{
    /// <summary>No active sort.</summary>
    None,
    /// <summary>Ascending order.</summary>
    Ascending,
    /// <summary>Descending order.</summary>
    Descending,
}

/// <summary>One committed or proposed sort. An empty column and None clear sorting.</summary>
public sealed record MdTableSortState(string Column, MdTableSortDirection Direction)
{
    internal string CoreDirection => Direction switch
    {
        MdTableSortDirection.None when Column == "" => "none",
        MdTableSortDirection.Ascending when !string.IsNullOrWhiteSpace(Column) => "asc",
        MdTableSortDirection.Descending when !string.IsNullOrWhiteSpace(Column) => "desc",
        _ => throw new ArgumentException("Supply an active column and direction together, or clear both."),
    };

    internal static MdTableSortDirection Read(string? direction) => direction switch
    {
        "asc" => MdTableSortDirection.Ascending,
        "desc" => MdTableSortDirection.Descending,
        _ => MdTableSortDirection.None,
    };
}

/// <summary>Core's local row-selection mode.</summary>
public enum MdTableSelectionMode
{
    /// <summary>No row selection.</summary>
    None,
    /// <summary>At most one selected row.</summary>
    Single,
    /// <summary>Any number of visible rows may be selected.</summary>
    Multiple,
}

/// <summary>The stable keys of selected visible rows.</summary>
public sealed record MdTableSelection(string[] Keys);

/// <summary>A proposal to expand or collapse a keyed body row.</summary>
public sealed record MdTableExpansion(string Key, bool Expanded);

/// <summary>The page index and size form a single application-owned value.</summary>
public sealed record MdTablePageState(int Page, int RowsPerPage);

/// <summary>Sort control for an ordered-data header cell.</summary>
public sealed record MdTableSortLabelData(string Column, string Label, bool Disabled = false)
{
    internal string DefaultOrder { get; init; } = "asc";
    internal string IconPosition { get; init; } = "end";
    internal string Icon { get; init; } = "";
    internal string InactiveIcon { get; init; } = "always";
    internal string SortedAscendingLabel { get; init; } = "sorted ascending";
    internal string SortedDescendingLabel { get; init; } = "sorted descending";
    internal int Density { get; init; }
}

/// <summary>Expand control for an ordered-data body cell. The owning row supplies details and expanded state.</summary>
public sealed record MdTableExpandToggleData(string ButtonLabel = "Expand row", string Icon = "chevron_right");

internal interface ITableCellControl : IComponent
{
    MdTableCellData Apply(MdTableCellData cell);
}

internal sealed class TableControlRegistration<T> where T : class
{
    private OrderedChildCollector<T>? _owner;

    internal void Register(T control, OrderedChildCollector<T>.RenderPass? pass)
    {
        if (pass is null) throw new InvalidOperationException("Declare the table control directly in its owning slot or cell.");
        if (!ReferenceEquals(_owner, pass.Collector))
        {
            Unregister(control);
            _owner = pass.Collector;
        }
        pass.Register(control, control);
    }

    internal void Unregister(T control)
    {
        _owner?.Unregister(control);
        _owner = null;
    }
}

public sealed partial class MdTableSortLabel : ITableCellControl, IDisposable
{
    private readonly TableControlRegistration<ITableCellControl> _registration = new();
    [CascadingParameter] private OrderedChildCollector<ITableCellControl>.RenderPass? Parent { get; set; }
    /// <summary>The visible and accessible column control label.</summary>
    [Parameter, EditorRequired] public string Label { get; set; } = "";

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder) => _registration.Register(this, Parent);

    MdTableCellData ITableCellControl.Apply(MdTableCellData cell) => cell with
    {
        SortLabel = new(Column, Label, Disabled)
        {
            DefaultOrder = ToCoreLiteral(DefaultOrder), Icon = Icon, IconPosition = ToCoreLiteral(IconPosition),
            InactiveIcon = ToCoreLiteral(InactiveIcon), Density = Density,
            SortedAscendingLabel = SortedAscendingLabel, SortedDescendingLabel = SortedDescendingLabel,
        },
    };

    /// <inheritdoc />
    public void Dispose() => _registration.Unregister(this);
}

public sealed partial class MdTableExpandToggle : ITableCellControl, IDisposable
{
    private readonly TableControlRegistration<ITableCellControl> _registration = new();
    [CascadingParameter] private OrderedChildCollector<ITableCellControl>.RenderPass? Parent { get; set; }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder) => _registration.Register(this, Parent);

    MdTableCellData ITableCellControl.Apply(MdTableCellData cell) =>
        cell with { ExpandToggle = new(ButtonLabel, Icon) };

    /// <inheritdoc />
    public void Dispose() => _registration.Unregister(this);
}

public sealed partial class MdTablePagination : IDisposable
{
    private readonly string _commandOwner = Guid.NewGuid().ToString("N");
    private readonly TableControlRegistration<MdTablePagination> _registration = new();
    [CascadingParameter] private OrderedChildCollector<MdTablePagination>.RenderPass? Parent { get; set; }

    /// <summary>Zero-based page and its positive size. Update both together.</summary>
    [Parameter] public MdTablePageState Value { get; set; } = new(0, 10);
    /// <summary>A proposed page or page-size change.</summary>
    [Parameter] public EventCallback<MdTablePageState> ValueChanged { get; set; }

    /// <inheritdoc />
    protected override void OnParametersSet()
    {
        ArgumentNullException.ThrowIfNull(Value);
        if (Count < 0 || Value.RowsPerPage <= 0 || Value.Page < 0 ||
            Value.Page > Math.Max(0, (Count - 1) / Value.RowsPerPage) || Density is < -4 or > 0)
            throw new ArgumentOutOfRangeException(nameof(Value), "Supply a page inside the current count and a positive page size.");
        _ = ReadOptions();
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder) => _registration.Register(this, Parent);

    internal void Write(Utf8JsonWriter json)
    {
        json.WriteString("commandOwner", _commandOwner);
        json.WriteNumber("count", Count);
        json.WriteNumber("page", Value.Page);
        json.WriteNumber("rowsPerPage", Value.RowsPerPage);
        json.WriteString("rowsPerPageOptions", string.Join(",", ReadOptions()));
        json.WriteBoolean("showFirstLast", ShowFirstLast);
        json.WriteBoolean("compact", Compact);
        json.WriteBoolean("disabled", Disabled);
        json.WriteNumber("density", Density);
        json.WriteString("labelDisplayedRows", LabelDisplayedRows);
        json.WriteString("labelRowsPerPage", LabelRowsPerPage);
        json.WriteString("labelFirstPage", LabelFirstPage);
        json.WriteString("labelPreviousPage", LabelPreviousPage);
        json.WriteString("labelNextPage", LabelNextPage);
        json.WriteString("labelLastPage", LabelLastPage);
    }

    private IEnumerable<string> ReadOptions()
    {
        var values = (RowsPerPageOptions ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(option => int.TryParse(option, NumberStyles.None, CultureInfo.InvariantCulture, out var number) && number > 0
                ? number : throw new ArgumentException("Page-size options must be positive integers.", nameof(RowsPerPageOptions)))
            .Append(Value.RowsPerPage).Distinct();
        return values.Select(number => number.ToString(CultureInfo.InvariantCulture)).ToArray();
    }

    /// <inheritdoc />
    public void Dispose() => _registration.Unregister(this);
}

public sealed partial class MdTableToolbar : IDisposable
{
    private readonly TableControlRegistration<MdTableToolbar> _registration = new();
    [CascadingParameter] private OrderedChildCollector<MdTableToolbar>.RenderPass? Parent { get; set; }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder) => _registration.Register(this, Parent);

    internal void Write(Utf8JsonWriter json)
    {
        if (Density is < -4 or > 0) throw new ArgumentOutOfRangeException(nameof(Density));
        json.WriteString("headline", Headline);
        json.WriteString("supportingText", SupportingText);
        json.WriteString("labelSelected", LabelSelected);
        json.WriteBoolean("compact", Compact);
        json.WriteNumber("density", Density);
    }

    /// <inheritdoc />
    public void Dispose() => _registration.Unregister(this);
}

internal static class TableControlCommands
{
    internal static Task Dispatch(CommandMessage command, EventCallback<MdTableSortState> sort,
        EventCallback<MdTableExpansion> expand, EventCallback<MdTableSelection> select,
        EventCallback<MdTablePageState> page = default)
    {
        var payload = command.Payload;
        if (payload.ValueKind != JsonValueKind.Object) return Task.CompletedTask;
        return command.Name switch
        {
            "mdSortChange" when ReadString(payload, "column") is { } col &&
                ReadString(payload, "order") is "asc" or "desc" or "none" =>
                sort.InvokeAsync(new(col, MdTableSortState.Read(ReadString(payload, "order")))),
            "mdExpandRequest" when command.ChildKey is { } key &&
                payload.TryGetProperty("expanded", out var state) && state.ValueKind is JsonValueKind.True or JsonValueKind.False =>
                expand.InvokeAsync(new(key, state.GetBoolean())),
            "mdSelectionChange" when payload.TryGetProperty("keys", out var keys) && keys.ValueKind == JsonValueKind.Array &&
                keys.EnumerateArray().All(value => value.ValueKind == JsonValueKind.String) =>
                select.InvokeAsync(new(keys.EnumerateArray().Select(value => value.GetString()!).ToArray())),
            "mdPageChange" when ReadNumber(payload, "page") is >= 0 and int p && ReadNumber(payload, "rowsPerPage") is > 0 and int size =>
                page.InvokeAsync(new(p, size)),
            _ => Task.CompletedTask,
        };
    }

    private static string? ReadString(JsonElement payload, string key) =>
        payload.TryGetProperty(key, out var prop) && prop.ValueKind == JsonValueKind.String ? prop.GetString() : null;

    private static int? ReadNumber(JsonElement payload, string key) =>
        payload.TryGetProperty(key, out var prop) && prop.ValueKind == JsonValueKind.Number && prop.TryGetInt32(out var n)
            ? n : null;
}
