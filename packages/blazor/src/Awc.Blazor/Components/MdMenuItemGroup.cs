using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;


public sealed partial class MdMenuItemGroup : IMenuRegistration, IDisposable
{
    private readonly MenuRegistration _registration = new();
    private readonly TaskCompletionSource _prerenderPass = new(TaskCreationOptions.RunContinuationsAsynchronously);
    Task IMenuRegistration.PrerenderReady => PreparePrerenderAsync();
    private async Task PreparePrerenderAsync()
    {
        await _prerenderPass.Task;
        await Task.WhenAll(_children.DeclaredChildren.Select(child => child.PrerenderReady));
    }
    private readonly OrderedChildCollector<IMenuRegistration> _children;

    /// <summary>Creates a group with direct typed item declarations.</summary>
    public MdMenuItemGroup() => _children = new(() => Menu?.SchedulePublish());

    [CascadingParameter] private MdMenu? Menu { get; set; }
    [CascadingParameter] private OrderedChildCollector<IMenuRegistration>.RenderPass? CollectionPass { get; set; }

    /// <summary>A unique key within the menu tree.</summary>
    [Parameter, EditorRequired] public string Key { get; set; } = "";

    /// <summary>Direct item or submenu declarations, in display order.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    string IMenuRegistration.Instance => _registration.Instance;
    string IMenuRegistration.Tag => "awc-menu-item-group";
    IReadOnlyList<IMenuRegistration> IMenuRegistration.Children => _children.DeclaredChildren;

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        _registration.Report(this, CollectionPass);
        builder.AddContent(0, _children.RenderChildren<IMenuRegistration>(ChildContent, static child => child, () => _prerenderPass.TrySetResult(), directOnly: true));
    }

    void IMenuRegistration.WriteAttributes(Utf8JsonWriter json)
    {
        if (Density is < -4 or > 0) throw new ArgumentOutOfRangeException(nameof(Density));
        json.WriteString("label", Label);
        MenuRegistration.Number(json, "density", Density);
    }

    Task IMenuRegistration.ActivateAsync(bool selected) => Task.CompletedTask;

    /// <inheritdoc />
    public void Dispose() => _registration.Unregister(this);
}
