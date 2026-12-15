using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;


namespace Awc.Blazor.Tests.Components;

public sealed class MdMeterTests : BunitContext
{
    private readonly RecordingModule _peer = new();

    public MdMeterTests()
    {
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(_peer));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
    }

    [Fact]
    public async Task PublishesAllPropertiesAndResetsFormattingOnTheSameShell()
    {
        var meter = Render<MdMeter>();
        var shell = meter.Find("awc-shell");
        Assert.Equal("awc-meter", shell.GetAttribute("data-awc-kind"));
        Assert.Equal("shell", shell.GetAttribute("data-awc-mode"));
        var attachId = shell.GetAttribute("data-awc-attach");
        Assert.NotEmpty(attachId!);

        meter.WaitForAssertion(() => Assert.Single(_peer.Calls, call => call.Identifier == "receive"));
        AssertProperties(new
        {
            color = "primary", density = 0, formatOptions = (string?)null, label = "Meter",
            locale = "", max = 100, min = 0, showLabel = false, showValue = false,
            size = 48, thickness = 4, value = 0, valueText = "", variant = "linear",
        });

        const string label = " Storage used ";
        var options = new MdMeterFormatOptions
        {
            Style = "unit", Unit = "gigabyte", MaximumFractionDigits = 1,
            MinimumFractionDigits = 0, UseGrouping = MdMeterGrouping.Disabled,
        };

        // These inputs exercise Core's inverted range and nonpositive size rules.
        meter.Render(p => p.Add(x => x.Label, label).Add(x => x.Locale, "fr-FR").Add(x => x.FormatOptions, options)
            .Add(x => x.Min, 20).Add(x => x.Max, 5).Add(x => x.Value, -25).Add(x => x.ValueText, "Override")
            .Add(x => x.ShowLabel, true).Add(x => x.ShowValue, true).Add(x => x.Color, "brand")
            .Add(x => x.Variant, MdMeterVariant.Circular).Add(x => x.Size, -1.5).Add(x => x.Thickness, 6.5)
            .Add(x => x.Density, -4).AddUnmatched("class", "storage-meter"));
        meter.WaitForAssertion(() => Assert.Equal(2, _peer.Calls.Count(call => call.Identifier == "receive")));
        var encoded = LatestPresentation().GetProperty("properties").GetProperty("formatOptions").GetString();
        using var decoded = JsonDocument.Parse(encoded!);
        Assert.True(JsonElement.DeepEquals(JsonSerializer.SerializeToElement(new
        {
            style = "unit", unit = "gigabyte", minimumFractionDigits = 0, maximumFractionDigits = 1, useGrouping = false,
        }), decoded.RootElement));
        AssertProperties(new
        {
            color = "brand", density = -4, formatOptions = encoded, label, locale = "fr-FR",
            max = 5, min = 20, showLabel = true, showValue = true, size = -1.5,
            thickness = 6.5, value = -25, valueText = "Override", variant = "circular",
        });
        Assert.Equal("storage-meter", LatestPresentation().GetProperty("class").GetString());
        Assert.False(LatestPresentation().TryGetProperty("slots", out _));

        meter.Render(p => p.Add(x => x.FormatOptions, (MdMeterFormatOptions?)null)
            .Add(x => x.ValueText, "").Add(x => x.Label, " \t\n"));
        meter.WaitForAssertion(() => Assert.Equal(3, _peer.Calls.Count(call => call.Identifier == "receive")));
        var reset = LatestPresentation().GetProperty("properties");
        Assert.Equal(JsonValueKind.Null, reset.GetProperty("formatOptions").ValueKind);
        Assert.Equal("Meter", reset.GetProperty("label").GetString());
        Assert.Equal(attachId, meter.Find("awc-shell").GetAttribute("data-awc-attach"));
        Assert.Single(_peer.Calls, call => call.Identifier == "connect");

        await DisposeComponentsAsync();
        Assert.Single(_peer.Calls, call => call.Identifier == "disconnect");
    }

    [Theory]
    [InlineData(nameof(MdMeter.Value), double.NaN)]
    [InlineData(nameof(MdMeter.Min), double.NegativeInfinity)]
    [InlineData(nameof(MdMeter.Max), double.PositiveInfinity)]
    [InlineData(nameof(MdMeter.Size), double.NaN)]
    [InlineData(nameof(MdMeter.Thickness), double.PositiveInfinity)]
    [InlineData(nameof(MdMeter.Density), 1)]
    [InlineData(nameof(MdMeter.Density), -5)]
    public void RejectsInvalidNumericParametersBeforeConnecting(string parameter, object value)
    {
        var error = Assert.Throws<ArgumentOutOfRangeException>(() =>
            Render<MdMeter>((RenderFragment)(builder =>
            {
                builder.OpenComponent<MdMeter>(0);
                builder.AddAttribute(1, parameter, value);
                builder.CloseComponent();
            })));
        Assert.Equal(parameter, error.ParamName);
        Assert.Empty(_peer.Calls);
    }

    [Fact]
    public void EmptyOptionsSerializeAsAnEmptyObject()
    {
        var meter = Render<MdMeter>(p => p.Add(x => x.FormatOptions, new MdMeterFormatOptions()));
        meter.WaitForAssertion(() =>
            Assert.Equal("{}", LatestPresentation().GetProperty("properties").GetProperty("formatOptions").GetString()));
    }

    [Fact]
    public void WritesAllTwentyOneOptionNamesWithExactScalarValues()
    {
        var options = new MdMeterFormatOptions
        {
            LocaleMatcher = "lookup", NumberingSystem = "latn", Style = "unit", Currency = "USD",
            CurrencyDisplay = "code", CurrencySign = "accounting", Unit = "gigabyte", UnitDisplay = "narrow",
            MinimumIntegerDigits = 2, MinimumFractionDigits = 0, MaximumFractionDigits = 1,
            MinimumSignificantDigits = 3, MaximumSignificantDigits = 4,
            RoundingPriority = "morePrecision", RoundingIncrement = 5, RoundingMode = "halfEven",
            TrailingZeroDisplay = "stripIfInteger", Notation = "compact", CompactDisplay = "long",
            UseGrouping = MdMeterGrouping.MinimumTwo, SignDisplay = "exceptZero",
        };

        using var wire = JsonDocument.Parse(options.ToWireValue());
        Assert.True(JsonElement.DeepEquals(JsonSerializer.SerializeToElement(new
        {
            localeMatcher = "lookup", numberingSystem = "latn", style = "unit", currency = "USD",
            currencyDisplay = "code", currencySign = "accounting", unit = "gigabyte", unitDisplay = "narrow",
            minimumIntegerDigits = 2, minimumFractionDigits = 0, maximumFractionDigits = 1,
            minimumSignificantDigits = 3, maximumSignificantDigits = 4,
            roundingPriority = "morePrecision", roundingIncrement = 5, roundingMode = "halfEven",
            trailingZeroDisplay = "stripIfInteger", notation = "compact", compactDisplay = "long",
            useGrouping = "min2", signDisplay = "exceptZero",
        }), wire.RootElement));
    }

    [Theory]
    [InlineData(MdMeterGrouping.Auto, """{"useGrouping":"auto"}""")]
    [InlineData(MdMeterGrouping.Always, """{"useGrouping":"always"}""")]
    [InlineData(MdMeterGrouping.MinimumTwo, """{"useGrouping":"min2"}""")]
    [InlineData(MdMeterGrouping.Disabled, """{"useGrouping":false}""")]
    [InlineData(null, "{}")]
    public void WritesGroupingModesExactly(MdMeterGrouping? grouping, string expected) =>
        Assert.Equal(expected, new MdMeterFormatOptions { UseGrouping = grouping }.ToWireValue());

    private JsonElement LatestPresentation() =>
        Assert.IsType<JsonElement>(_peer.Calls.Last(call => call.Identifier == "receive").Args[2])
            .GetProperty("presentation");

    private void AssertProperties<T>(T expected) =>
        Assert.True(JsonElement.DeepEquals(JsonSerializer.SerializeToElement(expected), LatestPresentation().GetProperty("properties")));
}
