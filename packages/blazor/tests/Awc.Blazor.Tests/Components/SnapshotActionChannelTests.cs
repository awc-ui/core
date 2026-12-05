using Awc.Blazor.Internal.Components;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class SnapshotActionChannelTests
{
    [Theory]
    [InlineData("hidden", "until-found")]
    [InlineData("inert", "false")]
    [InlineData("itemScope", "false")]
    public void SerializesPresenceAttributesOnlyForBooleanValues(string name, string literal)
    {
        foreach (var flag in new[] { true, false })
        {
            var attributes = SnapshotActionChannel.CreatePresentation(
                new Dictionary<string, object> { [name] = flag, ["aria-hidden"] = flag },
                false, null, static _ => { }, static _ => { }).GetProperty("attributes");

            Assert.Equal(flag, attributes.TryGetProperty(name, out var presence));
            if (flag) Assert.Equal("", presence.GetString());
            Assert.Equal(flag ? "true" : "false", attributes.GetProperty("aria-hidden").GetString());
        }

        var strings = SnapshotActionChannel.CreatePresentation(
            new Dictionary<string, object> { [name] = literal },
            false, null, static _ => { }, static _ => { }).GetProperty("attributes");

        Assert.Equal(literal, strings.GetProperty(name).GetString());
    }
}
