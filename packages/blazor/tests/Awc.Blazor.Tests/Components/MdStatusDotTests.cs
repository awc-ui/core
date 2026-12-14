using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;


namespace Awc.Blazor.Tests.Components;

public sealed class MdStatusDotTests : BunitContext
{
    private readonly RecordingModule _peer = new();

    public MdStatusDotTests()
    {
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(_peer));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
    }

    [Fact]
    public async Task PublishesDefaultsAndUpdatesAllPropertiesOnTheSameShell()
    {
        var dot = Render<MdStatusDot>();
        var shell = dot.Find("awc-shell");
        Assert.Equal("awc-status-dot", shell.GetAttribute("data-awc-kind"));
        Assert.Equal("shell", shell.GetAttribute("data-awc-mode"));
        var attachId = shell.GetAttribute("data-awc-attach");
        Assert.NotEmpty(attachId!);
        dot.WaitForAssertion(() => Assert.True(JsonElement.DeepEquals(LatestProperties(),
            JsonSerializer.SerializeToElement(new
            {
                density = 0, inline = false, label = "", live = false, shape = "rect", size = "medium", state = "neutral",
            }))));

        dot.Render(p => p.Add(x => x.Density, -4).Add(x => x.Inline, true).Add(x => x.Label, " In a call ")
            .Add(x => x.Live, true).Add(x => x.Shape, MdStatusDotShape.Circle)
            .Add(x => x.Size, MdStatusDotSize.Large).Add(x => x.State, MdStatusDotState.Busy));
        dot.WaitForAssertion(() => Assert.True(JsonElement.DeepEquals(LatestProperties(),
            JsonSerializer.SerializeToElement(new
            {
                density = -4, inline = true, label = " In a call ", live = true, shape = "circle", size = "large", state = "busy",
            }))));
        Assert.Equal(attachId, dot.Find("awc-shell").GetAttribute("data-awc-attach"));
        Assert.Single(_peer.Calls, call => call.Identifier == "connect");

        await DisposeComponentsAsync();
        Assert.Single(_peer.Calls, call => call.Identifier == "disconnect");
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" \t")]
    public void ClearingTheLabelPublishesAnEmptyString(string? label)
    {
        var dot = Render<MdStatusDot>(p => p.Add(x => x.Label, "Available"));
        dot.WaitForAssertion(() => Assert.Equal("Available", LatestProperties().GetProperty("label").GetString()));
        dot.Render(p => p.Add(x => x.Label, label!));
        dot.WaitForAssertion(() => Assert.Equal("", LatestProperties().GetProperty("label").GetString()));
    }

    [Theory]
    [InlineData(-5)]
    [InlineData(1)]
    public void RejectsOutOfRangeDensityBeforeConnecting(int density)
    {
        var error = Assert.Throws<ArgumentOutOfRangeException>(() => Render<MdStatusDot>(p => p.Add(x => x.Density, density)));
        Assert.Equal(nameof(MdStatusDot.Density), error.ParamName);
        Assert.Equal(density, error.ActualValue);
        Assert.DoesNotContain(_peer.Calls, call => call.Identifier == "connect");
    }

    private JsonElement LatestProperties()
    {
        var receives = _peer.Calls.Where(call => call.Identifier == "receive").ToArray();
        Assert.NotEmpty(receives);
        return Assert.IsType<JsonElement>(receives[^1].Args[2]).GetProperty("presentation").GetProperty("properties");
    }
}
