namespace Awc.Blazor.Tests.Compatibility;

/// <summary>
/// One list of version and protocol samples, run against both the startup parser
/// (VersionFileTests) and Awc.Blazor.Assets.targets (BuildValidationTests), so their rules
/// cannot drift apart. No sample holds a comma or semicolon, which `-p:` would split.
/// </summary>
internal static class VersionSamples
{
    internal static readonly string[] ValidVersions =
    [
        "0.0.0",
        "1.1.0",
        "10.20.30",
        "1.2.0-rc.1",
        "1.0.0-0",
        "1.0.0-0A",
        "1.0.0-alpha-1.0.x",
        "1.0.0-x.7.z.92",
        "1.0.0-" + new string('a', 122), // 128 characters
    ];

    internal static readonly string[] InvalidVersions =
    [
        "",
        "1",
        "1.1",
        "1.1.0.0",
        "1.1.0+sha",
        "1.2.0-rc.1+sha",
        "v1.1.0",
        "-1.1.0",
        "01.1.0",
        "1.01.0",
        "1.1.00",
        "1.1.0-",
        "1.1.0-rc..1",
        "1.1.0-rc.01",
        "1.1.0-rc_1",
        "1.0.0-" + new string('a', 123), // 129 characters
    ];

    internal static readonly string[] ValidProtocols = ["1", "2", "2147483647"];

    internal static readonly string[] InvalidProtocols = ["", "0", "-1", "01", "1.0", "1e0", "x", "2147483648", "99999999999"];
}
