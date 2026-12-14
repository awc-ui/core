using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;


namespace Awc.Blazor.Tests.Components;

public sealed class MdDividerTests : BunitContext
{
    [Fact]
    public async Task PublishesDefaultAndUpdatedFlagsOnOneInteractiveShell()
    {
        var peer = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(peer));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));

        var divider = Render<MdDivider>();
        var shell = divider.Find("awc-shell");
        Assert.Equal("awc-divider", shell.GetAttribute("data-awc-kind"));
        var attachId = shell.GetAttribute("data-awc-attach");
        Assert.NotEmpty(attachId!);

        divider.WaitForAssertion(() => Assert.Single(peer.Calls, call => call.Identifier == "receive"));
        var first = Presentation(peer.Calls.Single(call => call.Identifier == "receive").Args[2]);
        Assert.True(JsonElement.DeepEquals(first.GetProperty("properties"),
            JsonSerializer.SerializeToElement(new { inset = false, insetEnd = false, insetStart = false, vertical = false })));

        divider.Render(p => p.Add(x => x.Inset, true).Add(x => x.InsetEnd, true)
            .Add(x => x.InsetStart, true).Add(x => x.Vertical, true)
            .AddUnmatched("class", "section-rule").AddUnmatched("dir", "rtl"));

        divider.WaitForAssertion(() => Assert.Equal(2, peer.Calls.Count(call => call.Identifier == "receive")));
        var update = Presentation(peer.Calls.Last(call => call.Identifier == "receive").Args[2]);
        Assert.True(JsonElement.DeepEquals(update.GetProperty("properties"),
            JsonSerializer.SerializeToElement(new { inset = true, insetEnd = true, insetStart = true, vertical = true })));
        Assert.False(update.TryGetProperty("slots", out _));
        Assert.Equal("section-rule", update.GetProperty("class").GetString());
        Assert.Equal("rtl", update.GetProperty("attributes").GetProperty("dir").GetString());
        Assert.Equal(attachId, divider.Find("awc-shell").GetAttribute("data-awc-attach"));
        Assert.Single(peer.Calls, call => call.Identifier == "connect");

        await DisposeComponentsAsync();
        Assert.Single(peer.Calls, call => call.Identifier == "disconnect");
    }

    private static JsonElement Presentation(object? payload) =>
        Assert.IsType<JsonElement>(payload).GetProperty("presentation");
}
