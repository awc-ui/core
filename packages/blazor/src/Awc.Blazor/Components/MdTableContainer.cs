using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>Owns its inner Core table. Declare head, body, and foot directly or supply <see cref="Data"/>.</remarks>
public sealed partial class MdTableContainer : IAsyncDisposable
{
    private readonly TableDeclarations _declarations;
    private TableInteractiveShell? _interactive;
    private bool _reportedBothSources;
    private readonly OrderedChildCollector<MdTableToolbar> _toolbar = new();
    private readonly OrderedChildCollector<MdTablePagination> _pagination = new();

    /// <summary>Creates a scrollable table with its own structural registrations.</summary>
    public MdTableContainer() => _declarations = new(() => { CatalogChanged(); _interactive?.RequestPublish(); });

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>Direct head, body, and foot declarations for the inner table.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <summary>An ordered, keyed alternative to direct declarations.</summary>
    [Parameter] public MdTableData? Data { get; set; }

    /// <summary>Presentation of the inner Core table.</summary>
    [Parameter] public MdTableSettings Table { get; set; } = new();

    /// <summary>The application-owned sort for the table.</summary>
    [Parameter] public MdTableSortState Sort { get; set; } = new("", MdTableSortDirection.None);

    /// <summary>The next proposed sort from a header control.</summary>
    [Parameter] public EventCallback<MdTableSortState> SortChanged { get; set; }

    /// <summary>Local Core row-selection behavior for the visible data.</summary>
    [Parameter] public MdTableSelectionMode Selection { get; set; }

    /// <summary>The requested expansion of a keyed body row.</summary>
    [Parameter] public EventCallback<MdTableExpansion> OnExpandRequest { get; set; }

    /// <summary>Selected visible row keys reported by Core.</summary>
    [Parameter] public EventCallback<MdTableSelection> OnSelectionChange { get; set; }

    /// <summary>Optional direct MdTableToolbar declaration above the table.</summary>
    [Parameter] public RenderFragment? Toolbar { get; set; }

    /// <summary>Optional direct MdTablePagination declaration below the table.</summary>
    [Parameter] public RenderFragment? Pagination { get; set; }

    /// <inheritdoc />
    protected override void OnParametersSet() => PrepareCatalogParameters();

    private void PrepareCatalogParameters()
    {
        TableInteractiveShell.CheckRenderer(RendererInfo, nameof(MdTableContainer));
        ArgumentNullException.ThrowIfNull(Sort);
        _ = Sort.CoreDirection;
        ArgumentNullException.ThrowIfNull(Table);
        if (Table.Columns < 0) throw new ArgumentOutOfRangeException(nameof(Table), "Table columns must be nonnegative.");
        TableInteractiveShell.CheckSources(Data, ChildContent, Diagnostics, ref _reportedBothSources);
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (RendererInfo.IsInteractive)
        {
            _interactive ??= new(this, Services, Presentation, BuildSnapshot, command => TableControlCommands.Dispatch(command, SortChanged, OnExpandRequest, OnSelectionChange,
                    _pagination.DeclaredChildren.SingleOrDefault()?.ValueChanged ?? default),
                InvokeAsync, DispatchExceptionAsync, StateHasChanged);
        }

        RenderShell(builder, _interactive?.AttachId);
        if ((_interactive is not null || !RendererInfo.IsInteractive) && Data is null)
        {
            builder.AddContent(10, _declarations.Render(ChildContent));
        }
        if (_interactive is not null || !RendererInfo.IsInteractive)
        {
            builder.AddContent(20, _toolbar.RenderChildren<MdTableToolbar>(Toolbar, static child => child,
                () => { CatalogChanged(); _interactive?.RequestPublish(); _toolbarPrerenderPass.TrySetResult(); }, directOnly: true));
            builder.AddContent(21, _pagination.RenderChildren<MdTablePagination>(Pagination, static child => child,
                () => { CatalogChanged(); _interactive?.RequestPublish(); _paginationPrerenderPass.TrySetResult(); }, directOnly: true));
        }
    }

    private IReadOnlyList<Awc.Blazor.Internal.Protocol.ChildEntry> BuildSnapshot() =>
        TableSnapshot.Create(Data, _declarations.Sections, Sort, Selection, Table,
            _toolbar.DeclaredChildren.SingleOrDefault(), _pagination.DeclaredChildren.SingleOrDefault());

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);

    private JsonElement Presentation() => SnapshotActionChannel.CreatePresentation(AdditionalAttributes,
        false, null, WritePresentationProperties, WritePresentationSlots);

    /// <inheritdoc />
    protected override Task OnAfterRenderAsync(bool firstRender) =>
        _interactive?.AfterRenderAsync(firstRender) ?? Task.CompletedTask;

    /// <inheritdoc />
    public ValueTask DisposeAsync()
    {
        Dispose();
        return _interactive?.DisposeAsync() ?? ValueTask.CompletedTask;
    }
}
