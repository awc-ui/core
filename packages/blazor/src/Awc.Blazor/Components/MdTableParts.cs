using Awc.Blazor.Internal.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

internal sealed class TableDeclarations(Action changed)
{
    private static readonly HashSet<Type> SectionTypes = [typeof(MdTableHead), typeof(MdTableBody), typeof(MdTableFoot)];
    private readonly OrderedChildCollector<TableSectionDeclaration> _sections = new(changed);

    private readonly TaskCompletionSource _prerenderPass = new(TaskCreationOptions.RunContinuationsAsynchronously);
    internal async Task PreparePrerenderAsync()
    {
        await _prerenderPass.Task;
        await Task.WhenAll(Sections.Select(section => section.PreparePrerenderAsync()));
    }

    internal IReadOnlyList<TableSectionDeclaration> Sections => _sections.DeclaredChildren;

    internal RenderFragment Render(RenderFragment? content) => builder =>
    {
        builder.OpenComponent<CascadingValue<TableDeclarations>>(0);
        builder.AddComponentParameter(1, nameof(CascadingValue<TableDeclarations>.Value), this);
        builder.AddComponentParameter(2, nameof(CascadingValue<TableDeclarations>.IsFixed), true);
        builder.AddComponentParameter(3, nameof(CascadingValue<TableDeclarations>.ChildContent),
            _sections.RenderChildren<IComponent>(content, static child => child, () => _prerenderPass.TrySetResult(), directTypes: SectionTypes));
        builder.CloseComponent();
    };

    internal void Changed() => changed();
}

internal sealed class TableSectionDeclaration(TableSection kind) : IDisposable
{
    private OrderedChildCollector<TableSectionDeclaration>? _parent;
    private object? _owner;
    private TableDeclarations? _root;
    private readonly OrderedChildCollector<MdTableRow> _rows = new();

    private readonly TaskCompletionSource _prerenderPass = new(TaskCreationOptions.RunContinuationsAsynchronously);
    internal async Task PreparePrerenderAsync()
    {
        await _prerenderPass.Task;
        await Task.WhenAll(_rows.DeclaredChildren.Select(row => row.PreparePrerenderAsync()));
    }

    internal TableSection Kind => kind;
    internal IReadOnlyList<MdTableRowData> ReadRows() => _rows.DeclaredChildren.Select(row => row.ReadRow()).ToArray();

    internal void Render(RenderTreeBuilder builder, object owner, TableDeclarations? root,
        OrderedChildCollector<TableSectionDeclaration>.RenderPass? pass, RenderFragment? content)
    {
        if (root is null || pass is null)
        {
            throw new InvalidOperationException("A table section must be a direct child of a table or table container.");
        }
        if (!ReferenceEquals(_parent, pass.Collector))
        {
            Dispose();
            _parent = pass.Collector;
        }
        _owner = owner;
        _root = root;
        pass.Register(owner, this);
        builder.AddContent(0, _rows.RenderChildren<MdTableRow>(content, static row => row, () => { root.Changed(); _prerenderPass.TrySetResult(); }, directOnly: true));
    }

    public void Dispose()
    {
        if (_owner is { } owner)
        {
            _parent?.Unregister(owner);
            _root?.Changed();
        }

        _owner = null;
        _root = null;
        _parent = null;
    }
}

public sealed partial class MdTableHead : IDisposable
{
    private readonly TableSectionDeclaration _section = new(TableSection.Head);
    [CascadingParameter] private TableDeclarations? Root { get; set; }
    [CascadingParameter] private OrderedChildCollector<TableSectionDeclaration>.RenderPass? Parent { get; set; }

    /// <summary>Direct <see cref="MdTableRow"/> registrations.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder) => _section.Render(builder, this, Root, Parent, ChildContent);

    /// <inheritdoc />
    public void Dispose() => _section.Dispose();
}

public sealed partial class MdTableBody : IDisposable
{
    private readonly TableSectionDeclaration _section = new(TableSection.Body);
    [CascadingParameter] private TableDeclarations? Root { get; set; }
    [CascadingParameter] private OrderedChildCollector<TableSectionDeclaration>.RenderPass? Parent { get; set; }

    /// <summary>Direct <see cref="MdTableRow"/> registrations.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder) => _section.Render(builder, this, Root, Parent, ChildContent);

    /// <inheritdoc />
    public void Dispose() => _section.Dispose();
}

public sealed partial class MdTableFoot : IDisposable
{
    private readonly TableSectionDeclaration _section = new(TableSection.Foot);
    [CascadingParameter] private TableDeclarations? Root { get; set; }
    [CascadingParameter] private OrderedChildCollector<TableSectionDeclaration>.RenderPass? Parent { get; set; }

