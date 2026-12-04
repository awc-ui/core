using System.Reflection;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using AngleSharp.Dom;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Compatibility;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Tests.Compatibility;
using Awc.Blazor.Tests.Protocol;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Xunit;

namespace Awc.Blazor.Tests.Head;

// Story 1.11 (FR-3, AD-8, AD-10, AD-26): MdHead renders three JSON metas, four stylesheet links, and
// external module scripts, every URL through Assets, and nothing else. One test per row of the
// story's I/O matrix, plus the golden fixture and the markup scan.
public sealed partial class MdHeadTests : BunitContext
{
    private static readonly string[] Files = ["core/md3/md3.css", "awc-fonts.css", "core/md3/pre-upgrade.css", "awc-blazor.css"];

    private static string BasePath => MdHeadModel.Embedded.AssetBasePath;

    private static string[] StylesheetKeys => [.. Files.Select(file => BasePath + file)];

    private static string EarlyModuleKey => BasePath + "awc-early.js";

    private static string AppearanceModuleKey => BasePath + "awc-appearance-assets.js";

    private static JsonElement Fixture(string meta) => ProtocolFixtures.Read(Path.Combine("head", "metas.json")).GetProperty(meta);

    private IRenderedComponent<MdHead> RenderHead(string? nonce = null, bool withNonce = false) =>
        withNonce ? Render<MdHead>(parameters => parameters.Add(head => head.Nonce, nonce)) : Render<MdHead>();

    private static IElement[] Elements(IRenderedComponent<MdHead> head)
    {
        // Between the elements there is at most white space.
        Assert.All(head.Nodes.Where(node => node is not IElement), node => Assert.True(string.IsNullOrWhiteSpace(node.TextContent), $"unexpected node: {node.TextContent}"));
        return [.. head.Nodes.OfType<IElement>()];
    }

    private static string Content(IRenderedComponent<MdHead> head, string meta) =>
        head.Find($"meta[name=\"{meta}\"]").GetAttribute("content")!;

    private static string[] AttributeNames(IElement element) => [.. element.Attributes.Select(attribute => attribute.Name).Order(StringComparer.Ordinal)];

    [Fact]
    public void Defaults()
    {
        // No AddAwcBlazor: the host's own options plumbing is enough.
        var head = RenderHead();

        var elements = Elements(head);
        Assert.Equal(["META", "META", "META", "LINK", "LINK", "LINK", "LINK", "SCRIPT", "SCRIPT"], elements.Select(element => element.TagName));

        Assert.Equal(["awc-compat", "awc-config", "awc-strings"], elements[..3].Select(element => element.GetAttribute("name")));
        Assert.All(elements[..3], element => Assert.Equal(["content", "name"], AttributeNames(element)));

        Assert.Equal(["tokens", "icon-font-rules", "pre-upgrade", "library"],
            elements[3..7].Select(element => element.GetAttribute("data-awc-head-asset")));
        Assert.Equal(["data-awc-font-src", "data-awc-head-asset", "href", "rel"], AttributeNames(elements[4]));
        Assert.Equal(BasePath + "fonts/material-symbols-outlined.woff2", elements[4].GetAttribute("data-awc-font-src"));
        Assert.All(new[] { elements[3], elements[5], elements[6] },
            element => Assert.Equal(["data-awc-head-asset", "href", "rel"], AttributeNames(element)));
        Assert.All(elements[3..7], element => Assert.Equal("stylesheet", element.GetAttribute("rel")));
        Assert.Equal(StylesheetKeys, elements[3..7].Select(element => element.GetAttribute("href")));

        var script = elements[7];
        Assert.Equal(["src", "type"], AttributeNames(script));
        Assert.Equal("module", script.GetAttribute("type"));
        Assert.Equal(EarlyModuleKey, script.GetAttribute("src"));
        Assert.Equal(string.Empty, script.InnerHtml);
        var appearance = elements[8];
        Assert.Equal(["async", "src", "type"], AttributeNames(appearance));
        Assert.Equal("module", appearance.GetAttribute("type"));
        Assert.Equal(AppearanceModuleKey, appearance.GetAttribute("src"));
        Assert.Equal(string.Empty, appearance.InnerHtml);

        // Every URL is relative: never root-absolute, never with a scheme.
        foreach (var url in elements[3..].Select(element => element.GetAttribute("href") ?? element.GetAttribute("src")!))
        {
            Assert.StartsWith($"_content/Awc.Blazor/v/{CompatibilityPaths.BuildProperty("Version")}/", url, StringComparison.Ordinal);
        }

        Assert.Equal(Fixture("awc-config").GetRawText(), Content(head, "awc-config"));
        Assert.Equal(Fixture("awc-strings").GetRawText(), Content(head, "awc-strings"));

        var versionFile = File.ReadAllBytes(CompatibilityPaths.VersionFile);
        Assert.Equal((byte)'\n', versionFile[^1]);
        Assert.Equal(Encoding.UTF8.GetString(versionFile.AsSpan(..^1)), Content(head, "awc-compat"));
    }

