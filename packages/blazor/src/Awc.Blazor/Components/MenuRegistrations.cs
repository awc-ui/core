using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;

namespace Awc.Blazor.Internal.Components;

internal interface IMenuRegistration : IComponent
{
    Task PrerenderReady => Task.CompletedTask;
    string Key { get; }
    string Instance { get; }
    string Tag { get; }
    IReadOnlyList<IMenuRegistration> Children { get; }
    void WriteAttributes(Utf8JsonWriter writer);
    Task ActivateAsync(bool selected);
}

internal sealed class MenuRegistration
{
    private OrderedChildCollector<IMenuRegistration>? _owner;
    internal string Instance { get; } = Guid.NewGuid().ToString("N");

    internal void Report(IMenuRegistration child, OrderedChildCollector<IMenuRegistration>.RenderPass? pass)
    {
        if (pass is null) throw new InvalidOperationException("Menu declarations require a direct menu collection.");
        if (!ReferenceEquals(pass.Collector, _owner))
        {
            Unregister(child);
            _owner = pass.Collector;
        }
        pass.Register(child, child);
    }

    internal void Unregister(IMenuRegistration child)
    {
        _owner?.Unregister(child);
        _owner = null;
    }

    internal static IReadOnlyList<ChildEntry> Layout(IReadOnlyList<IMenuRegistration> children)
    {
        var seen = new HashSet<string>(StringComparer.Ordinal);
        return [.. children.Select(child => WriteChild(child, seen))];
    }

    private static ChildEntry WriteChild(IMenuRegistration child, HashSet<string> seen)
    {
        var buffer = new ArrayBufferWriter<byte>();
        if (string.IsNullOrWhiteSpace(child.Key) || !ProtocolValidator.IsWellFormed(child.Key) || !seen.Add(child.Key))
            throw new InvalidOperationException("Menu declarations must have unique, nonempty, well-formed keys throughout the menu tree.");

        using (var json = new Utf8JsonWriter(buffer))
        {
            WriteNode(json, child, seen);
        }
        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return new(child.Key, document.RootElement.Clone());
    }

    private static void WriteNode(Utf8JsonWriter json, IMenuRegistration child, HashSet<string> seen)
    {
        json.WriteStartObject();
        json.WriteString("tag", child.Tag);
        json.WriteString("instance", child.Instance);
        json.WriteStartObject("attributes");
        child.WriteAttributes(json);
        json.WriteEndObject();
        json.WriteStartArray("children");
        foreach (var nested in child.Children)
        {
            if (child.Tag == "awc-menu-item-group" && nested.Tag == "awc-menu-item-group")
                throw new InvalidOperationException("An MdMenuItemGroup cannot contain another MdMenuItemGroup.");
            var entry = WriteChild(nested, seen);
            json.WriteStartObject();
            json.WriteString("key", entry.Key);
            json.WritePropertyName("data");
            entry.Data.WriteTo(json);
            json.WriteEndObject();
        }
        json.WriteEndArray();
        json.WriteEndObject();
    }

    internal static void Flag(Utf8JsonWriter json, string name, bool enabled)
    {
        if (enabled) json.WriteString(name, "");
    }

    internal static void Number(Utf8JsonWriter json, string name, int number) =>
        json.WriteString(name, number.ToString(System.Globalization.CultureInfo.InvariantCulture));

    internal static void Item(Utf8JsonWriter json, string headline, string supportingText, string badge, int density,
        bool disabled, bool divider, bool gap, bool cancelClick)
    {
        if (density is < -4 or > 0) throw new ArgumentOutOfRangeException(nameof(density));
        if (string.IsNullOrWhiteSpace(headline)) throw new InvalidOperationException("Menu items require a Headline.");
        json.WriteString("headline", headline);
        json.WriteString("supporting-text", supportingText);
        json.WriteString("badge", badge);
        Number(json, "density", density);
        Flag(json, "disabled", disabled);
        Flag(json, "divider", divider);
        Flag(json, "gap", gap);
        Flag(json, "data-awc-menu-cancel-click", cancelClick);
    }
}
