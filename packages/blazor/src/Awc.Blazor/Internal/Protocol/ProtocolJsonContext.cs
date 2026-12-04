using System.Text.Json;
using System.Text.Json.Serialization;

namespace Awc.Blazor.Internal.Protocol;

/// <summary>
/// The source-generated serializer for the control channel (AD-6), the only <c>[JsonSerializable]</c>
/// context in the Library. Use it only through <see cref="ProtocolCodec"/>, which validates every
/// message before it is read and after it is written.
/// </summary>
[JsonSourceGenerationOptions(
    PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase,
    AllowOutOfOrderMetadataProperties = true,
    UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
    DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    RespectRequiredConstructorParameters = true,
    Converters = [typeof(SafeIntegerConverter)])]
[JsonSerializable(typeof(ToScriptMessage))]
[JsonSerializable(typeof(ToDotNetMessage))]
internal sealed partial class ProtocolJsonContext : JsonSerializerContext;

/// <summary>
/// Reads a counter the way the script's <c>JSON.parse</c> does: any JSON number whose double value is
/// a safe integer (so <c>1.0</c> reads as 1). Writes the canonical integer.
/// </summary>
internal sealed class SafeIntegerConverter : JsonConverter<long>
{
    internal const long MaxSafeInteger = 9007199254740991;

    public override long Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType != JsonTokenType.Number || !reader.TryGetDouble(out var value) || !IsSafeInteger(value))
        {
            throw new JsonException("A control-channel counter must be a safe integer.");
        }

        return (long)value;
    }

    public override void Write(Utf8JsonWriter writer, long value, JsonSerializerOptions options) => writer.WriteNumberValue(value);

    internal static bool IsSafeInteger(double value) =>
        double.IsFinite(value) && Math.Floor(value) == value && Math.Abs(value) <= MaxSafeInteger;
}
