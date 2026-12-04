using System.Buffers;
using System.Text;
using System.Text.Json;

namespace Awc.Blazor.Components;

/// <summary>Options passed to the browser's Intl.NumberFormat for an <c>MdMeter</c>.</summary>
/// <remarks>
/// Null members use the browser's defaults. Available values and combinations depend on the browser.
/// The historical strings "true" and "false" for <c>useGrouping</c> both select the default.
/// Leave <see cref="UseGrouping"/> unset to get that behavior.
/// </remarks>
public sealed record MdMeterFormatOptions
{
    /// <summary>The locale matching algorithm, such as <c>lookup</c> or <c>best fit</c>.</summary>
    public string? LocaleMatcher { get; init; }

    /// <summary>The numbering system, such as <c>latn</c> or <c>arab</c>.</summary>
    public string? NumberingSystem { get; init; }

    /// <summary>The style, such as <c>decimal</c>, <c>unit</c>, <c>currency</c>, or <c>percent</c>.</summary>
    public string? Style { get; init; }

    /// <summary>The ISO 4217 currency code when using currency style.</summary>
    public string? Currency { get; init; }

    /// <summary>How to display the currency, such as <c>symbol</c> or <c>code</c>.</summary>
    public string? CurrencyDisplay { get; init; }

    /// <summary>The sign convention for currency values, such as <c>accounting</c>.</summary>
    public string? CurrencySign { get; init; }

    /// <summary>The unit identifier when using unit style, such as <c>gigabyte</c>.</summary>
    public string? Unit { get; init; }

    /// <summary>How to display the unit, such as <c>short</c>, <c>long</c>, or <c>narrow</c>.</summary>
    public string? UnitDisplay { get; init; }

    /// <summary>The minimum number of integer digits.</summary>
    public int? MinimumIntegerDigits { get; init; }

    /// <summary>The minimum number of fraction digits.</summary>
    public int? MinimumFractionDigits { get; init; }

    /// <summary>The maximum number of fraction digits.</summary>
    public int? MaximumFractionDigits { get; init; }

    /// <summary>The minimum number of significant digits.</summary>
    public int? MinimumSignificantDigits { get; init; }

    /// <summary>The maximum number of significant digits.</summary>
    public int? MaximumSignificantDigits { get; init; }

    /// <summary>How to resolve competing fraction and significant digit settings.</summary>
    public string? RoundingPriority { get; init; }

    /// <summary>The increment to use at the calculated rounding magnitude.</summary>
    public int? RoundingIncrement { get; init; }

    /// <summary>The rounding mode, such as <c>halfEven</c> or <c>ceil</c>.</summary>
    public string? RoundingMode { get; init; }

    /// <summary>How to display trailing zeros, such as <c>stripIfInteger</c>.</summary>
    public string? TrailingZeroDisplay { get; init; }

    /// <summary>The notation, such as <c>standard</c>, <c>compact</c>, or <c>scientific</c>.</summary>
    public string? Notation { get; init; }

    /// <summary>How to display compact notation, as <c>short</c> or <c>long</c>.</summary>
    public string? CompactDisplay { get; init; }

    /// <summary>When to use grouping separators.</summary>
    public MdMeterGrouping? UseGrouping { get; init; }

    /// <summary>When to display the sign, such as <c>always</c> or <c>exceptZero</c>.</summary>
    public string? SignDisplay { get; init; }

    // The presentation property remains a scalar. Only MdMeter decodes this string.
    internal string ToWireValue()
    {
        var buffer = new ArrayBufferWriter<byte>();
        using var json = new Utf8JsonWriter(buffer);
        json.WriteStartObject();
        WriteText("localeMatcher", LocaleMatcher);
        WriteText("numberingSystem", NumberingSystem);
        WriteText("style", Style);
        WriteText("currency", Currency);
        WriteText("currencyDisplay", CurrencyDisplay);
        WriteText("currencySign", CurrencySign);
        WriteText("unit", Unit);
        WriteText("unitDisplay", UnitDisplay);
        WriteInteger("minimumIntegerDigits", MinimumIntegerDigits);
        WriteInteger("minimumFractionDigits", MinimumFractionDigits);
        WriteInteger("maximumFractionDigits", MaximumFractionDigits);
        WriteInteger("minimumSignificantDigits", MinimumSignificantDigits);
        WriteInteger("maximumSignificantDigits", MaximumSignificantDigits);
        WriteText("roundingPriority", RoundingPriority);
        WriteInteger("roundingIncrement", RoundingIncrement);
        WriteText("roundingMode", RoundingMode);
        WriteText("trailingZeroDisplay", TrailingZeroDisplay);
        WriteText("notation", Notation);
        WriteText("compactDisplay", CompactDisplay);
        if (UseGrouping == MdMeterGrouping.Disabled)
        {
            json.WriteBoolean("useGrouping", false);
        }
        else if (UseGrouping is { } grouping)
        {
            json.WriteString("useGrouping", grouping switch
            {
                MdMeterGrouping.Auto => "auto",
                MdMeterGrouping.Always => "always",
                MdMeterGrouping.MinimumTwo => "min2",
                _ => throw new ArgumentOutOfRangeException(nameof(UseGrouping), grouping, "Unknown grouping mode."),
            });
        }
        WriteText("signDisplay", SignDisplay);
        json.WriteEndObject();
        json.Flush();
        return Encoding.UTF8.GetString(buffer.WrittenSpan);

        void WriteText(string name, string? value)
        {
            if (value is not null) json.WriteString(name, value);
        }

        void WriteInteger(string name, int? value)
        {
            if (value is { } number) json.WriteNumber(name, number);
        }
    }
}

/// <summary>Grouping modes for the browser's Intl.NumberFormat.</summary>
public enum MdMeterGrouping
{
    /// <summary>Use the locale's preferred grouping.</summary>
    Auto,
    /// <summary>Always group where possible. Equivalent to the Intl boolean <c>true</c>.</summary>
    Always,
    /// <summary>Group when the first group contains at least two digits.</summary>
    MinimumTwo,
    /// <summary>Suppress grouping separators.</summary>
    Disabled,
}
