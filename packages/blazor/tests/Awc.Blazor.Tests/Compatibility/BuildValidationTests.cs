using System.Collections.Concurrent;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Xunit;

namespace Awc.Blazor.Tests.Compatibility;

// AD-10, FR-50: a build whose Compatibility set does not hold fails in MSBuild, before anything
// is written. Most cases run only the AwcValidateCompatibilitySet target, which writes nothing,
// in a child `dotnet msbuild` with failing properties; one runs the real Build target.
public sealed partial class BuildValidationTests
{
    [GeneratedRegex(@"AWC[0-9]{4}")]
    private static partial Regex DiagnosticId();

    private sealed record Run(int ExitCode, string Output);

    private static readonly string Version = CompatibilityPaths.BuildProperty("Version");
    private static readonly string Protocol = CompatibilityPaths.BuildProperty("AwcProtocolVersion");

    private static string Dotnet()
    {
        // An alternate runtime host can run the suite without containing the pinned SDK.
        foreach (var candidate in new[] { Environment.GetEnvironmentVariable("DOTNET_HOST_PATH"), Environment.GetEnvironmentVariable("AWC_DOTNET_BIN") })
        {
            if (!string.IsNullOrEmpty(candidate) && (File.Exists(candidate) || !Path.IsPathRooted(candidate))) return candidate;
        }

        var process = Environment.ProcessPath;
        return process is not null && Path.GetFileNameWithoutExtension(process) == "dotnet" ? process : "dotnet";
    }

    private static Run MsBuild(string target, params string[] properties)
    {
        var start = new ProcessStartInfo(Dotnet())
        {
            // packages/blazor, so its global.json selects the pinned SDK.
            WorkingDirectory = CompatibilityPaths.PackageRoot,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
        };
        foreach (var argument in new[] { "msbuild", CompatibilityPaths.LibraryProject, "-t:" + target, "-nologo", "-nodeReuse:false", "-tl:off", "-v:m" })
        {
            start.ArgumentList.Add(argument);
        }

        foreach (var property in properties) start.ArgumentList.Add("-p:" + property);

        // The test host may run under MSBuild; the child evaluates on its own.
        foreach (var name in start.Environment.Keys.Where(key => key.StartsWith("MSBuild", StringComparison.OrdinalIgnoreCase)).ToArray())
        {
            start.Environment.Remove(name);
        }

        using var process = Process.Start(start)!;
        var stdout = process.StandardOutput.ReadToEndAsync();
        var stderr = process.StandardError.ReadToEndAsync();
        if (!process.WaitForExit(TimeSpan.FromMinutes(3)))
        {
            process.Kill(entireProcessTree: true);
            throw new TimeoutException($"dotnet msbuild -t:{target} did not finish in 3 minutes");
        }

        return new Run(process.ExitCode, stdout.Result + stderr.Result);
    }

    private static Run Validate(params string[] properties) => MsBuild("AwcValidateCompatibilitySet", properties);

    private static string TempDirectory() => Directory.CreateTempSubdirectory("awc-1-10-").FullName + Path.DirectorySeparatorChar;

    private static (DateTime Time, byte[] Bytes) VersionFile() =>
        (File.GetLastWriteTimeUtc(CompatibilityPaths.VersionFile), File.ReadAllBytes(CompatibilityPaths.VersionFile));

    // "Nothing written": the version file keeps its bytes and its modification time.
    private static void AssertUnchanged((DateTime Time, byte[] Bytes) before)
    {
        var after = VersionFile();
        Assert.Equal(before.Time, after.Time);
        Assert.Equal(before.Bytes, after.Bytes);
    }

    private static void AssertFails(Run run, params string[] named)
    {
        Assert.True(run.ExitCode != 0, $"expected the build to fail:\n{run.Output}");
        Assert.Contains("error", run.Output, StringComparison.Ordinal);
        foreach (var text in named) Assert.Contains(text, run.Output, StringComparison.Ordinal);
        Assert.DoesNotMatch(DiagnosticId(), run.Output);
    }

    /// <summary>Runs a failing case against a temporary folder, then checks nothing was written and removes it.</summary>
    private static void FailsIn(Action<string> arrange, Func<string, string[]> properties, Func<string, string[]> named)
    {
        var before = VersionFile();
        var directory = TempDirectory();
        try
        {
            arrange(directory);
            AssertFails(Validate(properties(directory)), named(directory));
        }
        finally
        {
            Directory.Delete(directory, recursive: true);
        }

        AssertUnchanged(before);
    }

