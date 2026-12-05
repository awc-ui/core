using Awc.Blazor.Internal.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

internal sealed record TabPanelRegistration(string Key, string Text);

public sealed partial class MdTabPanel : IDisposable
{
    private OrderedChildCollector<TabPanelRegistration>? _collector;

    [CascadingParameter] private OrderedChildCollector<TabPanelRegistration>.RenderPass? Pass { get; set; }

    /// <summary>The key of the associated tab.</summary>
    [Parameter, EditorRequired] public string Key { get; set; } = "";

    /// <summary>Plain text rendered by the native panel.</summary>
    [Parameter] public string Text { get; set; } = "";

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (Pass is not { } pass) throw new InvalidOperationException("MdTabPanel must be declared in MdTabPanels.");
        if (!ReferenceEquals(pass.Collector, _collector))
        {
            Dispose();
            _collector = pass.Collector;
        }

        pass.Register(this, new(Key, Text ?? ""));
    }

    /// <inheritdoc />
    public void Dispose()
    {
        _collector?.Unregister(this);
        _collector = null;
    }
}
