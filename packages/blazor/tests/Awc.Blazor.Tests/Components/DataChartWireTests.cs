using System.Globalization;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Components;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class DataChartWireTests
{
    [Fact]
    public void WritesOnlyApprovedChartFieldsWithInvariantNumbers()
    {
        var original = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("fr-FR");
            Assert.Equal("""[{"id":"shop","label":"Sales","data":[1.25,null,-5.5]}]""",
                ChartDataWire.WriteCategorySeries([new([1.25, null, -5.5]) { Id = "shop", Label = "Sales" }]));
            Assert.Equal("""[{"data":[{"x":0.5,"y":1.25},{"x":1,"y":null}]}]""",
                ChartDataWire.WriteLineSeries([new([new(0.5, 1.25), new(1, null)])]));
            Assert.Equal("""[{"label":"North","value":7.5}]""",
                ChartDataWire.WritePieData([new("North", 7.5)]));
            Assert.Equal("[1,3]", ChartDataWire.ZoomArguments(1, 3).GetRawText());
        }
        finally
        {
            CultureInfo.CurrentCulture = original;
        }
    }

    [Fact]
    public void RejectsNonFiniteValuesUnboundedCollectionsAndInvalidMethodArguments()
    {
        Assert.Throws<ArgumentException>(() => ChartDataWire.WriteLineSeries([new([new(double.NaN, 1)])]));
        Assert.Throws<ArgumentException>(() => ChartDataWire.WriteCategorySeries([new([double.PositiveInfinity])]));
        Assert.Throws<ArgumentOutOfRangeException>(() => ChartDataWire.WritePieData([new("South", -1)]));
        Assert.Throws<ArgumentOutOfRangeException>(() => ChartDataWire.WriteCategorySeries([
            new(new double?[ChartDataWire.MaxPoints]), new([1]),
        ]));
        Assert.Throws<ArgumentOutOfRangeException>(() => ChartDataWire.ZoomArguments(3, 1));
        Assert.Throws<ArgumentOutOfRangeException>(() => ChartDataWire.ZoomArguments(0, ChartDataWire.MaxPoints));
    }
}