    private static string Sha256(byte[] bytes) => Convert.ToHexStringLower(SHA256.HashData(bytes));

    /// <summary>
    /// A script folder with a copy of the real build and a stamp in client/build.mjs's form. Story 1.11:
    /// it also holds the files MdHead links from the script build, except <paramref name="without"/>.
    /// </summary>
    private static void ScriptFolder(string directory, string? stamp, byte[]? script = null, string? without = null)
    {
        var bridge = script ?? File.ReadAllBytes(Path.Combine(CompatibilityPaths.LibraryScriptDir, "awc-bridge.js"));
        File.WriteAllBytes(Path.Combine(directory, "awc-bridge.js"), bridge);
        if (stamp is not null) File.WriteAllText(Path.Combine(directory, "awc-bridge.stamp.json"), stamp);
        foreach (var file in HeadScriptFiles.Where(file => file != without))
        {
            File.Copy(Path.Combine(CompatibilityPaths.LibraryScriptDir, file), Path.Combine(directory, file));
        }
    }

    private static readonly string[] HeadScriptFiles = ["awc-early.js", "awc-appearance-assets.js", "awc-fonts.css", "awc-blazor.css", "AWCUI.Blazor.lib.module.js"];

    private static string Stamp(string core, string protocol, string sha256) =>
        $"{{\"core\":\"{core}\",\"protocol\":{protocol},\"sha256\":\"{sha256}\"}}\n";

    private static string RealSha256 => Sha256(File.ReadAllBytes(Path.Combine(CompatibilityPaths.LibraryScriptDir, "awc-bridge.js")));

    [Fact]
    public void AMatchedSetPassesAndWritesNothing()
    {
        var before = VersionFile();
        var run = Validate();
        Assert.True(run.ExitCode == 0, run.Output);
        AssertUnchanged(before);
    }

    // B12: an IDE design-time build neither validates nor writes the version file.
    [Fact]
    public void ADesignTimeBuildSkipsValidationAndTheVersionFile()
    {
        var before = VersionFile();
        var run = MsBuild("AwcWriteVersionFile", "DesignTimeBuild=true", "Version=9.9.9");
        Assert.True(run.ExitCode == 0, run.Output);
        AssertUnchanged(before);
    }

    [Fact]
    public void ACoreVersionThatDiffersFails()
    {
        var before = VersionFile();
        AssertFails(Validate("Version=9.9.9"), "'9.9.9'", $"'{Version}'", Path.Combine("@awc-ui", "core", "package.json"), "Directory.Build.props", "pnpm --filter @awc-ui/core build");
        AssertUnchanged(before);
    }

    [Fact]
    public void ARealBuildThatFailsWritesNothingUnderObjOrBin()
    {
        var project = Path.GetDirectoryName(CompatibilityPaths.LibraryProject)!;
        string[] Snapshot() => new[] { "obj", "bin" }
            .Select(folder => Path.Combine(project, folder))
            .Where(Directory.Exists)
            .SelectMany(folder => Directory.EnumerateFiles(folder, "*", SearchOption.AllDirectories))
            .Select(file => $"{file}|{File.GetLastWriteTimeUtc(file).Ticks}|{new FileInfo(file).Length}")
            .Order(StringComparer.Ordinal)
            .ToArray();

        var before = Snapshot();
        // MSBuild, unlike `dotnet build`, does not restore unless asked, as with `dotnet build --no-restore`.
        AssertFails(MsBuild("Build", "Version=9.9.9", "Configuration=" + CompatibilityPaths.Configuration), "Compatibility-set mismatch", "'9.9.9'");
        Assert.Equal(before, Snapshot());
    }

