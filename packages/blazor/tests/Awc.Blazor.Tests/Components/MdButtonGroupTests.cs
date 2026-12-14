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

public sealed class MdButtonGroupTests : BunitContext
{
    [Theory]
    [InlineData("value", " \t", null, false, "Label")]
    [InlineData("value", "\u0085", null, false, "Label")]
    [InlineData("value", "Label", " \n", true, "Icon")]
    [InlineData("value", "Label", "\u0085", true, "Icon")]
    [InlineData("value", "Label", null, true, "Icon")]
    [InlineData("", "Label", null, false, "Value")]
    public void RejectsInvalidItems(string value, string label, string? icon, bool iconOnly, string member)
    {
        AssertInvalidItems([new(value, label) { Icon = icon, IconOnly = iconOnly }], member);
    }

    [Fact]
    public void RejectsDuplicateKeys()
    {
        AssertInvalidItems([new("same", "First"), new("same", "Second")], "Value");
    }

    [Fact]
    public void RejectsAKeyWithALoneSurrogate()
    {
        AssertInvalidItems([new("item\uD800", "Label")], "Value");
    }

    [Fact]
    public void PreservesTheByteOrderMarkInAnIconOnlyLabelAndIcon()
    {
        var peer = StartServer();
        var item = new MdButtonGroupItem("mark", "\uFEFF") { Icon = "\uFEFF", IconOnly = true };
        var group = Render<MdButtonGroup>(p => p.Add(x => x.Items, new[] { item }));
        group.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        var child = Assert.Single(Assert.Single(Snapshots(peer)).Children!);
        Assert.Equal(item.Label, child.Data.GetProperty("label").GetString());
        Assert.Equal(item.Icon, child.Data.GetProperty("icon").GetString());
    }

    [Fact]
    public void PublishesOrderedChildrenAndPresentationWhenEitherChanges()
    {
        var peer = StartServer();
        var first = new MdButtonGroupItem(" ", "First");
        var second = new MdButtonGroupItem("second", "Second")
        {
            Icon = "star",
            IconOnly = true,
            Disabled = true,
            InitiallySelected = true,
        };
        var group = Render<MdButtonGroup>(p => p.Add(x => x.Items, new[] { first, second })
            .Add(x => x.SelectionMode, MdButtonGroupSelectionMode.MultiSelect)
            .AddUnmatched("aria-label", "Sort choices")
            .AddUnmatched("aria-labelledby", "sort-title")
            .AddUnmatched("aria-describedby", "sort-tip"));
        Assert.Equal("awc-button-group", group.Find("awc-shell").GetAttribute("data-awc-kind"));

        group.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        var initial = Assert.Single(Snapshots(peer));
        var attributes = initial.Presentation.GetProperty("attributes");
        Assert.Equal("Sort choices", attributes.GetProperty("aria-label").GetString());
        Assert.Equal("sort-title", attributes.GetProperty("aria-labelledby").GetString());
        Assert.Equal("sort-tip", attributes.GetProperty("aria-describedby").GetString());
        Assert.Equal("multi-select", initial.Presentation.GetProperty("properties").GetProperty("selectionMode").GetString());
        var children = Assert.IsAssignableFrom<IReadOnlyList<ChildEntry>>(initial.Children);
        Assert.Equal([" ", "second"], children.Select(child => child.Key));
        Assert.True(JsonElement.DeepEquals(children[0].Data, JsonSerializer.SerializeToElement(new
        {
            label = "First", icon = (string?)null, iconOnly = false, disabled = false, initiallySelected = false,
        })));
        Assert.True(JsonElement.DeepEquals(children[1].Data, JsonSerializer.SerializeToElement(new
        {
            label = "Second", icon = "star", iconOnly = true, disabled = true, initiallySelected = true,
        })));

        group.Render(p => p.Add(x => x.Items, new[] { first with { }, second with { } }));
        Assert.Single(Snapshots(peer));

        group.Render(p => p.Add(x => x.Items, new[] { second, first }));
        group.WaitForAssertion(() => Assert.Equal(2, Snapshots(peer).Length));
        Assert.Equal(["second", " "], Snapshots(peer)[1].Children!.Select(child => child.Key));

        group.Render(p => p.Add(x => x.Items, new[] { second with { Label = "Updated" }, first }));
        group.WaitForAssertion(() => Assert.Equal(3, Snapshots(peer).Length));
        Assert.Equal("Updated", Snapshots(peer)[2].Children![0].Data.GetProperty("label").GetString());

        group.Render(p => p.Add(x => x.Required, true));
        group.WaitForAssertion(() => Assert.Equal(4, Snapshots(peer).Length));
        Assert.True(Snapshots(peer)[3].Presentation.GetProperty("properties").GetProperty("required").GetBoolean());

        group.Render(p => p.Add(x => x.Items, Array.Empty<MdButtonGroupItem>()));
        group.WaitForAssertion(() => Assert.Equal(5, Snapshots(peer).Length));
        Assert.Empty(Snapshots(peer)[4].Children!);
    }

    [Fact]
    public async Task DeliversOrderedSelectionArraysAndIgnoresInvalidPayloads()
    {
        var peer = StartServer();
        var changes = new List<MdButtonGroupSelectionChangeEventArgs>();
        var group = Render<MdButtonGroup>(p => p.Add(x => x.OnMdSelectionChange, changes.Add));
        group.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        var endpoint = Assert.IsType<DotNetObjectReference<JsControlChannel>>(
            peer.Calls.Single(call => call.Identifier == "connect").Args[2]).Value;

        var valid = JsonSerializer.SerializeToElement(new
        {
            detail = new { values = new[] { "b", "a" }, added = new[] { "a" }, removed = new[] { "c" } },
        });
        var invalid = JsonSerializer.SerializeToElement(new
        {
            detail = new { values = new[] { 1 }, added = Array.Empty<string>(), removed = Array.Empty<string>() },
        });
        foreach (var command in new[]
        {
            new CommandMessage("mdSelectionChange", invalid),
            new CommandMessage("mdSelectionChange", valid, "child"),
            new CommandMessage("mdSelectionChange", valid),
        })
        {
            Assert.Null(await group.InvokeAsync(() => endpoint.ReceiveAsync(ProtocolCodec.Serialize(command))));
        }

        var change = Assert.Single(changes);
        Assert.Equal(["b", "a"], change.Values);
        Assert.Equal(["a"], change.Added);
        Assert.Equal(["c"], change.Removed);
    }

    private void AssertInvalidItems(MdButtonGroupItem[] items, string member)
    {
        StartServer();
        var error = Assert.Throws<ArgumentException>(() => Render<MdButtonGroup>(p => p.Add(x => x.Items, items)));
        Assert.Equal("Items", error.ParamName);
        Assert.Contains(member, error.Message, StringComparison.Ordinal);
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

    private static SnapshotMessage[] Snapshots(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive").Select(call =>
        {
            Assert.True(ProtocolCodec.TryParseToScript(Assert.IsType<JsonElement>(call.Args[2]).GetRawText(), out var message));
            return Assert.IsType<SnapshotMessage>(message);
        }).ToArray();
}
