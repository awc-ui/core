using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;


namespace Awc.Blazor.Tests.Components;

public sealed class MdSkeletonTests : BunitContext
{
    private readonly RecordingModule _peer = new();

    public MdSkeletonTests()
    {
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(_peer));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
    }

    [Fact]
    public async Task PublishesDefaultsAndUpdatesAllPropertiesOnTheSameShell()
    {
        var skeleton = Render<MdSkeleton>();
        var shell = skeleton.Find("awc-shell");
        Assert.Equal("awc-skeleton", shell.GetAttribute("data-awc-kind"));
        Assert.Equal("shell", shell.GetAttribute("data-awc-mode"));
        var attachId = shell.GetAttribute("data-awc-attach");
        Assert.NotEmpty(attachId!);
        skeleton.WaitForAssertion(() => Assert.True(JsonElement.DeepEquals(LatestProperties(),
            JsonSerializer.SerializeToElement(new
            {
                animation = "pulse", announce = true, ariaLabelProp = "Loading", density = 0,
                fullHeight = false, fullWidth = false, height = "", lines = 1, variant = "text", width = "",
            }))));

        skeleton.Render(p => p.Add(x => x.Animation, MdSkeletonAnimation.Wave).Add(x => x.Announce, false)
            .Add(x => x.Label, "Loading invoices").Add(x => x.Density, -4).Add(x => x.FullHeight, true)
            .Add(x => x.FullWidth, true).Add(x => x.Height, "4rem").Add(x => x.Lines, 100)
            .Add(x => x.Variant, MdSkeletonVariant.Rounded).Add(x => x.Width, "calc(100% - 1rem)"));
        skeleton.WaitForAssertion(() => Assert.True(JsonElement.DeepEquals(LatestProperties(),
            JsonSerializer.SerializeToElement(new
            {
                animation = "wave", announce = false, ariaLabelProp = "Loading invoices", density = -4,
                fullHeight = true, fullWidth = true, height = "4rem", lines = 100, variant = "rounded",
                width = "calc(100% - 1rem)",
            }))));
        Assert.Equal(attachId, skeleton.Find("awc-shell").GetAttribute("data-awc-attach"));
        Assert.Single(_peer.Calls, call => call.Identifier == "connect");

        await DisposeComponentsAsync();
        Assert.Single(_peer.Calls, call => call.Identifier == "disconnect");
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" \t")]
    public void BlankLabelUsesLoading(string? label)
    {
        var skeleton = Render<MdSkeleton>(p => p.Add(x => x.Label, label!));
        skeleton.WaitForAssertion(() => Assert.Equal("Loading", LatestProperties().GetProperty("ariaLabelProp").GetString()));
    }

    [Theory]
    [InlineData(nameof(MdSkeleton.Lines), 0)]
    [InlineData(nameof(MdSkeleton.Lines), 101)]
    [InlineData(nameof(MdSkeleton.Density), -5)]
    [InlineData(nameof(MdSkeleton.Density), 1)]
    public void RejectsOutOfRangeParametersBeforeConnecting(string parameter, int value)
    {
        var error = Assert.Throws<ArgumentOutOfRangeException>(() =>
            Render<MdSkeleton>((RenderFragment)(builder =>
            {
                builder.OpenComponent<MdSkeleton>(0);
                builder.AddAttribute(1, parameter, value);
                builder.CloseComponent();
            })));
        Assert.Equal(parameter, error.ParamName);
        Assert.Equal(value, error.ActualValue);
        Assert.DoesNotContain(_peer.Calls, call => call.Identifier == "connect");
    }

    private JsonElement LatestProperties()
    {
        var receives = _peer.Calls.Where(call => call.Identifier == "receive").ToArray();
        Assert.NotEmpty(receives);
        return Assert.IsType<JsonElement>(receives[^1].Args[2]).GetProperty("presentation").GetProperty("properties");
    }
}
