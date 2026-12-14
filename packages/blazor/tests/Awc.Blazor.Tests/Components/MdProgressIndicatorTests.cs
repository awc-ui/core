using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;


namespace Awc.Blazor.Tests.Components;

public sealed class MdProgressIndicatorTests : BunitContext
{
    [Fact]
    public async Task PublishesTheFullSnapshotAndHandlesOnlyCompletionCommands()
    {
        var peer = StartServer();
        var completions = 0;
        var indicator = Render<MdProgressIndicator>(p => p.Add(x => x.OnComplete, () => { completions++; }));
        indicator.WaitForAssertion(() => Assert.Single(peer.Calls, call => call.Identifier == "receive"));
        AssertProperties(new
        {
            complete = false, density = 0, fourColor = false, indeterminate = false, label = "Progress",
            max = 100, size = 0, thickness = 4, value = 0, variant = "linear", wave = false,
            waveAmplitude = 0, waveLength = 0, waveSpeed = 0,
        });

        var shell = indicator.Find("awc-shell");
        Assert.Equal("awc-progress-indicator", shell.GetAttribute("data-awc-kind"));
        var attach = shell.GetAttribute("data-awc-attach");
        Assert.NotEmpty(attach!);

        indicator.Render(p => p.Add(x => x.Label, "  Transferring files  ")
            .Add(x => x.Density, -4).Add(x => x.Max, 16.5).Add(x => x.Value, 18)
            .Add(x => x.Variant, MdProgressIndicatorVariant.Circular)
            .Add(x => x.Indeterminate, true).Add(x => x.Wave, true).Add(x => x.FourColor, true)
            .Add(x => x.Thickness, 6).Add(x => x.Size, 72).Add(x => x.WaveLength, 22)
            .Add(x => x.WaveAmplitude, 3).Add(x => x.WaveSpeed, 18).Add(x => x.Complete, true));
        indicator.WaitForAssertion(() => Assert.Equal(2, peer.Calls.Count(call => call.Identifier == "receive")));
        AssertProperties(new
        {
            complete = true, density = -4, fourColor = true, indeterminate = true, label = "Transferring files",
            max = 16.5, size = 72, thickness = 6, value = 18, variant = "circular", wave = true,
            waveAmplitude = 3, waveLength = 22, waveSpeed = 18,
        });
        Assert.Equal(attach, indicator.Find("awc-shell").GetAttribute("data-awc-attach"));
        Assert.Equal(0, completions);

        var endpoint = Assert.IsType<DotNetObjectReference<JsControlChannel>>(
            peer.Calls.Single(call => call.Identifier == "connect").Args[2]).Value;
        var valid = JsonSerializer.SerializeToElement(new { detail = new { } });
        var invalid = JsonSerializer.SerializeToElement(new { detail = new { value = 1 } });
        await Deliver(new CommandMessage("mdComplete", invalid));
        await Deliver(new CommandMessage("mdComplete", valid, "child"));
        await Deliver(new CommandMessage("other", valid));
        Assert.Equal(0, completions);

        await Deliver(new CommandMessage("mdComplete", valid));
        Assert.Equal(1, completions);
        var receiveCount = peer.Calls.Count(call => call.Identifier == "receive");
        indicator.Render(p => p.AddUnmatched("class", "parent-refreshed"));
        indicator.WaitForAssertion(() =>
        {
            var received = peer.Calls.Where(call => call.Identifier == "receive").ToArray();
            Assert.Equal(receiveCount + 1, received.Length);
            Assert.Equal(received[0].Args[1], received[^1].Args[1]);
            var refresh = Assert.IsType<JsonElement>(received[^1].Args[2]);
            Assert.Equal("parent-refreshed", refresh.GetProperty("presentation").GetProperty("class").GetString());
        });
        Assert.Equal(1, completions);
        await Deliver(new CommandMessage("mdComplete", valid));
        Assert.Equal(2, completions);

        Task Deliver(CommandMessage command) =>
            indicator.InvokeAsync(() => endpoint.ReceiveAsync(ProtocolCodec.Serialize(command)));

        void AssertProperties(object expected)
        {
            var json = Assert.IsType<JsonElement>(peer.Calls.Last(call => call.Identifier == "receive").Args[2]);
            Assert.True(JsonElement.DeepEquals(JsonSerializer.SerializeToElement(expected),
                json.GetProperty("presentation").GetProperty("properties")));
        }
    }

    [Theory]
    [InlineData(nameof(MdProgressIndicator.Max), 0)]
    [InlineData(nameof(MdProgressIndicator.Max), -1)]
    [InlineData(nameof(MdProgressIndicator.Max), double.PositiveInfinity)]
    [InlineData(nameof(MdProgressIndicator.Value), double.NaN)]
    [InlineData(nameof(MdProgressIndicator.Thickness), 0)]
    [InlineData(nameof(MdProgressIndicator.Size), -1)]
    [InlineData(nameof(MdProgressIndicator.WaveLength), double.NegativeInfinity)]
    [InlineData(nameof(MdProgressIndicator.WaveAmplitude), -1)]
    [InlineData(nameof(MdProgressIndicator.WaveSpeed), double.NaN)]
    public void RejectsInvalidNumericConfiguration(string parameter, double value)
    {
        var peer = StartServer();
        var exception = Assert.Throws<ArgumentOutOfRangeException>(() => Render<MdProgressIndicator>(
            (RenderFragment)(builder =>
            {
                builder.OpenComponent<MdProgressIndicator>(0);
                builder.AddAttribute(1, parameter, value);
                builder.CloseComponent();
            })));
        Assert.Equal(parameter, exception.ParamName);
        Assert.Empty(peer.Calls);
    }

    [Fact]
    public void BlankLabelUsesProgressAndNegativeFiniteValueReachesCore()
    {
        var peer = StartServer();
        var indicator = Render<MdProgressIndicator>(p => p.Add(x => x.Label, " \t").Add(x => x.Value, -5));
        indicator.WaitForAssertion(() => Assert.Single(peer.Calls, call => call.Identifier == "receive"));
        var json = Assert.IsType<JsonElement>(peer.Calls.Single(call => call.Identifier == "receive").Args[2]);
        var properties = json.GetProperty("presentation").GetProperty("properties");
        Assert.Equal("Progress", properties.GetProperty("label").GetString());
        Assert.Equal(-5, properties.GetProperty("value").GetDouble());
    }

    private RecordingModule StartServer()
    {
        var peer = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(peer));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        return peer;
    }
}
