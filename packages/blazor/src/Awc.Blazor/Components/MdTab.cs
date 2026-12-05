using Awc.Blazor.Internal.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

public sealed partial class MdTab : IDisposable
{
    private OrderedChildCollector<MdTabData>? _collector;

    [CascadingParameter] private OrderedChildCollector<MdTabData>.RenderPass? Pass { get; set; }

    /// <summary>The unique, stable key of the tab and its panel.</summary>
    [Parameter, EditorRequired] public string Key { get; set; } = "";

    /// <summary>Plain text rendered in this tab's Shell-owned panel.</summary>
    [Parameter] public string PanelText { get; set; } = "";

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (Pass is not { } pass) throw new InvalidOperationException("MdTab must be a direct child of MdTabs.");
        if (!ReferenceEquals(pass.Collector, _collector))
        {
            Dispose();
            _collector = pass.Collector;
        }
        pass.Register(this, new(Key, Label, PanelText, Icon, Disabled, InlineIcon, Density));
    }

    /// <inheritdoc />
    public void Dispose()
    {
        _collector?.Unregister(this);
        _collector = null;
    }
}
