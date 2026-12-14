using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;


public sealed partial class MdSubMenuItem : IMenuRegistration, IDisposable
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

    /// <summary>Creates a branch with its own destination declarations.</summary>
    public MdSubMenuItem() => _children = new(() => Menu?.SchedulePublish());

    [CascadingParameter] private MdMenu? Menu { get; set; }
    [CascadingParameter] private OrderedChildCollector<IMenuRegistration>.RenderPass? CollectionPass { get; set; }

    /// <summary>A unique key within the menu tree.</summary>
    [Parameter, EditorRequired] public string Key { get; set; } = "";

    /// <summary>Direct declarations for the native submenu.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <summary>Rejects explicit click, Enter or Space activation before dispatch. Arrow and hover remain navigation.</summary>
    [Parameter] public bool CancelClick { get; set; }

    string IMenuRegistration.Instance => _registration.Instance;
    string IMenuRegistration.Tag => "awc-sub-menu-item";
    IReadOnlyList<IMenuRegistration> IMenuRegistration.Children => _children.DeclaredChildren;

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        _registration.Report(this, CollectionPass);
        builder.AddContent(0, _children.RenderChildren<IMenuRegistration>(ChildContent, static child => child, () => _prerenderPass.TrySetResult(), directOnly: true));
    }

    void IMenuRegistration.WriteAttributes(Utf8JsonWriter json)
    {
        MenuRegistration.Item(json, Headline, SupportingText, Badge, Density, Disabled, Divider, Gap, CancelClick);
        MenuRegistration.Number(json, "open-delay", OpenDelay);
        MenuRegistration.Number(json, "close-delay", CloseDelay);
    }

    Task IMenuRegistration.ActivateAsync(bool selected) => OnMdClick.InvokeAsync(new() { Key = Key });

    /// <inheritdoc />
    public void Dispose() => _registration.Unregister(this);
}
