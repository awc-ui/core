using System.Buffers;
using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using System.Text.Json;

namespace Awc.Blazor.Internal.Protocol;

/// <summary>Converts Core option strings or JSON numbers to model values using invariant culture.</summary>
internal sealed class MdValueConverter<TValue> : WireValueConverter<TValue>
{
    private static readonly Type ModelType = Nullable.GetUnderlyingType(typeof(TValue)) ?? typeof(TValue);
    private static readonly HashSet<string>? EnumNames = ModelType.IsEnum
        ? Enum.GetNames(ModelType).ToHashSet(StringComparer.Ordinal)
        : null;
    private static readonly TypeCode ModelTypeCode = Type.GetTypeCode(ModelType);
    private static readonly CultureInfo Culture = CultureInfo.InvariantCulture;

    public static MdValueConverter<TValue> Instance { get; } = new();

    internal static WireValueConverter<TValue> Numeric { get; } = new NumericConverter();

    private MdValueConverter()
    {
    }

    public override bool TryRead(JsonElement value, [MaybeNullWhen(false)] out TValue result)
    {
        if (value.ValueKind == JsonValueKind.String)
        {
            return TryParse(value.GetString()!, out result);
        }

        result = default;
        return false;
    }

    internal static bool TryParse(string value, [MaybeNullWhen(false)] out TValue result)
    {
        if (ModelType == typeof(string))
        {
            result = (TValue)(object)value;
            return true;
        }

        if (value.Length == 0 && Nullable.GetUnderlyingType(typeof(TValue)) is not null)
        {
            // A nullable value type explicitly permits the no-selection value.
            result = default!;
            return true;
        }

        if (EnumNames is not null)
        {
            if (EnumNames.Contains(value) && Enum.TryParse(ModelType, value, out var member))
            {
                result = (TValue)member;
                return true;
            }

            result = default;
            return false;
        }

        result = default;
        if (!SupportsScalar || value.Contains(','))
        {
            return false;
        }

        try
        {
            var parsed = Convert.ChangeType(value, ModelTypeCode, Culture);
            if (!IsFinite(parsed))
            {
                return false;
            }

            result = (TValue)parsed!;
            return true;
        }
        catch (Exception error) when (error is FormatException or OverflowException)
        {
            return false;
        }
    }

    public override JsonElement Write(TValue value) => StringWireValueConverter.Instance.Write(Format(value));

    internal static string Format(TValue? value)
    {
        if (value is null)
        {
            return "";
        }

        if (value is string text)
        {
            return text;
        }

        if (EnumNames is not null)
        {
            return Enum.GetName(ModelType, value)
                ?? throw new ArgumentOutOfRangeException(nameof(value), "Select enum values must name a declared member.");
        }

        if (!SupportsScalar || !IsFinite(value))
        {
            throw new ArgumentException("Select values must be strings, declared enum members, or finite built-in numbers.", nameof(value));
        }

        return ((IFormattable)value).ToString(null, Culture);
    }

    private sealed class NumericConverter : WireValueConverter<TValue>
    {
        private static readonly bool AllowsNull = Nullable.GetUnderlyingType(typeof(TValue)) is not null;
        private static readonly bool IsInt = ModelType == typeof(int);
        private static readonly bool IsDouble = ModelType == typeof(double);

        public override bool TryRead(JsonElement value, [MaybeNullWhen(false)] out TValue result)
        {
            result = default!;
            if (value.ValueKind == JsonValueKind.Null)
            {
                return AllowsNull && (IsInt || IsDouble);
            }

            if (value.ValueKind != JsonValueKind.Number || !value.TryGetDouble(out var number) ||
                !double.IsFinite(number))
            {
                return false;
            }

            if (IsInt && number is >= int.MinValue and <= int.MaxValue && number == Math.Truncate(number))
            {
                result = (TValue)(object)(int)number;
                return true;
            }

            if (IsDouble)
            {
                result = (TValue)(object)number;
                return true;
            }

            return false;
        }

        public override JsonElement Write(TValue value)
        {
            if (!IsInt && !IsDouble)
            {
                throw new NotSupportedException("Numeric binding requires int, double, int?, or double?.");
            }

            var buffer = new ArrayBufferWriter<byte>();
            using (var writer = new Utf8JsonWriter(buffer))
            {
                switch (value)
                {
                    case null when AllowsNull:
                        writer.WriteNullValue();
                        break;
                    case int integer:
                        writer.WriteNumberValue(integer);
                        break;
                    case double number when double.IsFinite(number):
                        writer.WriteNumberValue(number);
                        break;
                    default:
                        throw new ArgumentOutOfRangeException(nameof(value), "Numeric binding requires a finite value.");
                }
            }

            using var document = JsonDocument.Parse(buffer.WrittenMemory);
            return document.RootElement.Clone();
        }
    }

    private static bool SupportsScalar => ModelTypeCode is >= TypeCode.SByte and <= TypeCode.Decimal;

    private static bool IsFinite(object? value) => value switch
    {
        double number => double.IsFinite(number),
        float number => float.IsFinite(number),
        _ => true,
    };
}
