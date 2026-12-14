using System.Text.Json;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Protocol;
using Xunit;

namespace Awc.Blazor.Tests.Interop;

// Story 1.15 (AD-17, FR-64): replaying untrusted script diagnostics. Closes the deferred
// argument-shape check (Story 1.5) and the replay bounds (Story 1.14).
public sealed class ScriptDiagnosticReplayTests
{
    private static readonly AwcDiagnosticDescriptor TooLarge = AwcDiagnosticDescriptors.Find("AWC2002")!;
    private static readonly AwcDiagnosticDescriptor VersionMismatch = AwcDiagnosticDescriptors.Find("AWC2001")!;

    [Fact]
    public void AValidMessageIsReportedThroughItsDescriptorWithCountsAsInt()
    {
        var diagnostics = new RecordingDiagnostics();
        var replay = new ScriptDiagnosticReplay(diagnostics);

        Assert.True(replay.TryReplay(new DiagnosticMessage("AWC2002", ["edit", "awc-text-field", "40000", "31744"]), out var member));
        Assert.Null(member);
        Assert.True(replay.TryReplay(new DiagnosticMessage("AWC2001", ["1.0.0", "1.1.0-rc.1+build.5"]), out _));

        Assert.Equal(2, diagnostics.Reports.Count);
        Assert.Same(TooLarge, diagnostics.Reports[0].Descriptor);
        Assert.Equal(["edit", "awc-text-field", 40000, 31744], diagnostics.Reports[0].Args);
        Assert.IsType<int>(diagnostics.Reports[0].Args[2]);
        Assert.Same(VersionMismatch, diagnostics.Reports[1].Descriptor);
        Assert.Equal(["1.0.0", "1.1.0-rc.1+build.5"], diagnostics.Reports[1].Args);
        Assert.Equal(("Awc.Blazor.Interop", Microsoft.Extensions.Logging.LogLevel.Error), (TooLarge.Category, TooLarge.Level));
    }

    [Theory]
    [InlineData("AWC2999", new[] { "x" }, "diagnostic.id")]
    [InlineData("AWC2000", new string[0], "diagnostic.id")]
    [InlineData("AWC2002", new[] { "edit", "md-x", "1" }, "diagnostic.args")]
    [InlineData("AWC2002", new[] { "edit", "md-x", "1", "2", "3" }, "diagnostic.args")]
    [InlineData("AWC2002", new[] { "edit value", "md-x", "1", "2" }, "diagnostic.args.messageType")]
    [InlineData("AWC2002", new[] { "edit", "MdX", "1", "2" }, "diagnostic.args.tag")]
    [InlineData("AWC2002", new[] { "edit", "md-x", "01", "2" }, "diagnostic.args.size")]
    [InlineData("AWC2002", new[] { "edit", "md-x", "1", "2147483648" }, "diagnostic.args.limit")]
    [InlineData("AWC2001", new[] { "-1.0", "1.0.0" }, "diagnostic.args.registeredVersion")]
    [InlineData("AWC2001", new[] { "1.0.0", "1.0.0\n" }, "diagnostic.args.expectedVersion")]
    public void AMessageOutsideTheRegistryOrItsKindRulesIsDroppedAndNamesTheMember(string id, string[] args, string expected)
    {
        var diagnostics = new RecordingDiagnostics();
        Assert.False(new ScriptDiagnosticReplay(diagnostics).TryReplay(new DiagnosticMessage(id, args), out var member));
        Assert.Equal(expected, member);
        Assert.Empty(diagnostics.Reports);
    }

    [Fact]
    public void TheArgumentRulesEqualTheSharedFixtureAndEachSampleReplaysAsRecorded()
    {
        var rules = ProtocolFixtures.Read("diagnostic-args.json");
        Assert.Equal(ScriptDiagnosticReplay.MaxArgLength, rules.GetProperty("maxLength").GetInt32());
        Assert.Equal((long)int.MaxValue, rules.GetProperty("countMax").GetInt64());
        foreach (var pattern in rules.GetProperty("patterns").EnumerateObject())
        {
            Assert.Equal("^" + pattern.Value.GetString() + "\\z", ScriptDiagnosticReplay.PatternFor(pattern.Name)?.ToString());
        }

        Assert.Null(ScriptDiagnosticReplay.PatternFor("secret"));
        var samples = rules.GetProperty("samples").EnumerateArray().ToArray();
        Assert.True(samples.Length > 30);
        foreach (var sample in samples)
        {
            var (kind, text, valid) = (sample.GetProperty("kind").GetString()!, sample.GetProperty("text").GetString(), sample.GetProperty("valid").GetBoolean());
            Assert.True(valid == ScriptDiagnosticReplay.TryReadArg(kind, text, out var arg), $"{kind} {JsonSerializer.Serialize(text)}");
            if (valid)
            {
                Assert.Equal(kind == "count" ? int.Parse(text!, System.Globalization.CultureInfo.InvariantCulture) : text, arg);
            }
        }

        Assert.False(ScriptDiagnosticReplay.TryReadArg("member", null, out _));
    }

    [Fact]
    public void PageLevelDiagnosticsHaveTheirOwnBudgetOf32()
    {
        var diagnostics = new RecordingDiagnostics();
        var replay = new ScriptDiagnosticReplay(diagnostics);
        for (var index = 0; index < 32; index++)
        {
            Assert.True(replay.TryReplay(new DiagnosticMessage("AWC2002", ["edit", "awc-text-field", "1", "2"], DiagnosticScope.Page), out _));
        }

        Assert.False(replay.TryReplay(new DiagnosticMessage("AWC2002", ["edit", "awc-text-field", "1", "2"], DiagnosticScope.Page), out var member));
        Assert.Equal("diagnostic", member);
        Assert.True(replay.TryReplay(new DiagnosticMessage("AWC2002", ["edit", "awc-text-field", "1", "2"]), out _), "the page did not use up the control's budget");
        Assert.Equal(33, diagnostics.Reports.Count);
    }

    [Fact]
    public void AtMost32DiagnosticsAreReplayedPerInstanceAndDropsDoNotCount()
    {
        var diagnostics = new RecordingDiagnostics();
        var replay = new ScriptDiagnosticReplay(diagnostics);
        for (var index = 0; index < 32; index++)
        {
            Assert.False(replay.TryReplay(new DiagnosticMessage("AWC2999", []), out _));
            Assert.True(replay.TryReplay(new DiagnosticMessage("AWC2002", ["edit", "awc-text-field", "1", "2"]), out _), $"replay {index + 1}");
        }

        Assert.False(replay.TryReplay(new DiagnosticMessage("AWC2002", ["edit", "awc-text-field", "1", "2"]), out var member));
        Assert.Equal("diagnostic", member);
        Assert.Equal(32, diagnostics.Reports.Count);
        Assert.True(new ScriptDiagnosticReplay(diagnostics).TryReplay(new DiagnosticMessage("AWC2002", ["edit", "awc-text-field", "1", "2"]), out _), "a new handler has its own count");
    }

    [Fact]
    public void TheReplayRequiresItsPort()
    {
        Assert.Throws<ArgumentNullException>(() => new ScriptDiagnosticReplay(null!));
        Assert.Throws<ArgumentNullException>(() => new ScriptDiagnosticReplay(new RecordingDiagnostics()).TryReplay(null!, out _));
    }
}
