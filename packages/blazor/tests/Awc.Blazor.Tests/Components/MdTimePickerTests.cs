using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using System.Reflection;
using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class MdTimePickerTests : BunitContext
{
    [Fact]
    public void StaticCatalogSnapshotShowsRecoverableLoadingWithoutInteractiveAttach()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));
        var picker = Render<MdTimePicker>(p => p.Add(x => x.Value, "09:05"));
        picker.WaitForAssertion(() => Assert.Equal(new AwcUiStrings().Slow, picker.Find("[data-awc-catalog-status][role=status]").TextContent));
        var shell = picker.Find("awc-shell");
        Assert.Equal("awc-time-picker", shell.GetAttribute("data-awc-kind"));
        Assert.False(shell.HasAttribute("data-awc-attach"));
        Assert.NotNull(shell.QuerySelector("awc-time-picker[data-awc-catalog-pending]"));
        Assert.Null(typeof(MdTimePicker).GetCustomAttribute<ExperimentalAttribute>());
    }

    [Fact]
    public void InteractiveWebAssemblyIsRejected()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("WebAssembly", isInteractive: true));
        Assert.Contains("Interactive Server", Assert.Throws<InvalidOperationException>(() => Render<MdTimePicker>()).Message);
    }

    [Theory]
    [InlineData("cs-CZ")]
    [InlineData("de-DE")]
    [InlineData("ar-SA")]
    public async Task CanonicalTimeCommitsWithoutCultureConversion(string culture)
    {
        var original = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo(culture);
            var peer = StartServer();
            var observed = new List<string>();
            var picker = Render<MdTimePicker>(p => p
                .Add(x => x.Value, "09:05")
                .Add(x => x.ValueChanged, observed.Add)
                .Add(x => x.Format, "12h")
                .Add(x => x.AdditionalAttributes, new Dictionary<string, object>
                {
                    ["name"] = "appointment",
                    ["value"] = "11:00",
                    ["open"] = true,
                }));

            picker.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
            Assert.Equal("09:05", Sent(peer).OfType<ValueMessage>().Single().Value.GetString());
            var snapshot = Assert.Single(Sent(peer).OfType<SnapshotMessage>()).Presentation;
            Assert.Equal("appointment", snapshot.GetProperty("properties").GetProperty("name").GetString());
            Assert.Equal("12h", snapshot.GetProperty("properties").GetProperty("format").GetString());
            Assert.False(snapshot.GetProperty("properties").TryGetProperty("value", out _));
            Assert.Empty(snapshot.GetProperty("attributes").EnumerateObject());

            Assert.Equal(OutcomeKind.Rejected, (await Commit(peer, "9:05", 1)).Kind);
            Assert.Equal(OutcomeKind.Rejected, (await Commit(peer, "٢٣:٥٩", 2)).Kind);
            Assert.Equal(OutcomeKind.Rejected, (await Commit(peer, "24:00", 3)).Kind);
            Assert.Empty(observed);
            Assert.Equal(OutcomeKind.Accepted, (await Commit(peer, "23:59", 4)).Kind);
            Assert.Equal(["23:59"], observed);
            picker.Render(p => p.Add(x => x.Value, "23:59"));
            picker.WaitForAssertion(() => Assert.Contains(Sent(peer).OfType<ValueMessage>(),
                value => value.Directive == ValueDirective.AckOnly && value.Sequence == 4));
        }
        finally
        {
            CultureInfo.CurrentCulture = original;
        }
    }

    [Fact]
    public async Task NativeLifecycleRepairsWithoutAnEditAndSameValueResetAdvancesRevision()
    {
        var peer = StartServer();
        var changes = new List<string>();
        var picker = Render<MdTimePicker>(p => p.Add(x => x.Value, "09:05").Add(x => x.ValueChanged, changes.Add));
        picker.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));

        foreach (var source in new[] { NonEditSource.FormReset, NonEditSource.StateRestore })
        {
            var repair = Assert.IsType<ValueMessage>(await Receive(peer, new NonEditMessage(source, Json("03:00"))));
            Assert.Equal("09:05", repair.Value.GetString());
            Assert.Equal(0, repair.Revision);
        }
        Assert.Empty(changes);

        await picker.Instance.ResetAsync("09:05");
        var reset = Sent(peer).OfType<ValueMessage>().Last();
        Assert.Equal(1, reset.Revision);
        Assert.Equal(ValueDirective.Apply, reset.Directive);
        Assert.Empty(changes);
        Assert.Equal(OutcomeKind.Superseded, (await Commit(peer, "10:00", 1)).Kind);
        Assert.Equal(OutcomeKind.Accepted, (await Commit(peer, "10:00", 2, revision: 1)).Kind);
        await picker.Instance.ResetAsync("");
        Assert.Equal(["10:00", ""], changes);
    }

    [Theory]
    [InlineData("9:05")]
    [InlineData("09:05:00")]
    [InlineData("24:00")]
    [InlineData("12:60")]
    public void InvalidAuthoritativeValueIsRejectedBeforeAttachment(string value)
    {
        StartServer();
        Assert.Equal("Value", Assert.Throws<ArgumentException>(() => Render<MdTimePicker>(p => p.Add(x => x.Value, value))).ParamName);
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

    private static JsonElement Json(string value) => JsonSerializer.SerializeToElement(value);

    private static async Task<OutcomeMessage> Commit(RecordingModule peer, string value, long sequence, long revision = 0) =>
        Assert.IsType<OutcomeMessage>(await Receive(peer,
            new EditMessage(Assert.IsType<string>(peer.Calls[0].Args[0]), 0, revision, sequence, Json(value))));

    private static async Task<ToScriptMessage?> Receive(RecordingModule peer, ToDotNetMessage message)
    {
        var endpoint = Assert.IsType<DotNetObjectReference<JsControlChannel>>(peer.Calls[0].Args[2]).Value;
        var reply = await endpoint.ReceiveAsync(ProtocolCodec.Serialize(message));
        return reply is null ? null : Parse(reply);
    }

    private static ToScriptMessage[] Sent(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive")
        .Select(call => Parse(Assert.IsType<JsonElement>(call.Args[2]).GetRawText())).ToArray();

    private static ToScriptMessage Parse(string text)
    {
        Assert.True(ProtocolCodec.TryParseToScript(text, out var message));
        return message;
    }
}