    [Fact]
    public void WritingTheVersionFileTwiceLeavesItUnchanged()
    {
        var obj = TempDirectory();
        try
        {
            // The real project and a matched set; only the version file's folder moves.
            var file = Path.Combine(obj, "awc-version.json");
            var protocol = CompatibilityPaths.BuildProperty("AwcProtocolVersion");
            var expected = Encoding.UTF8.GetBytes($"{{\"library\":\"{Version}\",\"core\":\"{Version}\",\"protocol\":{protocol}}}\n");

            var first = MsBuild("AwcWriteVersionFile", "BaseIntermediateOutputPath=" + obj);
            Assert.True(first.ExitCode == 0, first.Output);
            Assert.Equal(expected, File.ReadAllBytes(file));
            Assert.DoesNotContain((byte)'\r', File.ReadAllBytes(file));
            var written = File.GetLastWriteTimeUtc(file);

            var second = MsBuild("AwcWriteVersionFile", "BaseIntermediateOutputPath=" + obj);
            Assert.True(second.ExitCode == 0, second.Output);
            Assert.Equal(expected, File.ReadAllBytes(file));
            Assert.Equal(written, File.GetLastWriteTimeUtc(file));

            // Different bytes (here CRLF) are rewritten.
            File.WriteAllBytes(file, [.. expected[..^1], (byte)'\r', (byte)'\n']);
            var third = MsBuild("AwcWriteVersionFile", "BaseIntermediateOutputPath=" + obj);
            Assert.True(third.ExitCode == 0, third.Output);
            Assert.Equal(expected, File.ReadAllBytes(file));
        }
        finally
        {
            Directory.Delete(obj, recursive: true);
        }
    }

    [Theory]
    [InlineData("Version", "1.1")]
    [InlineData("Version", "1.1.0+sha")]
    [InlineData("AwcProtocolVersion", "0")]
    [InlineData("AwcProtocolVersion", "x")]
    public void AnInvalidNumberFails(string property, string value)
    {
        var before = VersionFile();
        AssertFails(Validate($"{property}={value}"), $"property {property} is '{value}'", "Directory.Build.props", "pnpm --filter @awc-ui/blazor build:dotnet");
        AssertUnchanged(before);
    }

    // The same samples as VersionFileTests runs through the startup parser.
    [Fact]
    public void TheBuildAcceptsExactlyTheSharedSamples()
    {
        var cases = VersionSamples.ValidVersions.Select(value => ("Version", value, true))
            .Concat(VersionSamples.InvalidVersions.Select(value => ("Version", value, false)))
            .Concat(VersionSamples.ValidProtocols.Select(value => ("AwcProtocolVersion", value, true)))
            .Concat(VersionSamples.InvalidProtocols.Select(value => ("AwcProtocolVersion", value, false)))
            .ToArray();
        var runs = new ConcurrentDictionary<(string, string, bool), Run>();
        Parallel.ForEach(cases, new ParallelOptions { MaxDegreeOfParallelism = 4 }, sample => runs[sample] = Validate($"{sample.Item1}={sample.Item2}"));

        foreach (var (property, value, valid) in cases)
        {
            var run = runs[(property, value, valid)];
            var syntaxError = $"property {property} is '{value}', which is not";
            if (valid)
            {
                // A valid value may still fail a later check (another Core version, the stamp's protocol).
                Assert.False(run.Output.Contains(syntaxError, StringComparison.Ordinal), $"{property}={value} was rejected:\n{run.Output}");
            }
            else
            {
                AssertFails(run, syntaxError);
            }
        }
    }

    [Fact]
    public void AMissingScriptBuildFails() => FailsIn(
        _ => { },
        directory => [$"AwcLibraryScriptDir={directory}"],
        directory => [Path.Combine(directory, "awc-bridge.js"), "pnpm --filter @awc-ui/blazor build"]);

    [Fact]
    public void AMissingCorePackageFolderFails() => FailsIn(
        _ => { },
        directory => [$"AwcCorePackageDir={directory}missing/"],
        directory => [directory + "missing/", "node_modules/@awc-ui/core", "pnpm install"]);

    [Fact]
    public void AMissingCorePackageJsonFails() => FailsIn(
        directory =>
        {
            Directory.CreateDirectory(Path.Combine(directory, "dist", "components"));
            File.WriteAllText(Path.Combine(directory, "dist", "components", "awc-text-field.js"), "export {};\n");
        },
        directory => [$"AwcCorePackageDir={directory}"],
        directory => [Path.Combine(directory, "package.json"), "pnpm install"]);

