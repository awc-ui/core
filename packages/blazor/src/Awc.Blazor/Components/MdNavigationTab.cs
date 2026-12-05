using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>A direct registration under an Interactive Server MdNavigationBar.</remarks>
public sealed partial class MdNavigationTab : IDisposable
{
    private OrderedChildCollector<MdNavigationTab>? _collector;
    private readonly string _instance = Guid.NewGuid().ToString("N");

    /// <summary>A unique identity among the destinations of the bar.</summary>
    [Parameter, EditorRequired] public string Key { get; set; } = "";

    /// <summary>The destination host's HTML id. Defaults to an id derived from the bar identity and Key.</summary>
    [Parameter] public string? Id { get; set; }

    /// <summary>Use the anchor's native navigation even for an internal same-tab link.</summary>
    [Parameter] public bool DisableEnhancedNavigation { get; set; }

    [CascadingParameter] private OrderedChildCollector<MdNavigationTab>.RenderPass? CollectionPass { get; set; }

    internal string Instance => _instance;

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (CollectionPass is not { } pass)
            throw new InvalidOperationException("MdNavigationTab requires a direct MdNavigationBar parent.");
        if (string.IsNullOrWhiteSpace(Key) || !ProtocolValidator.IsWellFormed(Key))
            throw new InvalidOperationException("Each MdNavigationTab requires a well-formed nonempty Key.");
        if (string.IsNullOrWhiteSpace(Label))
            throw new InvalidOperationException("Each MdNavigationTab requires a Label.");
        if (Id is { } id && (id.Length == 0 || id.Any(char.IsWhiteSpace) || !ProtocolValidator.IsWellFormed(id)))
            throw new InvalidOperationException("MdNavigationTab.Id must be a nonempty id without whitespace.");
        if (Density is < -4 or > 0) throw new ArgumentOutOfRangeException(nameof(Density));
        if (BadgeMax < 0) throw new ArgumentOutOfRangeException(nameof(BadgeMax));
        if (LabelBehavior is not (null or "always" or "selected" or "none"))
            throw new ArgumentOutOfRangeException(nameof(LabelBehavior));

        if (!ReferenceEquals(_collector, pass.Collector))
        {
            Dispose();
            _collector = pass.Collector;
        }
        pass.Register(this, this);
    }

    /// <inheritdoc />
    public void Dispose()
    {
        var previous = _collector;
        _collector = null;
        previous?.Unregister(this);
    }

    internal ChildEntry ToChild()
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteString("instance", _instance);
            json.WriteString("id", Id);
            json.WriteString("label", Label);
            json.WriteString("icon", Icon);
            json.WriteString("activeIcon", ActiveIcon);
            json.WriteBoolean("badge", Badge);
            json.WriteString("badgeValue", BadgeValue);
            json.WriteNumber("badgeMax", BadgeMax);
            json.WriteNumber("density", Density);
            json.WriteBoolean("disabled", Disabled);
            json.WriteBoolean("softDisabled", SoftDisabled);
            json.WriteString("labelBehavior", LabelBehavior);
            json.WriteString("href", Href);
            json.WriteString("target", Target);
            json.WriteBoolean("disableEnhancedNavigation", DisableEnhancedNavigation);
            json.WriteEndObject();
        }
        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return new(Key, document.RootElement.Clone());
    }
}
