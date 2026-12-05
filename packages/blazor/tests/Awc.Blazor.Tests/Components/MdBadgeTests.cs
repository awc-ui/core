using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;


namespace Awc.Blazor.Tests.Components;

public sealed class MdBadgeTests : BunitContext
{
    [Theory]
    [InlineData(double.NaN)]
    [InlineData(double.PositiveInfinity)]
    [InlineData(double.NegativeInfinity)]
    public void RejectsNonfiniteMaxBeforeAttach(double max)
    {
        var peer = StartServer();
        var error = Assert.Throws<ArgumentOutOfRangeException>(() => Render<MdBadge>(p => p.Add(x => x.Max, max)));

        Assert.Equal(nameof(MdBadge.Max), error.ParamName);
        Assert.Empty(peer.Calls);
    }

    [Theory]
    [InlineData(9.5)]
    [InlineData(double.MaxValue)]
    public void SendsFiniteMaxUnchanged(double max)
    {
        var peer = StartServer();
        var badge = Render<MdBadge>(p => p.Add(x => x.Max, max));

        badge.WaitForAssertion(() =>
        {
            var call = Assert.Single(peer.Calls, call => call.Identifier == "receive");
            var snapshot = Assert.IsType<JsonElement>(call.Args[2]);
            Assert.Equal(max, snapshot.GetProperty("presentation").GetProperty("properties").GetProperty("max").GetDouble());
        });
    }

    private RecordingModule StartServer()
    {
        var module = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(module));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        return module;
    }
}