    [Fact]
    public void AMissingCoreBuildFails() => FailsIn(
        directory =>
        {
            File.WriteAllText(Path.Combine(directory, "package.json"), $"{{\"name\":\"@awc-ui/core\",\"version\":\"{Version}\"}}");
            Directory.CreateDirectory(Path.Combine(directory, "dist", "components"));
            File.WriteAllText(Path.Combine(directory, "dist", "components", "index.js"), "export {};\n");
        },
        directory => [$"AwcCorePackageDir={directory}"],
        directory => [directory + "dist/components/", "pnpm --filter @awc-ui/core build"]);

    [Fact]
    public void AnUnreadableCoreVersionFails() => FailsIn(
        directory =>
        {
            File.WriteAllText(Path.Combine(directory, "package.json"), "{\"name\":\"@awc-ui/core\",\"exports\":{\"version\":\"1.1.0\"}}");
            Directory.CreateDirectory(Path.Combine(directory, "dist", "components"));
            File.WriteAllText(Path.Combine(directory, "dist", "components", "awc-text-field.js"), "export {};\n");
        },
        directory => [$"AwcCorePackageDir={directory}"],
        directory => [Path.Combine(directory, "package.json"), "\"version\"", "pnpm install"]);

    [Fact]
    public void AVersionThatDiffersOnlyInCaseFails() => FailsIn(
        directory =>
        {
            File.WriteAllText(Path.Combine(directory, "package.json"), "{\"name\":\"@awc-ui/core\",\"version\":\"1.2.0-RC.1\"}");
            Directory.CreateDirectory(Path.Combine(directory, "dist", "components"));
            File.WriteAllText(Path.Combine(directory, "dist", "components", "awc-text-field.js"), "export {};\n");
        },
        directory => [$"AwcCorePackageDir={directory}", "Version=1.2.0-rc.1"],
        _ => ["'1.2.0-rc.1'", "'1.2.0-RC.1'"]);

    [Fact]
    public void AnUnstampedScriptFails() => FailsIn(
        directory => ScriptFolder(directory, stamp: null),
        directory => [$"AwcLibraryScriptDir={directory}"],
        directory => ["not stamped", Path.Combine(directory, "awc-bridge.stamp.json"), "pnpm --filter @awc-ui/blazor build"]);

    [Fact]
    public void AMalformedStampFails() => FailsIn(
        directory => ScriptFolder(directory, "{\"core\":\"1.1.0\"}\n"),
        directory => [$"AwcLibraryScriptDir={directory}"],
        directory => ["not in the form", Path.Combine(directory, "awc-bridge.stamp.json"), "pnpm --filter @awc-ui/blazor build"]);

    [Fact]
    public void AScriptBuiltAgainstAnotherCoreFails() => FailsIn(
        directory => ScriptFolder(directory, Stamp("9.9.9", Protocol, RealSha256)),
        directory => [$"AwcLibraryScriptDir={directory}"],
        _ => ["built against Core '9.9.9'", $"Version is '{Version}'", "pnpm --filter @awc-ui/blazor build"]);

    [Fact]
    public void AScriptBuiltForAnotherProtocolFails() => FailsIn(
        directory => ScriptFolder(directory, Stamp(Version, "7", RealSha256)),
        directory => [$"AwcLibraryScriptDir={directory}"],
        _ => ["built for protocol 7", $"AwcProtocolVersion is '{Protocol}'", "pnpm --filter @awc-ui/blazor build"]);

    [Fact]
    public void AScriptChangedAfterItsStampFails() => FailsIn(
        directory => ScriptFolder(directory, Stamp(Version, Protocol, RealSha256), [.. File.ReadAllBytes(Path.Combine(CompatibilityPaths.LibraryScriptDir, "awc-bridge.js")), (byte)'\n']),
        directory => [$"AwcLibraryScriptDir={directory}"],
        directory => ["does not match its stamp", Path.Combine(directory, "awc-bridge.js"), "pnpm --filter @awc-ui/blazor build"]);

    [Fact]
    public void AStampWithoutAProtocolPasses()
    {
        var directory = TempDirectory();
        try
        {
            ScriptFolder(directory, Stamp(Version, "null", RealSha256));
            var run = Validate($"AwcLibraryScriptDir={directory}");
            Assert.True(run.ExitCode == 0, run.Output);
        }
        finally
        {
            Directory.Delete(directory, recursive: true);
        }
    }

    // Story 1.11: every file MdHead links, and the icon font its font sheet loads, must exist.

