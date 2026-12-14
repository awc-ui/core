using Awc.Blazor.Internal.Components;
using Awc.Blazor.Prerendering;

namespace Awc.Blazor.Components;

public sealed partial class MdTable
{
    internal override Task PreparePrerenderAsync() => Data is null
        ? _declarations.PreparePrerenderAsync() : Task.CompletedTask;

    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-table", Presentation(), children:
            TableSnapshot.Create(Data, _declarations.Sections, Sort, Selection));
    }
}

public sealed partial class MdTableContainer
{
    private readonly TaskCompletionSource _toolbarPrerenderPass = new(TaskCreationOptions.RunContinuationsAsynchronously);
    private readonly TaskCompletionSource _paginationPrerenderPass = new(TaskCreationOptions.RunContinuationsAsynchronously);

    internal override Task PreparePrerenderAsync() => Task.WhenAll(
        Data is null ? _declarations.PreparePrerenderAsync() : Task.CompletedTask,
        _toolbarPrerenderPass.Task, _paginationPrerenderPass.Task);

    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-table-container", Presentation(), children: BuildSnapshot());
    }
}
