using Awc.Blazor.Internal.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

internal sealed record TabPanelsRegistration(string Sizing, IReadOnlyList<TabPanelRegistration> Panels, Task PrerenderReady);

public sealed partial class MdTabPanels : IDisposable
{
    private readonly OrderedChildCollector<TabPanelRegistration> _children;
    private OrderedChildCollector<TabPanelsRegistration>.RenderPass? _registrationPass;
    private TabPanelsRegistration? _registration;
    private readonly TaskCompletionSource _prerenderPass = new(TaskCreationOptions.RunContinuationsAsynchronously);

    /// <summary>Creates a native tab panel declaration group.</summary>
    public MdTabPanels() => _children = new(Publish);

    [CascadingParameter] private OrderedChildCollector<TabPanelsRegistration>.RenderPass? Pass { get; set; }

    /// <summary>Direct MdTabPanel declarations keyed to the owning MdTabs.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (Pass is not { } pass) throw new InvalidOperationException("MdTabPanels must be declared in MdTabs.Panels.");
        if (!ReferenceEquals(pass.Collector, _registrationPass?.Collector))
        {
            _registrationPass?.Collector.Unregister(this);
        }

        _registrationPass = pass;
        Publish();
        if (ChildContent is not null)
        {
            builder.AddContent(0, _children.RenderChildren<MdTabPanel>(ChildContent, static panel => panel, () => { Publish(); _prerenderPass.TrySetResult(); }, directOnly: true));
        }
        else _prerenderPass.TrySetResult();
    }

    private void Publish()
    {
        if (_registrationPass is not { } pass) return;
        var panels = ChildContent is null ? [] : _children.DeclaredChildren;
        var sizing = ToCoreLiteral(Sizing);
        if (_registration is not { } current || current.Sizing != sizing || !current.Panels.SequenceEqual(panels))
        {
            _registration = new(sizing, panels, _prerenderPass.Task);
        }
        pass.Register(this, _registration);
    }

    /// <inheritdoc />
    public void Dispose()
    {
        var pass = _registrationPass;
        _registrationPass = null;
        pass?.Collector.Unregister(this);
    }
}
