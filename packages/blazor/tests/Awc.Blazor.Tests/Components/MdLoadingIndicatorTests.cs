using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;


namespace Awc.Blazor.Tests.Components;

public sealed class MdLoadingIndicatorTests : BunitContext
{
    [Fact]
    public async Task PublishesDefaultAndUpdatedPropertiesOnOneInteractiveShell()
    {
        var peer = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(peer));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));

        var indicator = Render<MdLoadingIndicator>();
        var shell = indicator.Find("awc-shell");
        Assert.Equal("awc-loading-indicator", shell.GetAttribute("data-awc-kind"));
        var attachId = shell.GetAttribute("data-awc-attach");
        Assert.NotEmpty(attachId!);

        indicator.WaitForAssertion(() => Assert.Single(peer.Calls, call => call.Identifier == "receive"));
        var first = Presentation(peer.Calls.Single(call => call.Identifier == "receive").Args[2]);
        Assert.True(JsonElement.DeepEquals(first.GetProperty("properties"),
            JsonSerializer.SerializeToElement(new { density = 0, label = "Loading", variant = "uncontained" })));

        indicator.Render(p => p.Add(x => x.Variant, MdLoadingIndicatorVariant.Contained)
            .Add(x => x.Label, "Loading invoices").Add(x => x.Density, -4)
            .AddUnmatched("class", "invoice-progress").AddUnmatched("style", "--md-loading-indicator-size: 32px"));

        indicator.WaitForAssertion(() => Assert.Equal(2, peer.Calls.Count(call => call.Identifier == "receive")));
        var update = Presentation(peer.Calls.Last(call => call.Identifier == "receive").Args[2]);
        Assert.True(JsonElement.DeepEquals(update.GetProperty("properties"),
            JsonSerializer.SerializeToElement(new { density = -4, label = "Loading invoices", variant = "contained" })));
        Assert.False(update.TryGetProperty("slots", out _));
        Assert.Equal("invoice-progress", update.GetProperty("class").GetString());
        Assert.Equal("--md-loading-indicator-size: 32px", update.GetProperty("style").GetString());
        Assert.Equal(attachId, indicator.Find("awc-shell").GetAttribute("data-awc-attach"));
        Assert.Single(peer.Calls, call => call.Identifier == "connect");

        await DisposeComponentsAsync();
        Assert.Single(peer.Calls, call => call.Identifier == "disconnect");
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" \t\n")]
    public void BlankLabelUpdatesUseTheCoreDefault(string? blankLabel)
    {
        var peer = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(peer));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));

        const string authoredLabel = " Loading invoices ";
        var indicator = Render<MdLoadingIndicator>(p => p.Add(x => x.Label, authoredLabel));
        indicator.WaitForAssertion(() => Assert.Single(peer.Calls, call => call.Identifier == "receive"));
        Assert.Equal(authoredLabel, LabelFromLatestSnapshot());

        indicator.Render(p => p.Add(x => x.Label, blankLabel!));
        indicator.WaitForAssertion(() => Assert.Equal(2, peer.Calls.Count(call => call.Identifier == "receive")));
        Assert.Equal("Loading", LabelFromLatestSnapshot());

        string? LabelFromLatestSnapshot() =>
            Presentation(peer.Calls.Last(call => call.Identifier == "receive").Args[2])
                .GetProperty("properties").GetProperty("label").GetString();
    }

    private static JsonElement Presentation(object? payload) =>
        Assert.IsType<JsonElement>(payload).GetProperty("presentation");
}
