using System.Text.Json;
using System.Text.RegularExpressions;
using Xunit;

namespace Awc.Blazor.Tests.Compatibility;

// AD-10: under _content/Awc.Blazor the RCL serves exactly v/<Version>/ plus the version-free
// script build, and v/<Version>/core/components/ plus every .js of Core's dist/components.
// Story 1.11 adds MdHead's Core stylesheets (core/md3/) and the icon font with its license (fonts/).
// Read from the RCL's own build manifest.
public sealed partial class StaticAssetMappingTests
{
    private static readonly string Version = CompatibilityPaths.BuildProperty("Version");

    private sealed record Asset(string Identity, string RelativePath, string Role, string RelatedAsset, string ContentRoot);

    private static (string BasePath, Asset[] Assets, string[] Routes) Manifest() => Manifest(out _);

    private static (string BasePath, Asset[] Assets, string[] Routes) Manifest(out int discoveryPatterns)
    {
        using var document = JsonDocument.Parse(File.ReadAllBytes(CompatibilityPaths.BuildManifest));
        var root = document.RootElement;
        var assets = root.GetProperty("Assets").EnumerateArray().Select(asset => new Asset(
            asset.GetProperty("Identity").GetString()!,
            asset.GetProperty("RelativePath").GetString()!,
            asset.GetProperty("AssetRole").GetString()!,
            asset.GetProperty("RelatedAsset").GetString() ?? string.Empty,
            asset.GetProperty("ContentRoot").GetString()!)).ToArray();
        var routes = root.GetProperty("Endpoints").EnumerateArray().Select(endpoint => endpoint.GetProperty("Route").GetString()!).ToArray();
        discoveryPatterns = root.GetProperty("DiscoveryPatterns").GetArrayLength();
        return (root.GetProperty("BasePath").GetString()!, assets, routes);
    }

    // The SDK writes an optional fingerprint expression into relative paths: a#[.{fingerprint}]?.js.
    [GeneratedRegex(@"#\[[^\]]*\][?!]?")]
    private static partial Regex FingerprintExpression();

    private static string Plain(string relativePath) => FingerprintExpression().Replace(relativePath, string.Empty);

    /// <summary>
    /// The Library files the script build ships, fixed, so a leftover in wwwroot/dist fails here.
    /// awc-bridge.stamp.json is checked by the build and never shipped.
    /// </summary>
    private static readonly string[] LibraryFiles =
    [
        "awc-appearance-assets.js",
        "awc-blazor.css", // Story 1.16: the Shell stylesheet, copied by client/build.mjs
        "awc-bridge.js",
        "awc-early.js", // Story 1.11: the early module MdHead links
        "awc-fonts.css", // Story 1.11: the font sheet MdHead links, copied by client/build.mjs
    ];

    /// <summary>Story 1.11: Core's stylesheets and the icon font MdHead needs, each mapped path to its source file.</summary>
    private static (string RelativePath, string Source)[] HeadAssets() =>
    [
        ($"v/{Version}/core/md3/md3.css", Path.Combine(CompatibilityPaths.CoreMd3Dir, "md3.css")),
        ($"v/{Version}/core/md3/pre-upgrade.css", Path.Combine(CompatibilityPaths.CoreMd3Dir, "pre-upgrade.css")),
        ($"v/{Version}/fonts/material-symbols-outlined.woff2", Path.Combine(CompatibilityPaths.MaterialSymbolsDir, "material-symbols-outlined.woff2")),
        // Served from an unchanged copy under its served name, so NuGet packs it as a file.
        ($"v/{Version}/fonts/LICENSE-material-symbols.txt", CompatibilityPaths.StagedIconFontLicense),
    ];

    [Fact]
    public void TheServedLicenseIsTheIconFontsLicense()
    {
        Assert.Equal(File.ReadAllBytes(Path.Combine(CompatibilityPaths.MaterialSymbolsDir, "LICENSE")), File.ReadAllBytes(CompatibilityPaths.StagedIconFontLicense));
        Assert.Contains("Apache License", File.ReadAllText(CompatibilityPaths.StagedIconFontLicense), StringComparison.Ordinal);
    }

    private static string[] Expected()
    {
        var library = LibraryFiles.Select(file => $"v/{Version}/{file}");
        var core = Directory.EnumerateFiles(CompatibilityPaths.CoreComponentsDir, "*.js")
            .Select(file => $"v/{Version}/core/components/" + Path.GetFileName(file));
        var head = HeadAssets().Select(asset => asset.RelativePath);
        return library.Concat(core).Concat(head).Append("AWCUI.Blazor.lib.module.js").Append("AWCUI.Blazor.modules.json").Order(StringComparer.Ordinal).ToArray();
    }

    [Fact]
    public void PrimaryAssetsAreExactlyTheMappedSet()
    {
        var (basePath, assets, _) = Manifest();
        Assert.Equal("_content/Awc.Blazor", basePath);

        var primary = assets.Where(asset => asset.Role == "Primary").Select(asset => Plain(asset.RelativePath)).Order(StringComparer.Ordinal).ToArray();
        Assert.Equal(Expected(), primary);
        Assert.Contains($"v/{Version}/awc-bridge.js", primary);
        Assert.Contains($"v/{Version}/core/components/awc-text-field.js", primary);
        Assert.True(File.Exists(Path.Combine(CompatibilityPaths.LibraryScriptDir, "awc-bridge.stamp.json")), "the script build writes its stamp");
        Assert.DoesNotContain(assets, asset => asset.Identity.EndsWith("awc-bridge.stamp.json", StringComparison.Ordinal));
    }

