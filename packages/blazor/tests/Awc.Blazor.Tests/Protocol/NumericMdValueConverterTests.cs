using System.Globalization;
using System.Text.Json;
using Awc.Blazor.Internal.Protocol;
using Xunit;

namespace Awc.Blazor.Tests.Protocol;

public sealed class NumericMdValueConverterTests
{
    [Theory]
    [InlineData("cs-CZ")]
    [InlineData("de-DE")]
    [InlineData("ar-SA")]
    public void NumericWireIsCultureIndependent(string cultureName)
    {
        var previous = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo(cultureName);
            RoundTrip(42, "42");
            RoundTrip<int?>(-42, "-42");
            RoundTrip(2.5, "2.5");
            RoundTrip<double?>(-2.5, "-2.5");
            RoundTrip<int?>(null, "null");
            RoundTrip<double?>(null, "null");
            Assert.Equal(JsonValueKind.String, MdValueConverter<double>.Instance.Write(2.5).ValueKind);
            Assert.Equal("2.5", MdValueConverter<double>.Instance.Write(2.5).GetString());
        }
        finally
        {
            CultureInfo.CurrentCulture = previous;
        }
    }

    [Theory]
    [InlineData("2.5")]
    [InlineData("2147483648")]
    [InlineData("-2147483649")]
    [InlineData("1e400")]
    [InlineData("null")]
    [InlineData("\"2\"")]
    [InlineData("true")]
    [InlineData("[]")]
    public void IntRejectsInvalidInput(string json)
    {
        using var document = JsonDocument.Parse(json);
        Assert.False(MdValueConverter<int>.Numeric.TryRead(document.RootElement, out _));
    }

    [Fact]
    public void NumericTypesAndFiniteValuesAreEnforced()
    {
        using var integral = JsonDocument.Parse("2.0");
        using var tooLarge = JsonDocument.Parse("1e400");
        using var empty = JsonDocument.Parse("null");
        Assert.True(MdValueConverter<int?>.Numeric.TryRead(integral.RootElement, out var integer));
        Assert.Equal(2, integer);
        Assert.False(MdValueConverter<double>.Numeric.TryRead(tooLarge.RootElement, out _));
        Assert.False(MdValueConverter<double>.Numeric.TryRead(empty.RootElement, out _));
        Assert.False(MdValueConverter<decimal>.Numeric.TryRead(integral.RootElement, out _));
        Assert.False(MdValueConverter<decimal?>.Numeric.TryRead(empty.RootElement, out _));
        Assert.Throws<NotSupportedException>(() => MdValueConverter<long>.Numeric.Write(2));
        Assert.Throws<NotSupportedException>(() => MdValueConverter<decimal?>.Numeric.Write(null));
        Assert.Throws<ArgumentOutOfRangeException>(() => MdValueConverter<double>.Numeric.Write(double.NaN));
        Assert.Throws<ArgumentOutOfRangeException>(() => MdValueConverter<double?>.Numeric.Write(double.PositiveInfinity));
        RoundTrip(int.MinValue, "-2147483648");
        RoundTrip(int.MaxValue, "2147483647");
    }

    private static void RoundTrip<TValue>(TValue value, string expected)
    {
        var converter = MdValueConverter<TValue>.Numeric;
        var wire = converter.Write(value);
        Assert.Equal(expected, wire.GetRawText());
        Assert.True(converter.TryRead(wire, out var restored));
        Assert.Equal(value, restored);
    }
}
