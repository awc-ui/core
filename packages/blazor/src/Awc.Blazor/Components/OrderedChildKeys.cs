using System.Globalization;

namespace Awc.Blazor.Internal.Components;

internal sealed record KeyedChild<T>(string Key, T Data);

internal static class OrderedChildKeys
{
    internal static (IReadOnlyList<KeyedChild<T>> Children, int Duplicates) Resolve<T>(
        IReadOnlyList<T> source, Func<T, string?> getKey)
    {
        var preferred = source.Select(child => NonEmpty(getKey(child))).ToArray();
        var used = new HashSet<string>(StringComparer.Ordinal);
        var reserved = preferred.OfType<string>().ToHashSet(StringComparer.Ordinal);
        var result = new List<KeyedChild<T>>(source.Count);
        var duplicates = 0;
        for (var index = 0; index < source.Count; index++)
        {
            var key = preferred[index];
            if (key is null)
            {
                key = "@" + index.ToString(CultureInfo.InvariantCulture);
                while (reserved.Contains(key) || used.Contains(key))
                {
                    key += "@";
                }
            }

            if (used.Add(key))
            {
                result.Add(new(key, source[index]));
            }
            else
            {
                duplicates++;
            }
        }

        return (result.AsReadOnly(), duplicates);
    }

    private static string? NonEmpty(string? value) => string.IsNullOrEmpty(value) ? null : value;
}
