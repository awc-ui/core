using System.Reflection;
using System.Text.Json;
using System.Text.RegularExpressions;
using Awc.Blazor.Components;
using Awc.Blazor.Prerendering;
using Xunit;

namespace Awc.Blazor.Tests.Generated;

// The generator's reserved names (generator/reserved-names.json) must cover every member a
// generated partial or prerender request record could hide (CS0108 under TreatWarningsAsErrors)
// and every hand-written public type in Awc.Blazor.Components, so a collision fails generation,
// not the C# build.
public sealed partial class ReservedNamesTests
{
    private static JsonElement Reserved()
    {
        using var document = JsonDocument.Parse(File.ReadAllText(Path.Combine(NamingCheck.PackageRoot(), "generator", "reserved-names.json")));
        return document.RootElement.Clone();
    }

    private static HashSet<string> Strings(JsonElement array) =>
        array.EnumerateArray().Select(item => item.GetString()!).ToHashSet(StringComparer.Ordinal);

    [Theory]
    [InlineData(typeof(MdComponentBase), "MdComponentBase")]
    [InlineData(typeof(MdInputBase<string>), "MdInputBase")]
    [InlineData(typeof(AwcPrerenderRequest), "AwcPrerenderRequest")]
    public void EveryMemberAGeneratedPartialCouldHideIsReserved(Type @base, string key)
    {
        var reserved = Strings(Reserved().GetProperty("inheritedMembers").GetProperty(key));

        var missing = AccessibleMembers(@base).Where(name => !reserved.Contains(name)).Order(StringComparer.Ordinal).ToArray();

        Assert.True(missing.Length == 0, $"add to generator/reserved-names.json inheritedMembers.{key}: {string.Join(", ", missing)}");
        if (@base == typeof(AwcPrerenderRequest))
        {
            Assert.Subset(reserved, new HashSet<string>(StringComparer.Ordinal) { "Tag", "Children", "EqualityContract", "PrintMembers" });
            return;
        }

        Assert.Contains("ImmutableParameters", reserved);
        Assert.Contains("ImmutableParameterValue", reserved);
        Assert.Contains("Prerenderer", reserved);
        Assert.Contains("CreatePrerenderRequest", reserved);
    }

    // Instance and static members visible to a derived class in the Library: public and protected
    // members anywhere in the hierarchy, plus internal ones declared in Awc.Blazor.
    private static IEnumerable<string> AccessibleMembers(Type type)
    {
        const BindingFlags Flags = BindingFlags.Instance | BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly;
        var library = typeof(MdComponentBase).Assembly;
        var names = new HashSet<string>(StringComparer.Ordinal);
        for (var current = type; current is not null; current = current.BaseType)
        {
            var sameAssembly = current.Assembly == library;
            foreach (var member in current.GetMembers(Flags))
            {
                if (member.Name.Contains('.') || member.Name.Contains('<') || member is ConstructorInfo or Type) continue;
                var methods = member switch
                {
                    MethodInfo method when !method.IsSpecialName => [method],
                    PropertyInfo property => new[] { property.GetMethod, property.SetMethod }.OfType<MethodInfo>().ToArray(),
                    EventInfo @event => new[] { @event.AddMethod }.OfType<MethodInfo>().ToArray(),
                    _ => [],
                };
                var visible = member is FieldInfo field
                    ? Visible(field.IsPublic, field.IsFamily, field.IsFamilyOrAssembly, field.IsAssembly || field.IsFamilyAndAssembly, sameAssembly)
                    : methods.Any(method => Visible(method.IsPublic, method.IsFamily, method.IsFamilyOrAssembly, method.IsAssembly || method.IsFamilyAndAssembly, sameAssembly));
                if (visible) names.Add(member.Name);
            }
        }

        return names;
    }

    private static bool Visible(bool isPublic, bool isFamily, bool isFamilyOrAssembly, bool isAssembly, bool sameAssembly) =>
        isPublic || isFamily || isFamilyOrAssembly || (isAssembly && sameAssembly);

    [Fact]
    public void EveryHandWrittenPublicTypeInTheComponentsNamespaceIsReserved()
    {
        var reserved = Strings(Reserved().GetProperty("handWrittenTypes"));
        var generated = Directory.EnumerateFiles(Path.Combine(NamingCheck.PackageRoot(), "src", "Awc.Blazor", "Components", "Generated"), "*.g.cs")
            .SelectMany(file => GeneratedType().Matches(File.ReadAllText(file)).Select(match => match.Groups[1].Value))
            .ToHashSet(StringComparer.Ordinal);
        Assert.Contains("MdTextField", generated);

        var exported = typeof(MdComponentBase).Assembly.GetExportedTypes()
            .Where(type => type.Namespace == "Awc.Blazor.Components" && !type.IsNested)
            .Select(type => type.Name.Split('`')[0])
            .ToHashSet(StringComparer.Ordinal);

        var missing = exported.Where(name => !generated.Contains(name) && !reserved.Contains(name)).Order(StringComparer.Ordinal).ToArray();
        Assert.True(missing.Length == 0, $"add to generator/reserved-names.json handWrittenTypes: {string.Join(", ", missing)}");
        Assert.Subset(exported, reserved);
    }

    [GeneratedRegex(@"^public (?:sealed partial class|sealed class|enum) (\w+)", RegexOptions.Multiline)]
    private static partial Regex GeneratedType();
}
