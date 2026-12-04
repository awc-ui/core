using System.Text.Json;
using Awc.Blazor.Internal.Protocol;

namespace Awc.Blazor.Tests.Protocol;

/// <summary>Reads the golden fixtures in <c>packages/blazor/protocol/fixtures/</c>, which the script suite replays too.</summary>
internal static class ProtocolFixtures
{
    internal sealed record ValidEntry(string File, string Name, ProtocolDirection Direction, JsonElement Message, JsonElement Expected)
    {
        public override string ToString() => $"{File}: \"{Name}\"";
    }

    internal sealed record InvalidEntry(string File, string Name, ProtocolDirection Direction, string Json, string? Member, bool DotNetOnly)
    {
        public override string ToString() => $"{File}: \"{Name}\"";
    }

    internal static string Root { get; } = FindRoot();

    // Walks up from the test output directory to packages/blazor.
    private static string FindRoot()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
        {
            var candidate = Path.Combine(directory.FullName, "protocol", "fixtures");
            if (File.Exists(Path.Combine(candidate, "catalog.json")))
            {
                return candidate;
            }
        }

        throw new InvalidOperationException("protocol/fixtures/catalog.json was not found above " + AppContext.BaseDirectory);
    }

    internal static JsonElement Read(string relativePath)
    {
        using var document = JsonDocument.Parse(File.ReadAllText(Path.Combine(Root, relativePath)));
        return document.RootElement.Clone();
    }

    internal static ProtocolDirection Direction(string? text) => text switch
    {
        "toScript" => ProtocolDirection.ToScript,
        "toDotNet" => ProtocolDirection.ToDotNet,
        _ => throw new InvalidOperationException("Unknown fixture direction " + text),
    };

    internal static string[] MessageFiles() =>
        Directory.GetFiles(Path.Combine(Root, "messages"), "*.json")
            .Select(path => Path.GetFileName(path))
            .Order(StringComparer.Ordinal)
            .ToArray();

    internal static string[] CrossingFiles() =>
        Directory.GetFiles(Path.Combine(Root, "crossing"), "*.json")
            .Select(path => Path.GetFileName(path))
            .Order(StringComparer.Ordinal)
            .ToArray();

    internal static IReadOnlyList<ValidEntry> Valid()
    {
        var entries = new List<ValidEntry>();
        foreach (var file in MessageFiles())
        {
            var document = Read("messages/" + file);
            var fileDirection = document.TryGetProperty("direction", out var direction) ? direction.GetString() : null;
            foreach (var entry in document.GetProperty("valid").EnumerateArray())
            {
                var message = entry.GetProperty("message");
                var expected = entry.TryGetProperty("canonical", out var canonical) ? canonical : message;
                var entryDirection = entry.TryGetProperty("direction", out var own) ? own.GetString() : fileDirection;
                entries.Add(new(file, entry.GetProperty("name").GetString()!, Direction(entryDirection), message, expected));
            }
        }

        return entries;
    }

    internal static IReadOnlyList<InvalidEntry> Invalid()
    {
        var entries = new List<InvalidEntry>();
        foreach (var file in MessageFiles())
        {
            foreach (var entry in Read("messages/" + file).GetProperty("invalid").EnumerateArray())
            {
                entries.Add(new(
                    file,
                    entry.GetProperty("name").GetString()!,
                    Direction(entry.GetProperty("direction").GetString()),
                    entry.GetProperty("json").GetString()!,
                    entry.TryGetProperty("member", out var member) ? member.GetString() : null,
                    entry.TryGetProperty("dotnetOnly", out var dotnetOnly) && dotnetOnly.GetBoolean()));
            }
        }

        return entries;
    }

    internal static string[] Strings(JsonElement array) =>
        array.EnumerateArray().Select(item => item.GetString()!).ToArray();

    internal static bool JsonEquals(string json, JsonElement expected)
    {
        using var actual = JsonDocument.Parse(json);
        return JsonElement.DeepEquals(actual.RootElement, expected);
    }
}