    [Fact]
    public void CoreJsCountMatchesCoresBuild()
    {
        var (_, assets, _) = Manifest();
        var coreJs = Directory.GetFiles(CompatibilityPaths.CoreComponentsDir, "*.js").Length;
        Assert.True(coreJs > 0, "Core's dist/components build is missing");
        Assert.Equal(coreJs, assets.Count(asset => asset.Role == "Primary" && Plain(asset.RelativePath).StartsWith($"v/{Version}/core/components/", StringComparison.Ordinal)));
    }

    [Fact]
    public void EachMappedAssetComesFromItsSource()
    {
        var (_, assets, _) = Manifest();
        var scriptDir = Path.GetFullPath(CompatibilityPaths.LibraryScriptDir) + Path.DirectorySeparatorChar;
        var coreDir = Path.GetFullPath(CompatibilityPaths.CoreComponentsDir) + Path.DirectorySeparatorChar;
        // Story 1.11: each head asset comes from its own file, whose folder is its content root.
        var head = HeadAssets().ToDictionary(asset => asset.RelativePath, asset => Path.GetFullPath(asset.Source), StringComparer.Ordinal);
        foreach (var asset in assets.Where(asset => asset.Role == "Primary"))
        {
            var relative = Plain(asset.RelativePath);
            if (head.TryGetValue(relative, out var file))
            {
                Assert.Equal(file, Path.GetFullPath(asset.Identity));
                Assert.Equal(Path.GetDirectoryName(file) + Path.DirectorySeparatorChar, Path.GetFullPath(asset.ContentRoot));
                continue;
            }

            // The SDK creates this current-project manifest when it discovers an initializer.
            if (relative == "AWCUI.Blazor.modules.json")
            {
                Assert.EndsWith("jsmodules/jsmodules.build.manifest.json", asset.Identity.Replace('\\', '/'), StringComparison.Ordinal);
                continue;
            }

            var source = relative.StartsWith($"v/{Version}/core/components/", StringComparison.Ordinal) ? coreDir : scriptDir;
            Assert.StartsWith(source, Path.GetFullPath(asset.Identity), StringComparison.Ordinal);
            // The Development file provider resolves an asset as content root + the rest of its
            // identity, so the source folder must be the content root (Core is outside the project).
            Assert.Equal(source, Path.GetFullPath(asset.ContentRoot));
        }
    }

    [Fact]
    public void NothingElseIsServed()
    {
        var (_, assets, routes) = Manifest(out var discoveryPatterns);
        // The SDK's Development-only wwwroot/** pattern would serve wwwroot/dist version-free.
        Assert.Equal(0, discoveryPatterns);
        var primaries = assets.Where(asset => asset.Role == "Primary").Select(asset => asset.Identity).ToHashSet(StringComparer.Ordinal);
        foreach (var asset in assets)
        {
            // Only the SDK's compressed alternatives of mapped assets may sit beside them.
            if (asset.Role != "Primary") Assert.Contains(asset.RelatedAsset, primaries);
            Assert.StartsWith(Path.GetFullPath(asset.ContentRoot), Path.GetFullPath(asset.Identity), StringComparison.Ordinal);
            var relative = Plain(asset.RelativePath);
            if (!relative.StartsWith("AWCUI.Blazor.lib.module", StringComparison.Ordinal) && !relative.StartsWith("AWCUI.Blazor.modules", StringComparison.Ordinal))
                Assert.StartsWith($"v/{Version}/", relative, StringComparison.Ordinal);
            Assert.DoesNotMatch(@"\.(?:map|d\.ts)(?:\.gz|\.br)?$", relative);
            Assert.DoesNotContain("awc-version.json", asset.Identity, StringComparison.Ordinal);
            foreach (var excluded in new[] { "/dist/esm/", "/dist/components-csr/", "/loader/", "/hydrate/" })
            {
                Assert.DoesNotContain(excluded, asset.Identity.Replace('\\', '/'), StringComparison.Ordinal);
            }
        }

        // No version-free copy of wwwroot/dist, and no root-absolute route.
        Assert.NotEmpty(routes);
        Assert.All(routes.Where(route => !Regex.IsMatch(route, @"^AWCUI\.Blazor(?:\.[a-z0-9]+)?\.(?:lib\.module\.js|modules\.json)(?:\.gz|\.br)?$")), route => Assert.StartsWith($"v/{Version}/", route, StringComparison.Ordinal));
    }

    [Fact]
    public void TheRootInitializerHasTheSdkLibraryModuleTrait()
    {
        using var document = JsonDocument.Parse(File.ReadAllBytes(CompatibilityPaths.BuildManifest));
        var initializer = Assert.Single(document.RootElement.GetProperty("Assets").EnumerateArray(), asset =>
            Plain(asset.GetProperty("RelativePath").GetString()!) == "AWCUI.Blazor.lib.module.js" && asset.GetProperty("AssetRole").GetString() == "Primary");
        Assert.Equal("JSModule", initializer.GetProperty("AssetTraitName").GetString());
        Assert.Equal("JSLibraryModule", initializer.GetProperty("AssetTraitValue").GetString());
        // The NuGet identity changes discovery, while the assembly/API and runtime URLs stay stable.
        Assert.Equal("AWCUI.Blazor", initializer.GetProperty("SourceId").GetString());
        Assert.Equal("_content/Awc.Blazor", initializer.GetProperty("BasePath").GetString());
    }

}
