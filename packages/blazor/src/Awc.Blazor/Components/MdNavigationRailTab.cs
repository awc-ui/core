using System.Text.Json;
using System.Text.Json.Serialization;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

public sealed partial class MdNavigationRailTab : IDisposable
{
    private OrderedChildCollector<NavigationRailTabData>? _collector;

    /// <summary>Leaves eligible links to native anchor navigation.</summary>
    [Parameter] public bool DisableEnhancedNavigation { get; set; }

    [CascadingParameter] private OrderedChildCollector<NavigationRailTabData>.RenderPass? CollectionPass { get; set; }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (!ReferenceEquals(_collector, CollectionPass?.Collector))
        {
            Dispose();
            _collector = CollectionPass?.Collector;
        }

        CollectionPass?.Register(this, new(Value ?? "", Label ?? "", Icon ?? "", Href?.Trim() ?? "",
            Target ?? "", Badge, BadgeValue ?? "", Density, Disabled, DisableEnhancedNavigation));
    }

    /// <inheritdoc />
    public void Dispose()
    {
        var collector = _collector;
        _collector = null;
        collector?.Unregister(this);
    }
}

internal sealed record NavigationRailTabData(string Value, string Label, string Icon, string Href,
    string Target, bool Badge, string BadgeValue, int Density, bool Disabled, bool DisableEnhancedNavigation)
{
    internal ChildEntry ToSnapshotChild(bool active) => new(Value, JsonSerializer.SerializeToElement(
        new NavigationRailTabProjection(Label, Icon, Href, Target, Badge, BadgeValue, Density, Disabled,
            DisableEnhancedNavigation, active), NavigationRailTabJsonContext.Default.NavigationRailTabProjection));
}

internal sealed record NavigationRailTabProjection(string Label, string Icon, string Href, string Target, bool Badge,
    string BadgeValue, int Density, bool Disabled, bool DisableEnhancedNavigation, bool Active);

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(NavigationRailTabProjection))]
internal sealed partial class NavigationRailTabJsonContext : JsonSerializerContext;
