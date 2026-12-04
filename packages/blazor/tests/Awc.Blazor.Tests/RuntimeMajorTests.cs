using Xunit;

namespace Awc.Blazor.Tests;

// scripts/test-on-runtime.mjs sets AWC_EXPECTED_RUNTIME_MAJOR so a run on a
// newer runtime proves it ran there; without it the test passes trivially.
public sealed class RuntimeMajorTests
{
    [Fact]
    public void RunsOnTheRequestedRuntimeMajorWhenOneIsRequested()
    {
        var expected = Environment.GetEnvironmentVariable("AWC_EXPECTED_RUNTIME_MAJOR");
        if (string.IsNullOrEmpty(expected)) return;
        Assert.Equal(int.Parse(expected), Environment.Version.Major);
    }
}
