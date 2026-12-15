using System.Diagnostics.CodeAnalysis;
using System.Reflection;
using System.Text;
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

public sealed class MdAccordionTests : BunitContext
{
    [Fact]
    public void StaticCatalogSnapshotShowsRecoverableLoadingWithoutInteractiveAttach()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));

        var field = Render<MdAccordion>(p => p.Add(x => x.Value, new[] { "details" }).Add(x => x.ChildContent, Items("details")));

        Assert.Null(typeof(MdAccordion).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Null(typeof(MdAccordionItem).GetCustomAttribute<ExperimentalAttribute>());
        field.WaitForAssertion(() => Assert.Equal(new AwcUiStrings().Slow, field.Find("[data-awc-catalog-status][role=status]").TextContent));
        var shell = field.Find("awc-shell");
        Assert.NotNull(shell.QuerySelector("awc-accordion[data-awc-catalog-pending]"));
        Assert.Equal("awc-accordion", shell.GetAttribute("data-awc-kind"));
        Assert.False(shell.HasAttribute("data-awc-attach"));
        Assert.DoesNotContain("details", field.Markup);
    }

    [Fact]
    public void InteractiveNonServerRendererIsRejected()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("WebAssembly", isInteractive: true));

        Assert.Contains("Interactive Server",
            Assert.Throws<InvalidOperationException>(() => Render<MdAccordion>()).Message);
    }

    [Fact]
    public void PublishesDirectOrderedTextRegistrationsAndKeepsMissingKeysInTheModel()
    {
        var peer = StartServer();
        var component = Render<MdAccordion>(parameters => parameters
            .Add(x => x.Value, new[] { "details", "deferred" })
            .Add(x => x.Exclusive, true)
            .Add(x => x.ChildContent, Items("overview", "details")));
        component.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        Assert.Empty(component.FindAll("awc-accordion-item"));
        var first = Assert.Single(Sent(peer).OfType<SnapshotMessage>());
        Assert.True(first.Presentation.GetProperty("properties").GetProperty("exclusive").GetBoolean());
        Assert.Equal(["overview", "details"], first.Children!.Select(item => item.Key));
        var details = first.Children!.Last().Data;
        Assert.Equal("Caption details", details.GetProperty("headlineText").GetString());
        Assert.Equal("<b>details</b>", details.GetProperty("contentText").GetString());
        Assert.False(details.TryGetProperty("expanded", out _));

        component.Render(parameters => parameters.Add(x => x.ChildContent, Items("details", "next", "overview")));
        component.WaitForAssertion(() => Assert.Equal(["details", "next", "overview"],
            Sent(peer).OfType<SnapshotMessage>().Last().Children!.Select(item => item.Key)));
        component.Render(parameters => parameters.Add(x => x.ItemOrder, new[] { "overview", "details" }));
        component.WaitForAssertion(() => Assert.Equal(["overview", "details", "next"],
            Sent(peer).OfType<SnapshotMessage>().Last().Children!.Select(item => item.Key)));
        Assert.Single(Sent(peer).OfType<ValueMessage>());
        Assert.Equal(["details", "deferred"], Assert.IsType<string[]>(component.Instance.Value));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task DispatchesExactlyOneToggleForEachAdmittedEdit(bool streamed)
    {
        var peer = StartServer();
        var values = new List<string[]>();
        var toggles = new List<MdAccordionToggleEventArgs>();
        var order = new List<string>();
        var initial = streamed
            ? Enumerable.Range(0, 64).Select(i => $"{i:00}-{new string('x', 605)}").ToArray()
            : ["overview"];
        var component = Render<MdAccordion>(parameters => parameters
            .Add(x => x.Value, initial)
            .Add(x => x.ChildContent, Items("overview", "details"))
            .Add(x => x.ValueChanged, value =>
            {
                order.Add("value");
                values.Add(value);
            })
            .Add(x => x.OnToggle, toggle =>
            {
                order.Add("toggle");
                toggles.Add(toggle);
            }));
        component.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));

        var opened = initial.Append("details").ToArray();
        EditMessage first = Edit(peer, ["details", .. opened], 1);
        Assert.Equal(streamed, Encoding.UTF8.GetByteCount(ProtocolCodec.Serialize(first)) > 31_744);
        Assert.Equal(OutcomeKind.Accepted, await Send(first));
        Assert.Equal(opened, Assert.Single(values));
        Assert.Equal(new[] { "value", "toggle" }, order);
        Assert.Equal("details", Assert.Single(toggles).Key);
        Assert.True(toggles[0].Expanded);
        Assert.Equal(opened, toggles[0].ExpandedKeys);

        Assert.Equal(streamed ? OutcomeKind.Accepted : OutcomeKind.Superseded, await Send(first));
        Assert.Equal(OutcomeKind.Accepted, await Send(first, retry: true));
        Assert.Null(await Send(Edit(peer, ["", .. opened], 2)));
        Assert.Null(await Send(Edit(peer, ["details", .. opened, "details"], 2)));
        Assert.Single(toggles);

        Assert.Equal(OutcomeKind.Accepted, await Send(Edit(peer, ["details", .. initial], 2)));
        Assert.Equal("details", toggles[1].Key);
        Assert.False(toggles[1].Expanded);
        Assert.Equal(initial, toggles[1].ExpandedKeys);
        Assert.Equal(new[] { "value", "toggle", "value", "toggle" }, order);

        await component.Instance.ResetAsync(initial);
        Assert.Equal(1L, Sent(peer).OfType<ValueMessage>().Last().Revision);
        Assert.Equal(OutcomeKind.Superseded, await Send(Edit(peer, ["details", .. opened], 3)));
        Assert.Equal(OutcomeKind.Superseded, await Send(Edit(peer, ["details", .. opened], 3, revision: 1), retry: true));
        Assert.Equal(2, toggles.Count);

        Assert.Equal(OutcomeKind.Accepted, await Send(Edit(peer, ["details", .. opened], 3, revision: 1)));
        Assert.Equal(new[] { "value", "toggle", "value", "toggle", "value", "toggle" }, order);
        Assert.Equal(opened, values[2]);
        Assert.Equal(opened, toggles[2].ExpandedKeys);
        Assert.False(toggles[1].Expanded);
        Assert.Equal(initial, toggles[1].ExpandedKeys);

        async Task<OutcomeKind?> Send(EditMessage edit, bool retry = false)
        {
            var endpoint = Assert.IsType<DotNetObjectReference<JsControlChannel>>(peer.Calls[0].Args[2]).Value;
            var reply = streamed
                ? await endpoint.ReceiveEditStreamAsync(new EditStream(Encoding.UTF8.GetBytes(ProtocolCodec.Serialize(edit))), retry)
                : await endpoint.ReceiveAsync(ProtocolCodec.Serialize(retry ? edit with { Intent = "retry" } : edit));
            return reply is null ? null : Assert.IsType<OutcomeMessage>(Parse(reply)).Kind;
        }
    }

    [Fact]
    public void RejectsNestedDeclarations()
    {
        StartServer();
        Assert.Throws<InvalidOperationException>(() => Render<MdAccordion>(parameters =>
            parameters.Add(x => x.ChildContent, builder =>
            {
                builder.OpenElement(0, "div");
                builder.AddContent(1, Items("nested"));
                builder.CloseElement();
            })));
    }

    private static RenderFragment Items(params string[] keys) => builder =>
    {
        foreach (var key in keys)
        {
            builder.OpenComponent<MdAccordionItem>(0);
            builder.SetKey(key);
            builder.AddComponentParameter(1, nameof(MdAccordionItem.Key), key);
            builder.AddComponentParameter(2, nameof(MdAccordionItem.HeadlineText), $"Caption {key}");
            builder.AddComponentParameter(3, nameof(MdAccordionItem.ContentText), $"<b>{key}</b>");
            builder.CloseComponent();
        }
    };

    private RecordingModule StartServer()
    {
        var module = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(module));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        return module;
    }

    private static EditMessage Edit(RecordingModule peer, string[] value, long sequence, long revision = 0) =>
        new(Assert.IsType<string>(peer.Calls[0].Args[0]), 0, revision, sequence, JsonSerializer.SerializeToElement(value));

    private sealed class EditStream(byte[] content) : IJSStreamReference
    {
        public long Length => content.Length;
        public ValueTask<Stream> OpenReadStreamAsync(long maxAllowedSize, CancellationToken cancellationToken) =>
            ValueTask.FromResult<Stream>(new MemoryStream(content, writable: false));
        public ValueTask DisposeAsync() => ValueTask.CompletedTask;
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
