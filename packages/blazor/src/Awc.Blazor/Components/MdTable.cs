using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

public sealed partial class MdTable : IAsyncDisposable
{
    private readonly TableDeclarations _declarations;
    private TableInteractiveShell? _interactive;
    private bool _reportedBothSources;

    /// <summary>Creates a root table with its own structural registrations.</summary>
    public MdTable() => _declarations = new(() => { CatalogChanged(); _interactive?.RequestPublish(); });

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>Direct head, body, and foot declarations.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <summary>An ordered, keyed alternative to direct declarations. Use Data when reordering rows.</summary>
    [Parameter] public MdTableData? Data { get; set; }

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

    /// <inheritdoc />
    protected override void OnParametersSet() => PrepareCatalogParameters();

    private void PrepareCatalogParameters()
    {
        TableInteractiveShell.CheckRenderer(RendererInfo, nameof(MdTable));
        ArgumentNullException.ThrowIfNull(Sort);
        _ = Sort.CoreDirection;
        if (Columns < 0) throw new ArgumentOutOfRangeException(nameof(Columns));
        TableInteractiveShell.CheckSources(Data, ChildContent, Diagnostics, ref _reportedBothSources);
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (RendererInfo.IsInteractive)
        {
            _interactive ??= new(this, Services, Presentation, () => TableSnapshot.Create(Data, _declarations.Sections, Sort, Selection),
                command => TableControlCommands.Dispatch(command, SortChanged, OnExpandRequest, OnSelectionChange),
                InvokeAsync, DispatchExceptionAsync, StateHasChanged);
        }

        RenderShell(builder, _interactive?.AttachId);
        if ((_interactive is not null || !RendererInfo.IsInteractive) && Data is null)
        {
            builder.AddContent(10, _declarations.Render(ChildContent));
        }
    }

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

internal sealed class TableInteractiveShell : IAsyncDisposable
{
    private readonly TableCommandGuards _guards = new();
    private readonly SnapshotActionChannel _channel;
    private readonly Func<Func<Task>, Task> dispatch;
    private readonly Func<Exception, Task> fail;

    internal TableInteractiveShell(
        MdComponentBase owner,
        IServiceProvider services,
        Func<JsonElement> presentation,
        Func<IReadOnlyList<ChildEntry>> children,
        Func<CommandMessage, Task> commands,
        Func<Func<Task>, Task> dispatch,
        Func<Exception, Task> fail,
        Action render)
    {
        this.dispatch = dispatch;
        this.fail = fail;
        _channel = new(owner, services, presentation, command => dispatch(() =>
        {
            if (_disposed) return Task.CompletedTask;
            // Read the renderer's current declarations even if its next
            // snapshot has not reached the browser yet.
            _guards.Refresh(children());
            return _guards.Admits(command) ? commands(command) : Task.CompletedTask;
        }), fail, render, buildChildren: () => _guards.Stamp(children()));
    }

    private bool _queued;
    private bool _disposed;

    internal string? AttachId => _channel.AttachId;

    internal Task AfterRenderAsync(bool firstRender) => _channel.AfterRenderAsync(firstRender);

    internal static void CheckRenderer(RendererInfo renderer, string name)
    {
        if (renderer.IsInteractive && renderer.Name != "Server")
        {
            throw new InvalidOperationException($"{name} requires an active Interactive Server renderer.");
        }
    }

    internal static void CheckSources(MdTableData? data, RenderFragment? content, IAwcDiagnostics diagnostics, ref bool reported)
    {
        var both = data is not null && content is not null;
        if (both && !reported) diagnostics.TableBothSources();
        reported = both;
    }

    internal void RequestPublish()
    {
        if (_disposed || _queued) return;
        _queued = true;
        _ = dispatch(async () =>
        {
            // Complete the component render batch before reading any nested row or cell registrations.
            await Task.Yield();
            _queued = false;
            if (_disposed) return;
            try
            {
                await _channel.AfterRenderAsync(firstRender: false);
            }
            catch (Exception error)
            {
                await fail(error);
            }
        });
    }

    public ValueTask DisposeAsync()
    {
        _disposed = true;
        return _channel.DisposeAsync();
    }
}
