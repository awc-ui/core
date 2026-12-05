using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Internal.Components;

// Owns no DOM. Each refresh is a component lifecycle task, so static rendering waits for
// both declaration changes and the provider, including changes while an older call is pending.
internal sealed class CatalogPrerenderContent : ComponentBase, IDisposable
{
    [Parameter] public Func<Task> Refresh { get; set; } = default!;
    [Parameter] public Func<string?> Html { get; set; } = default!;
    private long _version;
    private bool _disposed;

    protected override void OnParametersSet() => _version++;

    internal void Invalidate()
    {
        if (_disposed) return;
        _version++;
        StateHasChanged();
    }

    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        builder.AddMarkupContent(0, Html());
        builder.OpenComponent<RefreshPass>(1);
        builder.AddComponentParameter(2, nameof(RefreshPass.Owner), this);
        builder.AddComponentParameter(3, nameof(RefreshPass.Version), _version);
        builder.CloseComponent();
    }

    private async Task RefreshAsync(long version)
    {
        // Resume on the renderer dispatcher after the current synchronous declaration batch,
        // including nested collectors and disposals. Later registration changes invalidate again.
        await Task.Yield();
        if (_disposed || version != _version) return;
        await Refresh();
        if (!_disposed) StateHasChanged();
    }

    public void Dispose() => _disposed = true;

    private sealed class RefreshPass : ComponentBase
    {
        [Parameter] public CatalogPrerenderContent Owner { get; set; } = default!;
        [Parameter] public long Version { get; set; }
        private long _seen = -1;

        protected override Task OnParametersSetAsync()
        {
            if (_seen == Version) return Task.CompletedTask;
            _seen = Version;
            return Owner.RefreshAsync(Version);
        }
    }
}
