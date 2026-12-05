using System.Text;
using Awc.Blazor.Internal.Compatibility;
using Xunit;

namespace Awc.Blazor.Tests.Compatibility;

// AD-10, FR-50: obj/awc-version.json is generated from the MSBuild Version and AwcProtocolVersion,
// embedded in Awc.Blazor.dll, and parsed strictly by the startup check.
public sealed class VersionFileTests
{
    private static readonly System.Reflection.Assembly Library = typeof(AwcCompatibilitySet).Assembly;

    [Fact]
    public void EmbeddedBytesEqualTheGeneratedFile()
    {
        Assert.Contains(AwcCompatibilitySet.ResourceName, Library.GetManifestResourceNames());
        var embedded = new EmbeddedAwcVersionFileSource().Read();
        Assert.NotNull(embedded);
        Assert.Equal(File.ReadAllBytes(CompatibilityPaths.VersionFile), embedded);
    }

    [Fact]
    public void TheFileIsOneLfTerminatedLineWithTheBuildVersions()
    {
        var version = CompatibilityPaths.BuildProperty("Version");
        var protocol = CompatibilityPaths.BuildProperty("AwcProtocolVersion");
        var expected = $"{{\"library\":\"{version}\",\"core\":\"{version}\",\"protocol\":{protocol}}}\n";

        Assert.Equal(expected, Encoding.UTF8.GetString(new EmbeddedAwcVersionFileSource().Read()!));
    }

    [Fact]
    public void TheVersionsAreEmbeddedFromTheBuildProperties()
    {
        var metadata = Library.GetCustomAttributes(typeof(System.Reflection.AssemblyMetadataAttribute), false)
            .Cast<System.Reflection.AssemblyMetadataAttribute>()
            .ToDictionary(attribute => attribute.Key, attribute => attribute.Value);
        Assert.Equal(CompatibilityPaths.BuildProperty("Version"), metadata["AwcVersion"]);
        Assert.Equal(CompatibilityPaths.BuildProperty("AwcProtocolVersion"), metadata["AwcProtocol"]);
    }

    [Fact]
    public void TheParserAcceptsExactlyTheSharedVersionSamples()
    {
        Assert.All(VersionSamples.ValidVersions, version => Assert.True(AwcCompatibilitySet.IsVersion(version), version));
        Assert.All(VersionSamples.InvalidVersions, version => Assert.False(AwcCompatibilitySet.IsVersion(version), version));
        Assert.All(VersionSamples.ValidVersions, version => Assert.True(AwcCompatibilitySet.TryParse(Encoding.UTF8.GetBytes(
            $"{{\"library\":\"{version}\",\"core\":\"{version}\",\"protocol\":1}}"), out _), version));
    }

    [Fact]
    public void TheParserAcceptsExactlyTheSharedProtocolSamples()
    {
        static bool Parses(string protocol) =>
            AwcCompatibilitySet.TryParse(Encoding.UTF8.GetBytes($"{{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":{protocol}}}"), out _);
        Assert.All(VersionSamples.ValidProtocols, protocol => Assert.True(Parses(protocol), protocol));
        Assert.All(VersionSamples.InvalidProtocols, protocol => Assert.False(Parses(protocol), protocol));
    }

    [Fact]
    public void TheValuesMatchTheAssembly()
    {
        var (library, protocol) = AwcCompatibilitySet.Expected(Library);
        Assert.Equal(CompatibilityPaths.BuildProperty("Version"), library);
        Assert.Equal(int.Parse(CompatibilityPaths.BuildProperty("AwcProtocolVersion"), System.Globalization.CultureInfo.InvariantCulture), protocol);

        Assert.True(AwcCompatibilitySet.TryParse(new EmbeddedAwcVersionFileSource().Read(), out var set));
        Assert.Equal(library, set.Library);
        Assert.Equal(library, set.Core);
        Assert.Equal(protocol, set.Protocol);
    }

