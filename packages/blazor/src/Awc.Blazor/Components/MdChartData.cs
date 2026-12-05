namespace Awc.Blazor.Components;

/// <summary>A category-indexed area or bar series. A null value leaves a gap.</summary>
public sealed record MdChartSeries(IReadOnlyList<double?> Data)
{
    /// <summary>Stable identifier used by Core when supplied.</summary>
    public string? Id { get; init; }
    /// <summary>Series name used in the legend and accessible descriptions.</summary>
    public string? Label { get; init; }
    /// <summary>Optional Core theme role or CSS color.</summary>
    public string? Color { get; init; }
}

/// <summary>A line point with a finite numeric x coordinate and an optional y value.</summary>
public readonly record struct MdChartPoint(double X, double? Y);

/// <summary>A line series with its own numeric x coordinates.</summary>
public sealed record MdLineChartSeries(IReadOnlyList<MdChartPoint> Data)
{
    /// <summary>Stable identifier used by Core when supplied.</summary>
    public string? Id { get; init; }
    /// <summary>Series name used in the legend and accessible descriptions.</summary>
    public string? Label { get; init; }
    /// <summary>Optional Core theme role or CSS color.</summary>
    public string? Color { get; init; }
}

/// <summary>A top-level pie slice with a nonnegative finite value.</summary>
public sealed record MdPieDatum(string Label, double Value)
{
    /// <summary>Stable identifier used by Core when supplied.</summary>
    public string? Id { get; init; }
    /// <summary>Optional Core theme role or CSS color.</summary>
    public string? Color { get; init; }
}
