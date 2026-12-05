using System.Buffers;
using System.Diagnostics.CodeAnalysis;
using System.Text;
using System.Text.Json;

namespace Awc.Blazor.Internal.Protocol;

/// <summary>
/// Converts a bound value between <typeparamref name="TValue"/> and its control value on the wire, a
/// <see cref="JsonElement"/> in Core's representation (AD-6). The script never converts; .NET does it
/// here, culture-invariantly. It lives under <c>Internal/Protocol/</c> because it builds JSON.
/// </summary>
internal abstract class WireValueConverter<TValue>
{
    /// <summary>
    /// Reads the value of an Edit. False when <paramref name="value"/> is not a value this control
    /// produces (for example a number for a text control); the Edit is then dropped, never guessed.
    /// </summary>
    public abstract bool TryRead(JsonElement value, [MaybeNullWhen(false)] out TValue result);

    /// <summary>Writes <paramref name="value"/> as a control value for a <c>value</c> message.</summary>
    public abstract JsonElement Write(TValue value);
}

/// <summary>
/// The text control value: a JSON string, or JSON null for <see langword="null"/>. Null and empty
/// handling (FR-20) is the component's <c>TextValueRule</c>, not the converter's.
/// </summary>
internal sealed class StringWireValueConverter : WireValueConverter<string?>
{
    private StringWireValueConverter()
    {
    }

    public static StringWireValueConverter Instance { get; } = new();

    /// <inheritdoc />
    public override bool TryRead(JsonElement value, out string? result)
    {
        switch (value.ValueKind)
        {
            case JsonValueKind.String:
                result = value.GetString();
                return true;
            case JsonValueKind.Null:
                result = null;
                return true;
            default:
                result = null;
                return false;
        }
    }

    /// <inheritdoc />
    /// <remarks>
    /// The catalog carries only well-formed text, so a lone surrogate in the model is written as
    /// U+FFFD, as the script does for user input; the model itself is not changed.
    /// </remarks>
    public override JsonElement Write(string? value)
    {
        var buffer = new ArrayBufferWriter<byte>(value is null ? 8 : value.Length + 8);
        using (var writer = new Utf8JsonWriter(buffer))
        {
            if (value is null)
            {
                writer.WriteNullValue();
            }
            else
            {
                writer.WriteStringValue(ToWellFormed(value));
            }
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return document.RootElement.Clone();
    }

    private static string ToWellFormed(string text)
    {
        StringBuilder? builder = null;
        for (var index = 0; index < text.Length; index++)
        {
            var c = text[index];
            if (char.IsHighSurrogate(c) && index + 1 < text.Length && char.IsLowSurrogate(text[index + 1]))
            {
                builder?.Append(c).Append(text[index + 1]);
                index++;
            }
            else if (char.IsSurrogate(c))
            {
                builder ??= new StringBuilder(text.Length).Append(text, 0, index);
                builder.Append('�');
            }
            else
            {
                builder?.Append(c);
            }
        }

        return builder?.ToString() ?? text;
    }
}
