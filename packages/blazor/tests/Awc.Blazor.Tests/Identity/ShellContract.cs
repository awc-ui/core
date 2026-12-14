using System.Text.RegularExpressions;
using Xunit;

namespace Awc.Blazor.Tests.Identity;

internal static partial class ShellContract
{
    // Validate only the new opening-tag contract, then preserve every provider HTML byte.
    // In particular, do not parse/reserialize inner HTML: quote style, encoding and comments matter.
    internal static string WithoutIdentity(string markup, string? kind = "awc-text-field")
    {
        var end = markup.IndexOf('>');
        Assert.True(end >= 0);
        var match = Opening().Match(markup[..(end + 1)]);
        Assert.True(match.Success, "Expected exactly the identity Shell attributes: " + markup[..(end + 1)]);
        Assert.True(Guid.TryParseExact(match.Groups[1].Value, "N", out _));
        Assert.Equal(kind, match.Groups[2].Success ? match.Groups[2].Value : null);
        return "<awc-shell>" + markup[(end + 1)..];
    }

    [GeneratedRegex("^<awc-shell data-awc-id=\"([0-9a-f]{32})\"(?: data-awc-kind=\"([^\"]*)\")? data-awc-mode=\"shell\">$")]
    private static partial Regex Opening();
}