    [Fact]
    public void Fingerprint()
    {
        var fingerprinted = BasePath + "awc-fonts.abc123.css";
        AddAsset(fingerprinted, label: BasePath + "awc-fonts.css");
        var fingerprintedFont = BasePath + "fonts/material-symbols-outlined.abc123.woff2";
        AddAsset(fingerprintedFont, label: BasePath + "fonts/material-symbols-outlined.woff2");

        var elements = Elements(RenderHead());

        Assert.Equal(
            [StylesheetKeys[0], fingerprinted, StylesheetKeys[2], StylesheetKeys[3]],
            elements.Where(element => element.TagName == "LINK").Select(element => element.GetAttribute("href")));
        Assert.Equal(fingerprintedFont, elements[4].GetAttribute("data-awc-font-src"));
        Assert.Equal([EarlyModuleKey, AppearanceModuleKey], elements[7..].Select(element => element.GetAttribute("src")));
    }

    [Fact]
    public void Nonce()
    {
        var elements = Elements(RenderHead("r4nd0m", withNonce: true));

        Assert.All(elements.Where(element => element.TagName is "LINK" or "SCRIPT"), element => Assert.Equal("r4nd0m", element.GetAttribute("nonce")));
        Assert.Equal(6, elements.Count(element => element.HasAttribute("nonce")));
        Assert.All(elements.Where(element => element.TagName == "META"), element => Assert.False(element.HasAttribute("nonce")));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" ")] // Review E5: a blank nonce matches no CSP nonce source.
    [InlineData("\t\r\n")]
    public void NoNonce(string? nonce)
    {
        var elements = Elements(RenderHead(nonce, withNonce: true));

        Assert.Equal(9, elements.Length);
        Assert.All(elements, element => Assert.False(element.HasAttribute("nonce")));
    }

    [Fact]
    public void Overrides()
    {
        // Configured the documented way (Story 1.9's AddAwcBlazor), which only configures these options.
        Services.AddAwcBlazor(options =>
        {
            options.SubmitFlushCeiling = TimeSpan.FromSeconds(3);
            options.Strings.Retry = "Try again";
            options.Strings.EditTooLarge = "Shorten this draft";
            // Whole milliseconds, truncated; both ends of the range are accepted.
            options.AssetFailureCeiling = TimeSpan.FromTicks(19_999);
            options.AssetSlowThreshold = TimeSpan.FromMilliseconds(275);
            options.AbandonmentCeiling = TimeSpan.FromMilliseconds(int.MaxValue);
            options.ServerRenderCeiling = TimeSpan.FromMilliseconds(1);
        });

        var head = RenderHead();

        Assert.Equal("{\"submitFlushMs\":3000,\"assetFailureMs\":1,\"assetSlowMs\":275,\"abandonmentMs\":2147483647,\"serverRenderMs\":1}", Content(head, "awc-config"));
        Assert.Equal("{\"slow\":\"Still loading\",\"failed\":\"Could not load\",\"retry\":\"Try again\",\"unsavedInput\":\"Unsaved input\",\"editTooLarge\":\"Shorten this draft\",\"reloadWarning\":\"Retry reloads the page and may discard unsaved input.\",\"pending\":\"Pending\"}", Content(head, "awc-strings"));
    }

    private static readonly (string Name, Func<AwcBlazorOptions, TimeSpan> Get, Action<AwcBlazorOptions, TimeSpan> Set, TimeSpan Default)[] Ceilings =
    [
        (nameof(AwcBlazorOptions.SubmitFlushCeiling), options => options.SubmitFlushCeiling, (options, value) => options.SubmitFlushCeiling = value, TimeSpan.FromSeconds(1)),
        (nameof(AwcBlazorOptions.AssetFailureCeiling), options => options.AssetFailureCeiling, (options, value) => options.AssetFailureCeiling = value, TimeSpan.FromSeconds(10)),
        (nameof(AwcBlazorOptions.AssetSlowThreshold), options => options.AssetSlowThreshold, (options, value) => options.AssetSlowThreshold = value, TimeSpan.FromSeconds(2)),
        (nameof(AwcBlazorOptions.AbandonmentCeiling), options => options.AbandonmentCeiling, (options, value) => options.AbandonmentCeiling = value, TimeSpan.FromSeconds(30)),
        (nameof(AwcBlazorOptions.ServerRenderCeiling), options => options.ServerRenderCeiling, (options, value) => options.ServerRenderCeiling = value, TimeSpan.FromSeconds(2)),
    ];

    [Fact]
    public void BadCeiling()
    {
        TimeSpan[] bad =
        [
            TimeSpan.Zero,
            TimeSpan.FromTicks(TimeSpan.TicksPerMillisecond - 1),
            TimeSpan.FromMilliseconds(-1),
            Timeout.InfiniteTimeSpan,
            TimeSpan.MinValue,
            TimeSpan.FromMilliseconds(int.MaxValue) + TimeSpan.FromTicks(1),
            TimeSpan.MaxValue,
        ];
        foreach (var (name, get, set, @default) in Ceilings)
        {
            var options = new AwcBlazorOptions();
            Assert.Equal(@default, get(options));
            set(options, TimeSpan.FromMilliseconds(1500));
            foreach (var value in bad)
            {
                var exception = Assert.Throws<ArgumentOutOfRangeException>("value", () => set(options, value));
                Assert.Contains(name, exception.Message, StringComparison.Ordinal);
                // The old value is kept.
                Assert.Equal(TimeSpan.FromMilliseconds(1500), get(options));
            }
        }
    }

    private static readonly (string Name, Func<AwcUiStrings, string> Get, Action<AwcUiStrings, string> Set, string Default)[] Strings =
    [
        (nameof(AwcUiStrings.Slow), strings => strings.Slow, (strings, value) => strings.Slow = value, "Still loading"),
        (nameof(AwcUiStrings.Failed), strings => strings.Failed, (strings, value) => strings.Failed = value, "Could not load"),
        (nameof(AwcUiStrings.Retry), strings => strings.Retry, (strings, value) => strings.Retry = value, "Retry"),
        (nameof(AwcUiStrings.UnsavedInput), strings => strings.UnsavedInput, (strings, value) => strings.UnsavedInput = value, "Unsaved input"),
        (nameof(AwcUiStrings.EditTooLarge), strings => strings.EditTooLarge, (strings, value) => strings.EditTooLarge = value, "This edit is too large to save. Shorten the text and try again."),
        (nameof(AwcUiStrings.ReloadWarning), strings => strings.ReloadWarning, (strings, value) => strings.ReloadWarning = value, "Retry reloads the page and may discard unsaved input."),
        (nameof(AwcUiStrings.Pending), strings => strings.Pending, (strings, value) => strings.Pending = value, "Pending"),
    ];

    [Fact]
    public void BadString()
    {
        foreach (var (name, get, set, @default) in Strings)
        {
            var strings = new AwcBlazorOptions().Strings;
            Assert.Equal(@default, get(strings));
            set(strings, "Custom");
            foreach (var value in new[] { null!, string.Empty, " ", "\t\r\n" })
            {
                var exception = Assert.ThrowsAny<ArgumentException>(() => set(strings, value));
                Assert.Contains(name, exception.Message, StringComparison.Ordinal);
                Assert.Equal("Custom", get(strings));
            }
        }
    }

    [Fact]
    public void MarkupInAString()
    {
        Services.Configure<AwcBlazorOptions>(options => options.Strings.Failed = "<script>\"x\"");

        var head = RenderHead();

        // Only MdHead's own elements: the string opened none.
        Assert.Equal(9, Elements(head).Length);
        Assert.Equal(2, head.FindAll("script").Count);
        var content = Content(head, "awc-strings");
        Assert.Contains("\"failed\":\"\\u003Cscript\\u003E\\u0022x\\u0022\"", content, StringComparison.Ordinal);
        Assert.DoesNotContain("<", content, StringComparison.Ordinal);
        Assert.Equal("<script>\"x\"", JsonDocument.Parse(content).RootElement.GetProperty("failed").GetString());
        Assert.DoesNotContain("<script>\"x\"", head.Markup, StringComparison.Ordinal);
    }

    [Fact]
    public void UnusableVersionFile()
    {
        var assembly = typeof(MdHead).Assembly;
        var (library, protocol) = AwcCompatibilitySet.Expected(assembly);
        Assert.NotEqual(string.Empty, library);

        // A missing file (the embedded source reads null) and files that fail TryParse.
        foreach (var file in new byte[]?[] { null, [], "not json"u8.ToArray(), "{\"library\":\"1.1.0\",\"core\":\"1.1.0\"}\n"u8.ToArray(), "{\"library\":\"1.1\",\"core\":\"1.1.0\",\"protocol\":1}"u8.ToArray() })
        {
            var model = MdHeadModel.Create(file, assembly);

            Assert.Equal(library, model.Compatibility.Library);
            Assert.Equal(library, model.Compatibility.Core);
            Assert.Equal(protocol, model.Compatibility.Protocol);
            Assert.Equal($"{{\"library\":\"{library}\",\"core\":\"{library}\",\"protocol\":{protocol}}}", model.CompatJson);
            Assert.Equal([.. Files.Select(each => $"_content/Awc.Blazor/v/{library}/{each}")], model.Stylesheets.Select(asset => asset.Key));
            Assert.Equal($"_content/Awc.Blazor/v/{library}/awc-early.js", model.EarlyModuleKey);
        }
    }

    [Fact]
    public void TheFixturesCompatBytesComeBackByteForByte()
    {
        var compat = Fixture("awc-compat").GetRawText();
        foreach (var file in new[] { compat + "\n", compat })
        {
            var model = MdHeadModel.Create(Encoding.UTF8.GetBytes(file), typeof(MdHead).Assembly);

            Assert.Equal(Encoding.UTF8.GetBytes(compat), Encoding.UTF8.GetBytes(model.CompatJson));
            Assert.Equal("0.0.0-fixture", model.Compatibility.Library);
            Assert.Equal(Fixture("awc-compat").GetProperty("protocol").GetInt32(), model.Compatibility.Protocol);
        }
    }

    // Review B8/E3: a file that parses but names another Library keeps the meta's values, while the
    // links stay under the running assembly's version, the one its assets are mapped under.
    [Fact]
    public void AVersionFileForAnotherLibraryKeepsTheAssemblysPaths()
    {
        var assembly = typeof(MdHead).Assembly;
        var (library, _) = AwcCompatibilitySet.Expected(assembly);
        Assert.NotEqual("9.9.9", library);

        var model = MdHeadModel.Create("{\"core\":\"9.9.9\",\"protocol\":7,\"library\":\"9.9.9\"}\n"u8.ToArray(), assembly);

        Assert.Equal("{\"library\":\"9.9.9\",\"core\":\"9.9.9\",\"protocol\":7}", model.CompatJson);
        Assert.Equal($"_content/Awc.Blazor/v/{library}/", model.AssetBasePath);
        Assert.Equal([.. Files.Select(each => $"_content/Awc.Blazor/v/{library}/{each}")], model.Stylesheets.Select(asset => asset.Key));
        Assert.Equal($"_content/Awc.Blazor/v/{library}/awc-early.js", model.EarlyModuleKey);
    }

    [GeneratedRegex(@"<script(?![^>]*\ssrc=)", RegexOptions.IgnoreCase)]
    private static partial Regex InlineScript();

    [GeneratedRegex(@"\son[a-z]*\s*=", RegexOptions.IgnoreCase)]
    private static partial Regex EventHandlerAttribute();

    // MdHead's own markup; strings with markup in them are MarkupInAString's case.
    [Fact]
    public void TheMarkupHasNoStyleInlineScriptOrEventHandler()
    {
        foreach (var markup in new[] { RenderHead().Markup, RenderHead("r4nd0m", withNonce: true).Markup })
        {
            Assert.DoesNotContain("<style", markup, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("style=", markup, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotMatch(InlineScript(), markup);
            Assert.DoesNotMatch(EventHandlerAttribute(), markup);
            Assert.Equal(2, Regex.Count(markup, "<script", RegexOptions.IgnoreCase));
        }
    }

    // Review B7/E8: AddAwcBlazor validates its options on start, so a rejected value fails start
    // instead of every page that renders MdHead.
    [Fact]
    public async Task AValueTheOptionsRejectFailsHostStartNotRender()
    {
        var builder = Host.CreateEmptyApplicationBuilder(new HostApplicationBuilderSettings());
        builder.Services.AddAwcBlazor(options => options.SubmitFlushCeiling = TimeSpan.Zero);
        using var host = builder.Build();

        var exception = await Assert.ThrowsAsync<ArgumentOutOfRangeException>(() => host.StartAsync(Xunit.TestContext.Current.CancellationToken));
        Assert.Contains(nameof(AwcBlazorOptions.SubmitFlushCeiling), exception.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void ItInjectsOnlyTheOptions()
    {
        var injected = typeof(MdHead).GetProperties(BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic)
            .Where(property => property.IsDefined(typeof(InjectAttribute), inherit: true))
            .Select(property => property.PropertyType)
            .ToArray();

        Assert.Equal([typeof(IOptions<AwcBlazorOptions>)], injected);
    }
}
