using System.Buffers;
using System.Text.Json;

namespace Awc.Blazor.Internal.Identity;

internal sealed record IdentityEntry(string Key, Guid Id);
internal sealed record IdentityMap(IReadOnlyList<IdentityEntry> Entries)
{
    internal byte[] Encode()
    {
        var buffer = new ArrayBufferWriter<byte>();
        using var writer = new Utf8JsonWriter(buffer);
        var keys = Entries.Select(e => e.Key).Distinct(StringComparer.Ordinal).ToArray();
        var indexes = keys.Select((key, index) => (key, index)).ToDictionary(p => p.key, p => p.index, StringComparer.Ordinal);
        writer.WriteStartObject(); writer.WriteNumber("v", 1);
        writer.WriteStartArray("keys");
        foreach (var key in keys) writer.WriteStringValue(key);
        writer.WriteEndArray(); writer.WriteStartArray("entries");
        foreach (var entry in Entries)
        {
            writer.WriteStartArray(); writer.WriteNumberValue(indexes[entry.Key]);
            writer.WriteStringValue(entry.Id.ToString("N")); writer.WriteEndArray();
        }
        writer.WriteEndArray(); writer.WriteEndObject(); writer.Flush();
        return buffer.WrittenSpan.ToArray();
    }
    internal static IdentityMap? Decode(byte[] bytes)
    {
        try
        {
            var reader = new Utf8JsonReader(bytes);
            var keys = new List<string>(); var entries = new List<(int Key, Guid Id)>();
            int version = -1;
            if (!reader.Read() || reader.TokenType != JsonTokenType.StartObject) return null;
            while (reader.Read() && reader.TokenType != JsonTokenType.EndObject)
            {
                if (reader.TokenType != JsonTokenType.PropertyName) return null;
                var name = reader.GetString(); reader.Read();
                if (name == "v") version = reader.GetInt32();
                else if (name == "keys")
                {
                    if (reader.TokenType != JsonTokenType.StartArray) return null;
                    while (reader.Read() && reader.TokenType != JsonTokenType.EndArray)
                    {
                        var key = reader.GetString();
                        if (key is null || key.Length != 16 || key.Any(c => !"0123456789abcdef".Contains(c))) return null;
                        keys.Add(key);
                    }
                }
                else if (name == "entries")
                {
                    if (reader.TokenType != JsonTokenType.StartArray) return null;
                    while (reader.Read() && reader.TokenType != JsonTokenType.EndArray)
                    {
                        if (reader.TokenType != JsonTokenType.StartArray || !reader.Read()) return null;
                        var key = reader.GetInt32(); reader.Read();
                        var text = reader.GetString();
                        if (text is null || text.Length != 32 || text.Any(c => !"0123456789abcdef".Contains(c)) || !Guid.TryParseExact(text, "N", out var id)) return null;
                        if (!reader.Read() || reader.TokenType != JsonTokenType.EndArray) return null;
                        entries.Add((key, id));
                    }
                }
                else reader.Skip();
            }
            if (version != 1 || reader.TokenType != JsonTokenType.EndObject || reader.Read() || entries.Any(e => e.Key < 0 || e.Key >= keys.Count)) return null;
            return new(entries.Select(e => new IdentityEntry(keys[e.Key], e.Id)).ToArray());
        }
        catch (Exception e) when (e is JsonException or InvalidOperationException or FormatException or OverflowException) { return null; }
    }
}
