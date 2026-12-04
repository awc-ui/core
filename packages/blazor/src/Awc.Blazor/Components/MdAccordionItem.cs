using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

public sealed partial class MdAccordionItem : IDisposable
{
    private OrderedChildCollector<AccordionItemData>? _collector;

    /// <summary>The stable, unique key used by the parent accordion's expanded value.</summary>
    [Parameter, EditorRequired] public string Key { get; set; } = "";

    /// <summary>Plain text for the headline slot. Overrides Headline when provided.</summary>
    [Parameter] public string? HeadlineText { get; set; }

    /// <summary>Plain text for the panel's default slot.</summary>
    [Parameter] public string? ContentText { get; set; }

    [CascadingParameter] private OrderedChildCollector<AccordionItemData>.RenderPass? CollectionPass { get; set; }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        var collector = CollectionPass?.Collector;
        if (!ReferenceEquals(_collector, collector))
        {
            Dispose();
            _collector = collector;
        }

        CollectionPass?.Register(this, new(Key, Headline, HeadlineText, ContentText, SupportingText,
            Icon, Disabled, ContentMaxHeight, Density));
    }

    /// <inheritdoc />
    public void Dispose()
    {
        var collector = _collector;
        _collector = null;
        collector?.Unregister(this);
    }
}

internal sealed record AccordionItemData(string Key, string Headline, string? HeadlineText, string? ContentText,
    string SupportingText, string Icon, bool Disabled, string ContentMaxHeight, int Density)
{
    internal ChildEntry ToSnapshotChild()
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteString("headline", Headline ?? "");
            json.WriteString("headlineText", HeadlineText);
            json.WriteString("contentText", ContentText);
            json.WriteString("supportingText", SupportingText ?? "");
            json.WriteString("icon", Icon ?? "");
            json.WriteBoolean("disabled", Disabled);
            json.WriteString("contentMaxHeight", ContentMaxHeight ?? "");
            json.WriteNumber("density", Density);
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return new(Key, document.RootElement.Clone());
    }
}
