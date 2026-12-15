using System.Reflection;
using System.Text.Json;
using System.Text.RegularExpressions;
using Awc.Blazor.Components;
using Microsoft.AspNetCore.Components;
using Xunit;

namespace Awc.Blazor.Tests.Generated;

// FR-7: exported component names match the React compatibility aliases, and callbacks match
// the React events map after applying the generator's event overrides.
public sealed partial class ComponentNamingTests
{
    [Fact]
    public void ExportedComponentsMatchTheReactWrappers()
    {
        var exported = NamingCheck.ExportedComponents(typeof(MdTextField).Assembly);
        Assert.Contains(typeof(MdTextField), exported);

        var react = NamingCheck.LoadReact();
        Assert.Equal(84, react.Count);

        var (deferred, callbackNames) = NamingCheck.LoadEventOverrides();
        Assert.Empty(NamingCheck.Problems(exported, react, NamingCheck.LoadHelpers(), deferred, callbackNames));
    }

    // Story 1.11 added MdHead, the first reviewed helper.
    [Fact]
    public void TheHelperAllowlistHoldsOnlyTheReviewedHelpers()
    {
        Assert.Equal(["MdHead", "MdRadioGroup"], NamingCheck.LoadHelpers().Order(StringComparer.Ordinal));
    }

    private static readonly IReadOnlyDictionary<string, IReadOnlySet<string>> FixtureReact = new Dictionary<string, IReadOnlySet<string>>
    {
        ["MdTextField"] = new HashSet<string> { "OnMdInput" },
        ["MdNamed"] = new HashSet<string>(),
    };

    [Fact]
    public void AGeneratedComponentMissingFromReactFails()
    {
        var problems = NamingCheck.Problems([typeof(MdMissing)], FixtureReact, new HashSet<string> { nameof(MdMissing) });
        Assert.Contains(problems, problem => problem.Contains(typeof(MdMissing).FullName!, StringComparison.Ordinal));
    }

    [Fact]
    public void AnAwcPrefixedComponentFails()
    {
        var problems = NamingCheck.Problems([typeof(AwcThing)], FixtureReact, new HashSet<string> { nameof(AwcThing) });
        Assert.Contains(problems, problem => problem.Contains(typeof(AwcThing).FullName!, StringComparison.Ordinal) && problem.Contains("Awc", StringComparison.Ordinal));
    }

    [Fact]
    public void AComponentNeitherInReactNorAllowlistedFails()
    {
        Assert.Contains(
            NamingCheck.Problems([typeof(Helper)], FixtureReact, new HashSet<string>()),
            problem => problem.Contains(typeof(Helper).FullName!, StringComparison.Ordinal));
        Assert.Empty(NamingCheck.Problems([typeof(Helper)], FixtureReact, new HashSet<string> { nameof(Helper) }));
    }

    [Fact]
    public void OnMdCallbacksThatDifferFromTheReactEventsMapFail()
    {
        var problems = NamingCheck.Problems([typeof(MdNamed)], FixtureReact, new HashSet<string>());
        Assert.Contains(problems, problem => problem.Contains(typeof(MdNamed).FullName!, StringComparison.Ordinal) && problem.Contains("OnMdExtra", StringComparison.Ordinal));

        var missing = new Dictionary<string, IReadOnlySet<string>> { ["MdNamed"] = new HashSet<string> { "OnMdExtra", "OnMdOther" } };
        Assert.Contains(NamingCheck.Problems([typeof(MdNamed)], missing, new HashSet<string>()), problem => problem.Contains("OnMdOther", StringComparison.Ordinal));
    }

    [Fact]
    public void ReactEventsMapsAreParsedFromTheWrapperSource()
    {
        Assert.Equal(
            ["OnMdChange", "OnMdClear", "OnMdInput", "OnMdPasswordToggle", "OnMdSearch", "OnMdSpeechResult", "OnMdValidityChange"],
            NamingCheck.ParseEvents("events: {\n onMdInput: 'mdInput',\n onMdChange: 'mdChange', onMdSearch: 'mdSearch', onMdClear: 'mdClear',\n onMdPasswordToggle: 'mdPasswordToggle', onMdSpeechResult: 'mdSpeechResult', onMdValidityChange: 'mdValidityChange'\n } as AwcTextFieldEvents,").Order(StringComparer.Ordinal));
        Assert.Empty(NamingCheck.ParseEvents("events: {} as AwcDividerEvents,"));
    }

