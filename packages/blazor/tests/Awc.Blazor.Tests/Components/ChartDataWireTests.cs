using System.Globalization;
using Awc.Blazor.Internal.Components;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class ChartDataWireTests
{
    [Fact]
    public void FinitePointsAndGapsUseInvariantJson()
    {
        var original = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("fr-FR");
            Assert.Equal("[1.25,null,-5.5]", ChartDataWire.WriteSeries([1.25, null, -5.5]));
            Assert.Equal("[]", ChartDataWire.WriteSeries([]));
        }
        finally
        {
            CultureInfo.CurrentCulture = original;
        }
    }

    [Fact]
    public void RejectsNonFiniteAndOversizedSeries()
    {
        Assert.Throws<ArgumentException>(() => ChartDataWire.WriteSeries([double.NaN]));
        Assert.Throws<ArgumentException>(() => ChartDataWire.WriteSeries([double.PositiveInfinity]));
        Assert.Throws<ArgumentOutOfRangeException>(() => ChartDataWire.WriteSeries(new double?[ChartDataWire.MaxPoints + 1]));
    }
}