    /// <summary>Direct <see cref="MdTableRow"/> registrations.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder) => _section.Render(builder, this, Root, Parent, ChildContent);

    /// <inheritdoc />
    public void Dispose() => _section.Dispose();
}

public sealed partial class MdTableRow : IDisposable
{
    private readonly OrderedChildCollector<MdTableCell> _cells = new();
    private readonly TaskCompletionSource _prerenderPass = new(TaskCreationOptions.RunContinuationsAsynchronously);
    internal async Task PreparePrerenderAsync()
    {
        await _prerenderPass.Task;
        await Task.WhenAll(_cells.DeclaredChildren.Select(cell => cell.PreparePrerenderAsync()));
    }
    private OrderedChildCollector<MdTableRow>? _parent;
    [CascadingParameter] private TableDeclarations? Root { get; set; }
    [CascadingParameter] private OrderedChildCollector<MdTableRow>.RenderPass? Parent { get; set; }

    /// <summary>The stable key of the row in its section.</summary>
    [Parameter, EditorRequired] public string Key { get; set; } = "";

    /// <summary>Direct <see cref="MdTableCell"/> registrations.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (Root is null || Parent is not { } pass)
        {
            throw new InvalidOperationException("MdTableRow must be a direct child of a table section.");
        }
        if (!ReferenceEquals(_parent, pass.Collector))
        {
            _parent?.Unregister(this);
            _parent = pass.Collector;
        }
        pass.Register(this, this);
        builder.AddContent(0, _cells.RenderChildren<MdTableCell>(ChildContent, static cell => cell, () => { Root.Changed(); _prerenderPass.TrySetResult(); }, directOnly: true));
    }

    /// <summary>Plain text in the expanded row slot. Null omits the disclosure section.</summary>
    [Parameter] public string? Details { get; set; }

    /// <summary>The committed body row disclosure state.</summary>
    [Parameter] public bool Expanded { get; set; }

    internal MdTableRowData ReadRow() =>
        new(Key, _cells.DeclaredChildren.Select((cell, index) => cell.ReadCell(index)).ToArray())
        { Highlight = Highlight, Details = Details, Expanded = Expanded };

    /// <inheritdoc />
    public void Dispose()
    {
        _parent?.Unregister(this);
        _parent = null;
        Root?.Changed();
    }
}

public sealed partial class MdTableCell : IDisposable
{
    private OrderedChildCollector<MdTableCell>? _parent;
    private static readonly HashSet<Type> ControlTypes = [typeof(MdTableSortLabel), typeof(MdTableExpandToggle)];
    private readonly OrderedChildCollector<ITableCellControl> _controls = new();
    private readonly TaskCompletionSource _prerenderPass = new(TaskCreationOptions.RunContinuationsAsynchronously);
    internal Task PreparePrerenderAsync() => _prerenderPass.Task;
    [CascadingParameter] private TableDeclarations? Root { get; set; }
    [CascadingParameter] private OrderedChildCollector<MdTableCell>.RenderPass? Parent { get; set; }

    /// <summary>The stable key within the row. When omitted, the declaration position is used.</summary>
    [Parameter] public string? Key { get; set; }

    /// <summary>One direct MdTableSortLabel or MdTableExpandToggle declaration.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <summary>Creates a Core selection checkbox with this accessible name.</summary>
    [Parameter] public string? SelectionLabel { get; set; }

    /// <summary>Uses a row heading in a body or footer row.</summary>
    [Parameter] public bool RowHeader { get; set; }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (Root is null || Parent is not { } pass)
        {
            throw new InvalidOperationException("MdTableCell must be a direct child of MdTableRow.");
        }
        if (!ReferenceEquals(_parent, pass.Collector))
        {
            _parent?.Unregister(this);
            _parent = pass.Collector;
        }
        pass.Register(this, this);
        Root.Changed();
        if (ChildContent is not null || _controls.DeclaredChildren.Count > 0)
            builder.AddContent(0, _controls.RenderChildren<ITableCellControl>(ChildContent, static control => control,
                () => { Root.Changed(); _prerenderPass.TrySetResult(); }, directTypes: ControlTypes));
        else _prerenderPass.TrySetResult();
    }

    internal MdTableCellData ReadCell(int index)
    {
        var cell = new MdTableCellData(Key ?? FormattableString.Invariant($"position:{index}"), Text ?? "")
        { Align = Align, Ellipsis = Ellipsis, Numeric = Numeric, RowHeader = RowHeader, SelectionLabel = SelectionLabel };
        return _controls.DeclaredChildren.SingleOrDefault()?.Apply(cell) ?? cell;
    }

    /// <inheritdoc />
    public void Dispose()
    {
        _parent?.Unregister(this);
        _parent = null;
        Root?.Changed();
    }
}
