using System.Net;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Awc.Blazor.Tests.Compatibility;

// AD-10 (Served): a Development host serves the Library's static web assets as an app that
// references Awc.Blazor does (the Laboratory's MapStaticAssets): the versioned script, Core's
// modules and every chunk they import with their exact bytes, and nothing version-free.
// This project imports the StaticWebAssets SDK, so its build writes the manifests read here.
public sealed partial class StaticAssetServingTests
{
    private static readonly string Version = CompatibilityPaths.BuildProperty("Version");
    private static readonly string ApplicationName = typeof(StaticAssetServingTests).Assembly.GetName().Name!;

    [GeneratedRegex("\"\\./(p-[A-Za-z0-9_-]+\\.js)\"")]
    private static partial Regex ChunkImport();

    [Fact]
    public async Task TheVersionedAssetsAreServedAndTheVersionFreeFolderIsNot()
    {
        var cancel = TestContext.Current.CancellationToken;
        var endpoints = Path.Combine(AppContext.BaseDirectory, ApplicationName + ".staticwebassets.endpoints.json");
        Assert.True(File.Exists(endpoints), $"missing {endpoints}; the test project must import the StaticWebAssets SDK");

        var builder = WebApplication.CreateBuilder(new WebApplicationOptions
        {
            EnvironmentName = Environments.Development,
            ApplicationName = ApplicationName,
            ContentRootPath = AppContext.BaseDirectory,
        });
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.Logging.ClearProviders();
        await using var app = builder.Build();
        app.MapStaticAssets();
        await app.StartAsync(cancel);

        using var client = new HttpClient { BaseAddress = new Uri(app.Urls.Single()) };
        var root = $"/_content/Awc.Blazor/v/{Version}/";

        async Task<byte[]> Served(string path, string source)
        {
            using var response = await client.GetAsync(path, cancel);
            Assert.True(response.StatusCode == HttpStatusCode.OK, $"{path} returned {(int)response.StatusCode}");
            var body = await response.Content.ReadAsByteArrayAsync(cancel);
            Assert.True(File.ReadAllBytes(source).AsSpan().SequenceEqual(body), $"{path} is not the bytes of {source}");
            return body;
        }

        await Served(root + "awc-bridge.js", Path.Combine(CompatibilityPaths.LibraryScriptDir, "awc-bridge.js"));

        await Served("/_content/Awc.Blazor/AWCUI.Blazor.lib.module.js", Path.Combine(CompatibilityPaths.LibraryScriptDir, "AWCUI.Blazor.lib.module.js"));

        // Story 1.11: MdHead's assets, the icon font, and its license, each from its source.
        foreach (var (path, source) in new[]
        {
            ("core/md3/md3.css", Path.Combine(CompatibilityPaths.CoreMd3Dir, "md3.css")),
            ("core/md3/pre-upgrade.css", Path.Combine(CompatibilityPaths.CoreMd3Dir, "pre-upgrade.css")),
            ("awc-fonts.css", Path.Combine(CompatibilityPaths.LibraryScriptDir, "awc-fonts.css")),
            ("awc-appearance-assets.js", Path.Combine(CompatibilityPaths.LibraryScriptDir, "awc-appearance-assets.js")),
            ("awc-early.js", Path.Combine(CompatibilityPaths.LibraryScriptDir, "awc-early.js")),
            ("fonts/material-symbols-outlined.woff2", Path.Combine(CompatibilityPaths.MaterialSymbolsDir, "material-symbols-outlined.woff2")),
            ("fonts/LICENSE-material-symbols.txt", Path.Combine(CompatibilityPaths.MaterialSymbolsDir, "LICENSE")),
        })
        {
            await Served(root + path, source);
        }

        // awc-text-field.js and the ./p-*.js chunks it imports, followed transitively.
        var pending = new Queue<string>(["awc-text-field.js"]);
        var seen = new HashSet<string>(StringComparer.Ordinal) { "awc-text-field.js" };
        while (pending.TryDequeue(out var module))
        {
            var body = await Served(root + "core/components/" + module, Path.Combine(CompatibilityPaths.CoreComponentsDir, module));
            foreach (Match match in ChunkImport().Matches(System.Text.Encoding.UTF8.GetString(body)))
            {
                if (seen.Add(match.Groups[1].Value)) pending.Enqueue(match.Groups[1].Value);
            }
        }

        Assert.True(seen.Count > 1, "awc-text-field.js imports no chunk; the chunk check saw nothing");

        foreach (var path in new[]
        {
            "/_content/Awc.Blazor/dist/awc-bridge.js",
            "/_content/Awc.Blazor/awc-bridge.js",
            root + "awc-bridge.stamp.json",
            root + "AWCUI.Blazor.lib.module.js",
            "/_content/Awc.Blazor/dist/AWCUI.Blazor.lib.module.js",
            root + "dist/awc-bridge.js",
            "/_content/Awc.Blazor/awc-version.json",
        })
        {
            using var response = await client.GetAsync(path, cancel);
            Assert.True(response.StatusCode == HttpStatusCode.NotFound, $"{path} returned {(int)response.StatusCode}, expected 404");
        }

        await app.StopAsync(cancel);
    }
}