    // Fixture components; they live in the test assembly, so the real check never sees them.
    public sealed class MdMissing : MdComponentBase
    {
    }

    public sealed class AwcThing : ComponentBase
    {
    }

    public sealed class Helper : ComponentBase
    {
    }

    public sealed class MdNamed : ComponentBase
    {
        [Parameter] public EventCallback<EventArgs> OnMdExtra { get; set; }
    }
}

internal static partial class NamingCheck
{
    /// <summary>packages/blazor, found by walking up from the test output to Awc.Blazor.slnx.</summary>
    internal static string PackageRoot()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
        {
            if (File.Exists(Path.Combine(directory.FullName, "Awc.Blazor.slnx"))) return directory.FullName;
        }

        throw new InvalidOperationException("Awc.Blazor.slnx was not found above " + AppContext.BaseDirectory);
    }

    internal static string RepositoryRoot() => Path.GetFullPath(Path.Combine(PackageRoot(), "..", ".."));

    /// <summary>Exported concrete component types.</summary>
    internal static Type[] ExportedComponents(Assembly assembly) =>
        [.. assembly.GetExportedTypes().Where(type => type is { IsClass: true, IsAbstract: false } && typeof(IComponent).IsAssignableFrom(type)).OrderBy(type => type.FullName, StringComparer.Ordinal)];

    /// <summary>Public React compatibility alias to its OnMd* callback names (PascalCase React event props).</summary>
    internal static IReadOnlyDictionary<string, IReadOnlySet<string>> LoadReact()
    {
        var directory = Path.Combine(RepositoryRoot(), "packages", "react", "src");
        var barrel = File.ReadAllText(Path.Combine(directory, "components.ts"));
        var components = new Dictionary<string, IReadOnlySet<string>>(StringComparer.Ordinal);
        foreach (Match export in ReactWrapperExport().Matches(barrel))
        {
            var name = export.Groups[1].Value;
            var source = File.ReadAllText(Path.Combine(directory, "components", name + ".ts"));
            var alias = ReactCompatibilityExport().Match(source);
            var expectedAlias = "Md" + name[3..];
            if (!alias.Success || alias.Groups[1].Value != name || alias.Groups[2].Value != expectedAlias)
            {
                throw new InvalidOperationException($"{name} must export {expectedAlias} as its React compatibility alias");
            }

            components.Add(expectedAlias, ParseEvents(source).ToHashSet(StringComparer.Ordinal));
        }

        return components;
    }

    internal static IEnumerable<string> ParseEvents(string source)
    {
        var map = EventsMap().Match(source);
        if (!map.Success) throw new InvalidOperationException("no `events: { ... }` map in the React wrapper");
        return EventEntry().Matches(map.Groups[1].Value).Select(entry => char.ToUpperInvariant(entry.Groups[1].Value[0]) + entry.Groups[1].Value[1..]);
    }

    internal static IReadOnlySet<string> LoadHelpers()
    {
        using var document = JsonDocument.Parse(File.ReadAllText(Path.Combine(PackageRoot(), "generator", "overrides", "helper-components.json")));
        return document.RootElement.GetProperty("components").EnumerateArray()
            .Select(entry => entry.GetProperty("name").GetString()!)
            .ToHashSet(StringComparer.Ordinal);
    }

    internal static (
        IReadOnlyDictionary<string, IReadOnlySet<string>> Deferred,
        IReadOnlyDictionary<string, IReadOnlyDictionary<string, string>> CallbackNames) LoadEventOverrides()
    {
        var directory = Path.Combine(PackageRoot(), "generator", "overrides", "components");
        var deferred = new Dictionary<string, IReadOnlySet<string>>(StringComparer.Ordinal);
        var callbackNames = new Dictionary<string, IReadOnlyDictionary<string, string>>(StringComparer.Ordinal);
        foreach (var file in Directory.EnumerateFiles(directory, "awc-*.json"))
        {
            using var document = JsonDocument.Parse(File.ReadAllText(file));
            if (!document.RootElement.TryGetProperty("events", out var events)) continue;

            // Override files are named by tag (awc-x); the Razor component keeps the Md name.
            var component = string.Concat(("md-" + Path.GetFileNameWithoutExtension(file)[4..]).Split('-').Select(Pascal));
            deferred[component] = events.EnumerateObject()
                .Where(entry => entry.Value.TryGetProperty("deferred", out _) ||
                    (entry.Value.TryGetProperty("parameter", out var parameter) && parameter.ValueKind == JsonValueKind.False &&
                     entry.Value.TryGetProperty("class", out var eventClass) && eventClass.GetString() == "value"))
                .Select(entry => "On" + Pascal(entry.Name))
                .ToHashSet(StringComparer.Ordinal);

            var names = events.EnumerateObject()
                .Where(entry => entry.Value.TryGetProperty("callback", out _))
                .ToDictionary(entry => "On" + Pascal(entry.Name),
                    entry => entry.Value.GetProperty("callback").GetString()!, StringComparer.Ordinal);
            if (names.Count > 0) callbackNames.Add(component, names);
        }

        return (deferred, callbackNames);
    }

    private static string Pascal(string value) => char.ToUpperInvariant(value[0]) + value[1..];

    private static bool IsGenerated(Type type) =>
        typeof(MdComponentBase).IsAssignableFrom(type) ||
        (type.BaseType is { IsGenericType: true } generic && generic.GetGenericTypeDefinition() == typeof(MdInputBase<>));

    private static string[] EventCallbacks(Type type, IReadOnlySet<string> explicitNames) =>
        [.. type.GetProperties(BindingFlags.Instance | BindingFlags.Public)
            .Where(property => (property.Name.StartsWith("OnMd", StringComparison.Ordinal) || explicitNames.Contains(property.Name)) &&
                property.IsDefined(typeof(ParameterAttribute)))
            .Where(property => property.PropertyType == typeof(EventCallback) ||
                (property.PropertyType.IsGenericType && property.PropertyType.GetGenericTypeDefinition() == typeof(EventCallback<>)))
            .Select(property => property.Name)];

    /// <summary>Each problem names the type.</summary>
    internal static List<string> Problems(IEnumerable<Type> exported, IReadOnlyDictionary<string, IReadOnlySet<string>> react,
        IReadOnlySet<string> helpers, IReadOnlyDictionary<string, IReadOnlySet<string>>? deferredEvents = null,
        IReadOnlyDictionary<string, IReadOnlyDictionary<string, string>>? callbackNames = null)
    {
        var problems = new List<string>();
        foreach (var type in exported)
        {
            var name = type.Name.Split('`')[0];
            if (name.StartsWith("Awc", StringComparison.Ordinal))
            {
                problems.Add($"{type.FullName}: exported Blazor components use the Md prefix from the React compatibility alias");
                continue;
            }

            if (!react.TryGetValue(name, out var events))
            {
                if (IsGenerated(type)) problems.Add($"{type.FullName}: generated component has no public React compatibility alias named {name}");
                else if (!helpers.Contains(name)) problems.Add($"{type.FullName}: neither a React component nor listed in generator/overrides/helper-components.json");
                continue;
            }

            var overrides = callbackNames?.GetValueOrDefault(name);
            var explicitNames = (overrides?.Values ?? []).ToHashSet(StringComparer.Ordinal);
            var callbacks = EventCallbacks(type, explicitNames).ToHashSet(StringComparer.Ordinal);
            var expected = events.Select(evt => overrides?.GetValueOrDefault(evt) ?? evt).ToHashSet(StringComparer.Ordinal);
            foreach (var extra in callbacks.Except(expected).Order(StringComparer.Ordinal))
            {
                problems.Add($"{type.FullName}: {extra} does not match the React events map or a callback override");
            }

            var deferred = deferredEvents?.GetValueOrDefault(name);
            foreach (var missing in expected.Except(callbacks).Order(StringComparer.Ordinal))
            {
                if (deferred?.Contains(missing) != true)
                {
                    problems.Add($"{type.FullName}: expected event callback {missing} is missing");
                }
            }
        }

        return problems;
    }

    [GeneratedRegex(@"^export \* from '\./components/(Awc\w+)\.js';\r?$", RegexOptions.Multiline)]
    private static partial Regex ReactWrapperExport();

    [GeneratedRegex(@"^export \{ (Awc\w+) as (Md\w+)\s*[,}]", RegexOptions.Multiline)]
    private static partial Regex ReactCompatibilityExport();

    [GeneratedRegex(@"\bevents:\s*\{([^}]*)\}")]
    private static partial Regex EventsMap();

    [GeneratedRegex(@"(\w+)\s*:\s*'[^']*'")]
    private static partial Regex EventEntry();
}
