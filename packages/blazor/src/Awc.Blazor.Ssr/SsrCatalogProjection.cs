using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Awc.Blazor.Ssr;

// Own only the transport preflight here. The private worker validates generated
// tag/property metadata and each typed child shape before invoking Core.
internal sealed record CatalogProps(string Tag, JsonElement Snapshot,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? LoadingText = null) : ISsrProps
{
    private static readonly UTF8Encoding StrictUtf8 = new(false, true);

    bool ISsrProps.Fits
    {
        get
        {
            if (Tag is not { Length: > 4 and <= 64 } || !Tag.StartsWith("awc-", StringComparison.Ordinal) ||
                !Tag.All(character => char.IsAsciiLetterLower(character) || character == '-') ||
                Snapshot.ValueKind != JsonValueKind.Object) return false;
            var nodes = 0;
            var bytes = 0;
            try { return (LoadingText is null || Text(LoadingText, ref bytes)) && Bounded(Snapshot, 1, ref nodes, ref bytes); }
            catch (Exception exception) when (exception is EncoderFallbackException or InvalidOperationException)
            { return false; }
        }
    }

    private static bool Text(string value, ref int bytes)
    {
        if (value.Length > 8192 || value.Contains('\0')) return false;
        bytes += StrictUtf8.GetByteCount(value);
        return bytes <= 48 * 1024;
    }

    private static bool Bounded(JsonElement value, int depth, ref int nodes, ref int bytes)
    {
        if (depth > 32 || ++nodes > 8192) return false;
        switch (value.ValueKind)
        {
            case JsonValueKind.Object:
                var names = new HashSet<string>(StringComparer.Ordinal);
                foreach (var member in value.EnumerateObject())
                {
                    if (!names.Add(member.Name) || member.Name is "__proto__" or "prototype" or "constructor" ||
                        !Text(member.Name, ref bytes) || !Bounded(member.Value, depth + 1, ref nodes, ref bytes)) return false;
                }
                return true;
            case JsonValueKind.Array:
                if (value.GetArrayLength() > 1024) return false;
                foreach (var item in value.EnumerateArray())
                    if (!Bounded(item, depth + 1, ref nodes, ref bytes)) return false;
                return true;
            case JsonValueKind.String: return Text(value.GetString()!, ref bytes);
            case JsonValueKind.Number: return value.TryGetDouble(out var number) && double.IsFinite(number);
            case JsonValueKind.Null:
            case JsonValueKind.True:
            case JsonValueKind.False: return true;
            default: return false;
        }
    }
}
