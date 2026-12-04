using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <summary>A keyed crumb in an ordered trail. The last crumb is the current page.</summary>
/// <param name="Key">A stable, unique key within the trail.</param>
/// <param name="Label">The visible text of the crumb.</param>
public sealed record MdBreadcrumbItemData(string Key, string Label)
{
    /// <summary>The native link destination. An empty value renders plain text.</summary>
    public string Href { get; init; } = "";

    /// <summary>The native anchor target.</summary>
    public string Target { get; init; } = "";

    /// <summary>The native anchor relationship.</summary>
    public string Rel { get; init; } = "";

    /// <summary>Optional Material Symbols glyph.</summary>
    public string Icon { get; init; } = "";

    /// <summary>Whether the crumb is rendered without a navigable link.</summary>
    public bool Disabled { get; init; }

    /// <summary>The local Core density rung.</summary>
    public int Density { get; init; }

    /// <summary>Leaves eligible same-tab links to the browser's native navigation.</summary>
    public bool DisableEnhancedNavigation { get; init; }
}

public sealed partial class MdBreadcrumbItem : IDisposable
{
    private OrderedChildCollector<BreadcrumbItemRegistration>? _collector;

    /// <summary>A stable key within the trail. Defaults to the declaration position.</summary>
    [Parameter] public string? Key { get; set; }

    /// <summary>Leaves eligible same-tab links to the browser's native navigation.</summary>
    [Parameter] public bool DisableEnhancedNavigation { get; set; }

    [CascadingParameter] private OrderedChildCollector<BreadcrumbItemRegistration>.RenderPass? CollectionPass { get; set; }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (!ReferenceEquals(CollectionPass?.Collector, _collector))
        {
            Dispose();
            _collector = CollectionPass?.Collector;
        }

        CollectionPass?.Register(this, new(new(Key ?? "", Label ?? "")
        {
            Href = Href, Target = Target, Rel = Rel, Icon = Icon,
            Disabled = Disabled, Density = Density, DisableEnhancedNavigation = DisableEnhancedNavigation,
        }, OnMdSelect));
    }

    /// <inheritdoc />
    public void Dispose()
    {
        var collector = _collector;
        _collector = null;
        collector?.Unregister(this);
    }

    internal static ChildEntry SnapshotCrumb(MdBreadcrumbItemData item)
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteString("label", item.Label);
            json.WriteString("href", item.Href ?? "");
            json.WriteString("target", item.Target ?? "");
            json.WriteString("rel", item.Rel ?? "");
            json.WriteString("icon", item.Icon ?? "");
            json.WriteBoolean("disabled", item.Disabled);
            json.WriteBoolean("disableEnhancedNavigation", item.DisableEnhancedNavigation);
            json.WriteNumber("density", item.Density);
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return new(item.Key, document.RootElement.Clone());
    }
}

internal sealed record BreadcrumbItemRegistration(
    MdBreadcrumbItemData Data, EventCallback<MdBreadcrumbItemSelectEventArgs> Select);