    [Fact]
    public void AssetBasePathIsRelativeAndVersioned()
    {
        Assert.True(AwcCompatibilitySet.TryParse(new EmbeddedAwcVersionFileSource().Read(), out var set));
        Assert.Equal($"_content/Awc.Blazor/v/{set.Library}/", set.AssetBasePath);
        Assert.False(set.AssetBasePath.StartsWith('/'));
        Assert.DoesNotContain("//", set.AssetBasePath, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":1}")]
    [InlineData(" {\"protocol\":7, \"core\":\"2.0.0-rc.1\", \"library\":\"2.0.0-rc.1\"}\r\n")]
    [InlineData("{\"library\":\"0.0.0-alpha-1.0.x\",\"core\":\"10.20.30\",\"protocol\":2147483647}")]
    public void AcceptsAStrictVersionFile(string json)
    {
        Assert.True(AwcCompatibilitySet.TryParse(Encoding.UTF8.GetBytes(json), out var set));
        Assert.NotNull(set);
    }

    [Theory]
    [InlineData("")]
    [InlineData(" ")]
    [InlineData("not json")]
    [InlineData("[]")]
    [InlineData("null")]
    [InlineData("{}")]
    [InlineData("{\"library\":\"1.1.0\",\"core\":\"1.1.0\"}")]
    [InlineData("{\"library\":\"1.1.0\",\"protocol\":1}")]
    [InlineData("{\"core\":\"1.1.0\",\"protocol\":1}")]
    [InlineData("{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":1,\"extra\":1}")]
    [InlineData("{\"library\":\"1.1.0\",\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":1}")]
    [InlineData("{\"Library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":1}")]
    [InlineData("{\"library\":1,\"core\":\"1.1.0\",\"protocol\":1}")]
    [InlineData("{\"library\":\"1.1.0\",\"core\":null,\"protocol\":1}")]
    [InlineData("{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":\"1\"}")]
    [InlineData("{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":1.0}")]
    [InlineData("{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":0}")]
    [InlineData("{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":-1}")]
    [InlineData("{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":2147483648}")]
    [InlineData("{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":{}}")]
    [InlineData("{\"library\":\"1.1.0\",\"core\":[\"1.1.0\"],\"protocol\":1}")]
    [InlineData("{\"library\":\"1.1.0+sha\",\"core\":\"1.1.0\",\"protocol\":1}")]
    [InlineData("{\"library\":\"1.1\",\"core\":\"1.1.0\",\"protocol\":1}")]
    [InlineData("{\"library\":\"01.1.0\",\"core\":\"1.1.0\",\"protocol\":1}")]
    [InlineData("{\"library\":\"1.1.0-\",\"core\":\"1.1.0\",\"protocol\":1}")]
    [InlineData("{\"library\":\"1.1.0-rc.01\",\"core\":\"1.1.0\",\"protocol\":1}")]
    [InlineData("{\"library\":\"1.1.0-rc..1\",\"core\":\"1.1.0\",\"protocol\":1}")]
    [InlineData("{\"library\":\"v1.1.0\",\"core\":\"1.1.0\",\"protocol\":1}")]
    [InlineData("{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":1}{}")]
    [InlineData("{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":1} x")]
    [InlineData("{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":1,}")]
    [InlineData("{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":1 /* c */}")]
    [InlineData("{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":1")]
    public void RejectsAnythingElse(string json)
    {
        Assert.False(AwcCompatibilitySet.TryParse(Encoding.UTF8.GetBytes(json), out var set));
        Assert.Null(set);
    }

    [Fact]
    public void RejectsInvalidUtf8AByteOrderMarkAndOversizedInput()
    {
        var invalid = Encoding.UTF8.GetBytes("{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":1}");
        invalid[13] = 0xFF;
        Assert.False(AwcCompatibilitySet.TryParse(invalid, out _));

        var bom = Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes("{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":1}")).ToArray();
        Assert.False(AwcCompatibilitySet.TryParse(bom, out _));

        var padded = Encoding.UTF8.GetBytes("{\"library\":\"1.1.0\",\"core\":\"1.1.0\",\"protocol\":1}" + new string(' ', 2048));
        Assert.False(AwcCompatibilitySet.TryParse(padded, out _));
    }
}
