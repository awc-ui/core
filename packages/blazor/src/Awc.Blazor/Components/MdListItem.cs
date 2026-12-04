using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <summary>A keyed Core row in an ordered <see cref="MdList.Items"/> collection.</summary>
/// <param name="Key">A stable, unique key within the owning list.</param>
/// <param name="Headline">The visible name of the row.</param>
public sealed record MdListItemData(string Key, string Headline)
{
    /// <summary>The native row behavior in a non-selection list.</summary>
    public MdListItemType Type { get; init; } = MdListItemType.Text;

    /// <summary>Optional overline above the headline.</summary>
    public string Overline { get; init; } = "";

    /// <summary>Optional text below the headline.</summary>
    public string SupportingText { get; init; } = "";

    /// <summary>Optional trailing text.</summary>
    public string TrailingSupportingText { get; init; } = "";

    /// <summary>Optional leading Material Symbols glyph.</summary>
    public string LeadingIcon { get; init; } = "";

    /// <summary>Optional trailing Material Symbols glyph.</summary>
    public string TrailingIcon { get; init; } = "";

    /// <summary>Number of text lines. Core can infer additional lines from populated text.</summary>
    public int Lines { get; init; } = 1;

    /// <summary>The destination of a link row.</summary>
    public string Href { get; init; } = "";

    /// <summary>The native link target.</summary>
    public string Target { get; init; } = "_self";

    /// <summary>Disables interaction and removes the row from keyboard navigation.</summary>
    public bool Disabled { get; init; }

    /// <summary>Disables activation while retaining keyboard focusability.</summary>
    public bool SoftDisabled { get; init; }

    /// <summary>The local Core density rung.</summary>
    public int Density { get; init; }
}

public sealed partial class MdListItem : IDisposable
{
    private OrderedChildCollector<ListItemRegistration>? _collector;
    private string? _implicitKey;

    /// <summary>Stable identity in the owning list. When omitted, a Razor-keyed declaration
    /// keeps its identity while that component is retained. Other declarations use their position.</summary>
    [Parameter] public string? Key { get; set; }

    internal string GetImplicitKey(HashSet<string> reserved)
    {
        while (_implicitKey is null || reserved.Contains(_implicitKey))
        {
            _implicitKey = "registration:" + Guid.NewGuid().ToString("N");
        }

        return _implicitKey;
    }

    [CascadingParameter] private OrderedChildCollector<ListItemRegistration>.RenderPass? CollectionPass { get; set; }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (!ReferenceEquals(CollectionPass?.Collector, _collector))
        {
            Dispose();
            _collector = CollectionPass?.Collector;
        }

        CollectionPass?.Register(this, new(new(Key ?? "", Headline)
        {
            Type = Type, Overline = Overline, SupportingText = SupportingText, TrailingSupportingText = TrailingSupportingText,
            LeadingIcon = LeadingIcon, TrailingIcon = TrailingIcon, Lines = Lines, Href = Href, Target = Target,
            Disabled = Disabled, SoftDisabled = SoftDisabled, Density = Density,
        }, OnMdClick, this));
    }

    /// <inheritdoc />
    public void Dispose()
    {
        var collector = _collector;
        _collector = null;
        collector?.Unregister(this);
    }

    internal static ChildEntry SnapshotRow(MdListItemData row, string version)
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteString("version", version);
            json.WriteString("type", ToCoreLiteral(row.Type));
            json.WriteString("headline", row.Headline);
            json.WriteString("overline", row.Overline ?? "");
            json.WriteString("supporting-text", row.SupportingText ?? "");
            json.WriteString("trailing-supporting-text", row.TrailingSupportingText ?? "");
            json.WriteString("leading-icon", row.LeadingIcon ?? "");
            json.WriteString("trailing-icon", row.TrailingIcon ?? "");
            json.WriteNumber("lines", row.Lines);
            json.WriteString("href", row.Href ?? "");
            json.WriteString("target", row.Target ?? "_self");
            json.WriteBoolean("disabled", row.Disabled);
            json.WriteBoolean("soft-disabled", row.SoftDisabled);
            json.WriteNumber("density", row.Density);
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return new(row.Key, document.RootElement.Clone());
    }
}

internal sealed record ListItemRegistration(MdListItemData Data, EventCallback<MdListItemClickEventArgs> Click,
    MdListItem? Component = null);
