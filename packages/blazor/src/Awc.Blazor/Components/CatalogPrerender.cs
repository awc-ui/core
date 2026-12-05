using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Prerendering;

namespace Awc.Blazor.Internal.Components;

internal static class CatalogPrerender
{
    internal static AwcCatalogPrerenderRequest Create(string tag, JsonElement presentation,
        JsonElement? value = null, IReadOnlyList<ChildEntry>? children = null)
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WritePropertyName("presentation");
            presentation.WriteTo(json);
            json.WritePropertyName("value");
            if (value is { } bound) bound.WriteTo(json);
            else json.WriteNullValue();
            json.WriteStartArray("children");
            if (children is not null)
            {
                foreach (var child in children)
                {
                    json.WriteStartObject();
                    json.WriteString("key", child.Key);
                    json.WritePropertyName("data");
                    child.Data.WriteTo(json);
                    json.WriteEndObject();
                }
            }
            json.WriteEndArray();
            json.WriteEndObject();
        }
        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return new(tag, document.RootElement);
    }
}
