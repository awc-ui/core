using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

public sealed partial class MdSegmentedButton : IDisposable
{
    private OrderedChildCollector<SegmentedButtonData>? _collector;

    /// <summary>The accessible name, useful for an icon-only segment.</summary>
    [Parameter] public string? AriaLabel { get; set; }

    [CascadingParameter] private OrderedChildCollector<SegmentedButtonData>.RenderPass? CollectionPass { get; set; }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        var collector = CollectionPass?.Collector;
        if (!ReferenceEquals(_collector, collector))
        {
            Dispose();
            _collector = collector;
        }

        CollectionPass?.Register(this, new(Value ?? "", Label ?? "", AriaLabel ?? "", Icon ?? "",
            Disabled, SoftDisabled, NoCheckmark, Ripple, Density));
    }

    /// <inheritdoc />
    public void Dispose()
    {
        var collector = _collector;
        _collector = null;
        collector?.Unregister(this);
    }
}

internal sealed record SegmentedButtonData(string Value, string Label, string AriaLabel, string Icon,
    bool Disabled, bool SoftDisabled, bool NoCheckmark, bool Ripple, int Density)
{
    internal ChildEntry ToSnapshotChild()
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteString("label", Label);
            json.WriteString("ariaLabel", AriaLabel);
            json.WriteString("icon", Icon);
            json.WriteBoolean("disabled", Disabled);
            json.WriteBoolean("softDisabled", SoftDisabled);
            json.WriteBoolean("noCheckmark", NoCheckmark);
            json.WriteBoolean("ripple", Ripple);
            json.WriteNumber("density", Density);
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return new(Value, document.RootElement.Clone());
    }
}
