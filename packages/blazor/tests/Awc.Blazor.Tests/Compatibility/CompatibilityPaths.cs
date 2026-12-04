using System.Reflection;
using Awc.Blazor.Tests.Generated;

namespace Awc.Blazor.Tests.Compatibility;

/// <summary>Paths of the Library build that the Compatibility tests read (Story 1.10).</summary>
internal static class CompatibilityPaths
{
    internal static string PackageRoot => NamingCheck.PackageRoot();

    internal static string LibraryProject => Path.Combine(PackageRoot, "src", "Awc.Blazor", "Awc.Blazor.csproj");

    /// <summary>obj/awc-version.json, written by Awc.Blazor.Assets.targets.</summary>
    internal static string VersionFile => Path.Combine(PackageRoot, "src", "Awc.Blazor", "obj", "awc-version.json");

    /// <summary>The version-free Library script build (client/build.mjs).</summary>
    internal static string LibraryScriptDir => Path.Combine(PackageRoot, "src", "Awc.Blazor", "wwwroot", "dist");

    /// <summary>Core's hydration-capable build, reached through the declared workspace dependency.</summary>
    internal static string CoreComponentsDir => Path.Combine(PackageRoot, "node_modules", "@awc-ui", "core", "dist", "components");

    /// <summary>Core's dist/md3 build, whose md3.css and pre-upgrade.css MdHead links (Story 1.11).</summary>
    internal static string CoreMd3Dir => Path.Combine(PackageRoot, "node_modules", "@awc-ui", "core", "dist", "md3");

    /// <summary>The material-symbols devDependency, the icon font and its license (Story 1.11).</summary>
    internal static string MaterialSymbolsDir => Path.Combine(PackageRoot, "node_modules", "material-symbols");

    /// <summary>The license's unchanged copy under its served name, which Awc.Blazor.Assets.targets maps (Story 1.11).</summary>
    internal static string StagedIconFontLicense =>
        Path.Combine(PackageRoot, "src", "Awc.Blazor", "obj", Configuration, "net10.0", "awc-fonts", "LICENSE-material-symbols.txt");

    /// <summary>The configuration this test assembly, and so the Library, was built in.</summary>
    internal static string Configuration =>
        typeof(CompatibilityPaths).Assembly.GetCustomAttribute<AssemblyConfigurationAttribute>()?.Configuration
        ?? throw new InvalidOperationException("The test assembly has no AssemblyConfigurationAttribute.");

    internal static string BuildManifest =>
        Path.Combine(PackageRoot, "src", "Awc.Blazor", "obj", Configuration, "net10.0", "staticwebassets.build.json");

    /// <summary>Reads a property that packages/blazor/Directory.Build.props sets.</summary>
    internal static string BuildProperty(string name)
    {
        var props = System.Xml.Linq.XDocument.Load(Path.Combine(PackageRoot, "Directory.Build.props"));
        return props.Descendants(name).Single().Value;
    }
}
