using System.Globalization;
using System.Text.Json;
using Awc.Blazor.Internal.Protocol;
using Xunit;

namespace Awc.Blazor.Tests.Protocol;

public sealed class MdValueConverterTests
{
    [Fact]
    public void EnumOptionsUseDeclaredNames()
    {
        Assert.Equal("Dark", MdValueConverter<Choice>.Format(Choice.Dark));
        Assert.True(MdValueConverter<Choice>.TryParse("Dark", out var selected));
        Assert.Equal(Choice.Dark, selected);
        Assert.False(MdValueConverter<Choice>.TryParse("dark", out _));
        Assert.False(MdValueConverter<Choice>.TryParse("2", out _));
        Assert.False(MdValueConverter<Choice>.TryParse("Light, Dark", out _));
        Assert.Throws<ArgumentOutOfRangeException>(() => MdValueConverter<Choice>.Format((Choice)99));
    }

    [Fact]
    public void EmptyOptionRespectsTheModelType()
    {
        Assert.Equal("", MdValueConverter<int?>.Instance.Write(null).GetString());
        Assert.True(MdValueConverter<Choice?>.TryParse("", out var empty));
        Assert.Null(empty);
        Assert.True(MdValueConverter<string?>.TryParse("", out var text));
        Assert.Equal("", text);
        Assert.False(MdValueConverter<Choice>.TryParse("", out _));
        Assert.False(MdValueConverter<int>.TryParse("", out _));
    }

    [Fact]
    public void NumbersUseInvariantCultureAndRejectInvalidOrNonfiniteValues()
    {
        var previous = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("ro-RO");
            Assert.Equal("12.5", MdValueConverter<decimal>.Format(12.5m));
            Assert.True(MdValueConverter<decimal?>.TryParse("-12.5", out var parsed));
            Assert.Equal(-12.5m, parsed);
            Assert.False(MdValueConverter<decimal>.TryParse("12,5", out _));
            Assert.False(MdValueConverter<int>.TryParse("2147483648", out _));
            Assert.False(MdValueConverter<double>.TryParse("NaN", out _));
            Assert.False(MdValueConverter<float>.TryParse("1e200", out _));
            Assert.Throws<ArgumentException>(() => MdValueConverter<double>.Format(double.PositiveInfinity));
        }
        finally
        {
            CultureInfo.CurrentCulture = previous;
        }
    }

    [Fact]
    public void TheSelectWireValueIsAlwaysAString()
    {
        var converter = MdValueConverter<int>.Instance;
        Assert.Equal(JsonValueKind.String, converter.Write(42).ValueKind);
        Assert.False(converter.TryRead(JsonSerializer.SerializeToElement(42), out _));
        Assert.True(converter.TryRead(JsonSerializer.SerializeToElement("42"), out var result));
        Assert.Equal(42, result);
    }

    private enum Choice
    {
        Light = 1,
        Dark = 2,
    }
}
