using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

public sealed partial class MdMenuItem : IMenuRegistration, IDisposable
{
    private readonly MenuRegistration _registration = new();

    [CascadingParameter] private OrderedChildCollector<IMenuRegistration>.RenderPass? CollectionPass { get; set; }

    /// <summary>A unique key within the menu tree.</summary>
    [Parameter, EditorRequired] public string Key { get; set; } = "";

    /// <summary>Rejects activation synchronously, before Core selection, closing, and command delivery.</summary>
    [Parameter] public bool CancelClick { get; set; }

    string IMenuRegistration.Instance => _registration.Instance;
    string IMenuRegistration.Tag => "awc-menu-item";
    IReadOnlyList<IMenuRegistration> IMenuRegistration.Children => [];

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder) => _registration.Report(this, CollectionPass);

    void IMenuRegistration.WriteAttributes(Utf8JsonWriter json)
    {
        MenuRegistration.Item(json, Headline, SupportingText, Badge, Density, Disabled, Divider, Gap, CancelClick);
        json.WriteString("trailing-text", TrailingText);
        json.WriteString("type", ToCoreLiteral(Type));
        json.WriteString("check-position", ToCoreLiteral(CheckPosition));
        MenuRegistration.Flag(json, "selected", Selected);
        MenuRegistration.Flag(json, "indeterminate", Indeterminate);
        MenuRegistration.Flag(json, "keep-open", KeepOpen);
    }

    Task IMenuRegistration.ActivateAsync(bool selected) => OnMdClick.InvokeAsync(new() { Key = Key, Selected = selected });

    /// <inheritdoc />
    public void Dispose() => _registration.Unregister(this);
}