    /// <summary>A Core package folder that passes every earlier check, with only the given dist/md3 files.</summary>
    private static void CoreFolder(string directory, params string[] md3)
    {
        File.WriteAllText(Path.Combine(directory, "package.json"), $"{{\"name\":\"@awc-ui/core\",\"version\":\"{Version}\"}}");
        Directory.CreateDirectory(Path.Combine(directory, "dist", "components"));
        File.WriteAllText(Path.Combine(directory, "dist", "components", "awc-text-field.js"), "export {};\n");
        Directory.CreateDirectory(Path.Combine(directory, "dist", "md3"));
        foreach (var file in md3) File.WriteAllText(Path.Combine(directory, "dist", "md3", file), ":root{}\n");
    }

    [Fact]
    public void AMissingCoreTokenStylesheetFails() => FailsIn(
        directory => CoreFolder(directory, "pre-upgrade.css"),
        directory => [$"AwcCorePackageDir={directory}"],
        directory => [directory + "dist/md3/md3.css", "pnpm --filter @awc-ui/core build"]);

    [Fact]
    public void AMissingCorePreUpgradeStylesheetFails() => FailsIn(
        directory => CoreFolder(directory, "md3.css"),
        directory => [$"AwcCorePackageDir={directory}"],
        directory => [directory + "dist/md3/pre-upgrade.css", "pnpm --filter @awc-ui/core build"]);

    [Fact]
    public void AMissingIconFontFails() => FailsIn(
        directory => File.WriteAllText(Path.Combine(directory, "LICENSE"), "Apache License\n"),
        directory => [$"AwcMaterialSymbolsDir={directory}"],
        directory => [directory + "material-symbols-outlined.woff2", "pnpm install"]);

    [Fact]
    public void AMissingIconFontLicenseFails() => FailsIn(
        directory => File.WriteAllBytes(Path.Combine(directory, "material-symbols-outlined.woff2"), [0x77, 0x4F, 0x46, 0x32]),
        directory => [$"AwcMaterialSymbolsDir={directory}"],
        directory => [directory + "LICENSE", "pnpm install"]);

    private static void AMissingScriptBuildFileFails(string file) => FailsIn(
        directory => ScriptFolder(directory, Stamp(Version, Protocol, RealSha256), without: file),
        directory => [$"AwcLibraryScriptDir={directory}"],
        directory => [Path.Combine(directory, file), "pnpm --filter @awc-ui/blazor build"]);

    [Fact]
    public void AMissingInitializerFails() => AMissingScriptBuildFileFails("AWCUI.Blazor.lib.module.js");

    [Fact]
    public void AMissingEarlyModuleFails() => AMissingScriptBuildFileFails("awc-early.js");

    [Fact]
    public void AMissingAppearanceModuleFails() => AMissingScriptBuildFileFails("awc-appearance-assets.js");

    [Fact]
    public void AMissingFontSheetFails() => AMissingScriptBuildFileFails("awc-fonts.css");

    // Story 1.16 checks the stylesheet only when the stamp records it; this stamp does not.
    [Fact]
    public void AMissingLibraryStylesheetFails() => AMissingScriptBuildFileFails("awc-blazor.css");

    // Review B4: the real stamp records the early module's and the font sheet's SHA-256, so a copy
    // changed after the build fails; the stamps above, without those members, still pass.
    private static void AScriptBuildFileChangedAfterItsStampFails(string file) => FailsIn(
        directory =>
        {
            ScriptFolder(directory, File.ReadAllText(Path.Combine(CompatibilityPaths.LibraryScriptDir, "awc-bridge.stamp.json")));
            File.AppendAllText(Path.Combine(directory, file), "\n");
        },
        directory => [$"AwcLibraryScriptDir={directory}"],
        directory => ["does not match its stamp", Path.Combine(directory, file), "pnpm --filter @awc-ui/blazor build"]);

    [Fact]
    public void AnEarlyModuleChangedAfterItsStampFails() => AScriptBuildFileChangedAfterItsStampFails("awc-early.js");

    [Fact]
    public void AnAppearanceModuleChangedAfterItsStampFails() => AScriptBuildFileChangedAfterItsStampFails("awc-appearance-assets.js");

    [Fact]
    public void AFontSheetChangedAfterItsStampFails() => AScriptBuildFileChangedAfterItsStampFails("awc-fonts.css");
}
