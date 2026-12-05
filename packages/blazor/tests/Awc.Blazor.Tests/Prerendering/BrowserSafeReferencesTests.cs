using Awc.Blazor.Components;
using Xunit;

namespace Awc.Blazor.Tests.Prerendering;

// FR-36, AD-2: Browser-only mode needs no server-only API. Awc.Blazor.dll references only System.*,
// netstandard, and its current package closure (src/Awc.Blazor/obj/project.assets.json). The
// BrowserSafety WebAssembly app, which calls AddAwcBlazor(), proves the same at build time.
public sealed class BrowserSafeReferencesTests
{
    private static readonly HashSet<string> Closure = new(StringComparer.Ordinal)
    {
        "netstandard",
        "Microsoft.AspNetCore.Authorization",
        "Microsoft.AspNetCore.Components",
        "Microsoft.AspNetCore.Components.Forms",
        "Microsoft.AspNetCore.Components.Web",
        "Microsoft.AspNetCore.Metadata",
        "Microsoft.Extensions.Configuration",
        "Microsoft.Extensions.Configuration.Abstractions",
        "Microsoft.Extensions.Configuration.Binder",
        "Microsoft.Extensions.DependencyInjection",
        "Microsoft.Extensions.DependencyInjection.Abstractions",
        "Microsoft.Extensions.Diagnostics",
        "Microsoft.Extensions.Diagnostics.Abstractions",
        "Microsoft.Extensions.Hosting.Abstractions",
        "Microsoft.Extensions.Logging.Abstractions",
        "Microsoft.Extensions.Options",
        "Microsoft.Extensions.Options.ConfigurationExtensions",
        "Microsoft.Extensions.Primitives",
        "Microsoft.Extensions.Validation",
        "Microsoft.JSInterop",
    };

    /// <summary>Each referenced assembly outside the allowlist, in order.</summary>
    internal static string[] Extra(IEnumerable<string> references) =>
        [.. references
            .Where(name => name != "System" && !name.StartsWith("System.", StringComparison.Ordinal) && !Closure.Contains(name))
            .Distinct(StringComparer.Ordinal)
            .Order(StringComparer.Ordinal)];

    [Fact]
    public void TheLibraryReferencesOnlySystemNetstandardAndItsPackageClosure()
    {
        var references = typeof(MdComponentBase).Assembly.GetReferencedAssemblies().Select(name => name.Name!).ToArray();

        var extra = Extra(references);

        Assert.True(extra.Length == 0, $"Awc.Blazor.dll references assemblies outside the browser-safe allowlist: {string.Join(", ", extra)}");
        Assert.Contains("Microsoft.AspNetCore.Components", references);
        Assert.Contains("Microsoft.Extensions.Configuration.Abstractions", references);
        Assert.Contains("Microsoft.Extensions.Hosting.Abstractions", references);
        Assert.Contains("Microsoft.Extensions.Options", references);
    }

    [Fact]
    public void TheCheckNamesEachExtraAssembly()
    {
        string[] references =
        [
            "System.Runtime", "Microsoft.AspNetCore.Http", "Microsoft.AspNetCore.Components", "netstandard",
            "Microsoft.Extensions.Hosting.Abstractions", "Microsoft.Extensions.Hosting", "Microsoft.AspNetCore.Hosting.Abstractions", "System", "SystemX",
        ];

        Assert.Equal(
            ["Microsoft.AspNetCore.Hosting.Abstractions", "Microsoft.AspNetCore.Http", "Microsoft.Extensions.Hosting", "SystemX"],
            Extra(references));
    }
}
