using System.Buffers;
using System.Text;
using System.Text.Json;
using Awc.Blazor.Components;

namespace Awc.Blazor.Internal.Components;

internal static class ChartDataWire
{
    // Match charts-common.ts. Leave headroom for the encoded snapshot and the
    // Core canvas engine's synchronous per-series work.
    internal const int MaxPoints = 16_384;
    internal const int MaxSeries = 128;

    internal static string WriteSeries(IReadOnlyList<double?> series)
    {
        ArgumentNullException.ThrowIfNull(series);
        var remaining = MaxPoints;
        Count(ref remaining, series.Count);
        return Encode(json =>
        {
            foreach (var point in series) WritePoint(json, point);
        });
    }

    internal static string WriteCategorySeries(IReadOnlyList<MdChartSeries> series) =>
        WriteChartSeries(series, static (json, item, remaining) =>
        {
            ArgumentNullException.ThrowIfNull(item);
            ArgumentNullException.ThrowIfNull(item.Data);
            Count(ref remaining, item.Data.Count);
            WriteSeriesHeader(json, item.Id, item.Label, item.Color);
            foreach (var point in item.Data) WritePoint(json, point);
            json.WriteEndArray();
            json.WriteEndObject();
            return remaining;
        });

    internal static string WriteLineSeries(IReadOnlyList<MdLineChartSeries> series) =>
        WriteChartSeries(series, static (json, item, remaining) =>
        {
            ArgumentNullException.ThrowIfNull(item);
            ArgumentNullException.ThrowIfNull(item.Data);
            Count(ref remaining, item.Data.Count);
            WriteSeriesHeader(json, item.Id, item.Label, item.Color);
            foreach (var point in item.Data)
            {
                json.WriteStartObject();
                json.WriteNumber("x", Finite(point.X));
                json.WritePropertyName("y");
                WritePoint(json, point.Y);
                json.WriteEndObject();
            }
            json.WriteEndArray();
            json.WriteEndObject();
            return remaining;
        });

    internal static string WritePieData(IReadOnlyList<MdPieDatum> data)
    {
        ArgumentNullException.ThrowIfNull(data);
        var remaining = MaxPoints;
        Count(ref remaining, data.Count);
        return Encode(json =>
        {
            foreach (var item in data)
            {
                ArgumentNullException.ThrowIfNull(item);
                ArgumentNullException.ThrowIfNull(item.Label);
                if (item.Value < 0) throw new ArgumentOutOfRangeException(nameof(data), "Pie values must be nonnegative.");

                json.WriteStartObject();
                WriteLabels(json, item.Id, item.Label, item.Color);
                json.WriteNumber("value", Finite(item.Value));
                json.WriteEndObject();
            }
        });
    }

    internal static JsonElement ZoomArguments(int startIndex, int endIndex)
    {
        if (startIndex < 0) throw new ArgumentOutOfRangeException(nameof(startIndex));
        if (endIndex <= startIndex || endIndex >= MaxPoints)
            throw new ArgumentOutOfRangeException(nameof(endIndex));

        using var args = JsonDocument.Parse(Encode(json =>
        {
            json.WriteNumberValue(startIndex);
            json.WriteNumberValue(endIndex);
        }));
        return args.RootElement.Clone();
    }

    private static string WriteChartSeries<T>(IReadOnlyList<T> series, Func<Utf8JsonWriter, T, int, int> write)
    {
        ArgumentNullException.ThrowIfNull(series);
        if (series.Count > MaxSeries)
            throw new ArgumentOutOfRangeException(nameof(series), $"A chart supports at most {MaxSeries} series.");

        return Encode(json =>
        {
            var remaining = MaxPoints;
            foreach (var item in series) remaining = write(json, item, remaining);
        });
    }

    private static string Encode(Action<Utf8JsonWriter> write)
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartArray();
            write(json);
            json.WriteEndArray();
        }
        return Encoding.UTF8.GetString(buffer.WrittenSpan);
    }

    private static void Count(ref int remaining, int count)
    {
        remaining -= count;
        if (remaining < 0)
            throw new ArgumentOutOfRangeException(nameof(count), $"A chart supports at most {MaxPoints} points across all series.");
    }

    private static void WriteSeriesHeader(Utf8JsonWriter json, string? id, string? label, string? color)
    {
        json.WriteStartObject();
        WriteLabels(json, id, label, color);
        json.WriteStartArray("data");
    }

    private static void WriteLabels(Utf8JsonWriter json, string? id, string? label, string? color)
    {
        if (id is not null) json.WriteString("id", id);
        if (label is not null) json.WriteString("label", label);
        if (color is not null) json.WriteString("color", color);
    }

    private static void WritePoint(Utf8JsonWriter json, double? point)
    {
        if (point is { } number) json.WriteNumberValue(Finite(number));
        else json.WriteNullValue();
    }

    private static double Finite(double number) => double.IsFinite(number)
        ? number : throw new ArgumentException("Chart values must be finite numbers or null.", nameof(number));
}
