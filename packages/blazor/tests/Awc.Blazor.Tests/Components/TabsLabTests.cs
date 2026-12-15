using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Prerendering;
using Awc.Blazor.Prototype.Client.TabsLab;
using MdTabsPrerenderRequest = Awc.Blazor.Prototype.Client.TabsLab.MdTabsPrerenderRequest;
using Awc.Blazor.Tests.Prerendering;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class TabsLabTests : BunitContext
{
    [Fact]
    public void DeclarationRendersOnlyTheShellAndEveryRenderReportsItsDeclaredOrder()
    {
        Services.AddAwcTestDiagnostics(development: false);
        var port = new CapturingPrerenderer(AwcPrerenderResult.Failure(AwcPrerenderResultKind.Internal));
        Services.Replace(ServiceDescriptor.Scoped<IAwcPrerenderer>(_ => port));
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));

        var tabs = Render<MdTabs>(p => p.Add(x => x.ChildContent, Declare(false, false, false)));
        tabs.WaitForAssertion(() =>
        {
            var request = Assert.IsType<MdTabsPrerenderRequest>(Assert.Single(port.Requests));
            Assert.Equal(["one", "three"], request.Children.Select(child => child.Key));
        });
        AssertFrame(tabs, ["one", "three"], ["One", "Three"]);

        tabs.Render(p => p.Add(x => x.ChildContent, Declare(true, false, false)));
        AssertFrame(tabs, ["zero", "one", "three"], ["Zero", "One", "Three"]);

        tabs.Render(p => p.Add(x => x.ChildContent, Declare(true, true, false)));
        AssertFrame(tabs, ["zero", "one", "two", "three"], ["Zero", "One", "Two", "Three"]);

        tabs.Render(p => p.Add(x => x.ChildContent, Declare(true, true, true)));
        AssertFrame(tabs, ["zero", "one", "two", "three", "four"], ["Zero", "One", "Two", "Three", "Four"]);

        tabs.Render(p => p.Add(x => x.ChildContent, Declare(false, true, false)));
        AssertFrame(tabs, ["one", "two", "three"], ["One", "Two", "Three"]);

        tabs.Render(p => p.Add(x => x.Tabs, new MdTabData[] { new("three", "Three"), new("one", "One") }));
        AssertFrame(tabs, ["three", "one"], ["Three", "One"], declarations: 3);
    }

    private static void AssertFrame(IRenderedComponent<MdTabs> tabs, string[] keys, string[] labels, int? declarations = null)
    {
        var shell = Assert.IsAssignableFrom<AngleSharp.Dom.IElement>(Assert.Single(tabs.Nodes));
        Assert.True(shell.Matches("awc-shell[data-awc-mode=shell][data-awc-kind=awc-tabs]"));
        Assert.Empty(shell.ChildNodes);
        Assert.Equal(declarations ?? keys.Length, tabs.FindComponents<MdTab>().Count);
        Assert.All(tabs.FindComponents<MdTab>(), tab => Assert.Empty(tab.Nodes));

        var snapshot = tabs.Instance.TakeSnapshot(1) with { StateVersion = 1 };
        Assert.True(ProtocolCodec.TryParseToScript(ProtocolCodec.Serialize(snapshot), out var message));
        var children = Assert.IsType<SnapshotMessage>(message).Children!;
        Assert.Equal(keys, children.Select(child => child.Key));
        Assert.Equal(labels, children.Select(child => child.Data.GetProperty("label").GetString()));
    }

    private static RenderFragment Declare(bool prepend, bool insert, bool append) => builder =>
    {
        if (prepend) builder.AddContent(0, Tab("zero", "Zero"));
        builder.AddContent(10, Tab("one", "One"));
        if (insert) builder.AddContent(20, Tab("two", "Two"));
        builder.AddContent(30, Tab("three", "Three"));
        if (append) builder.AddContent(40, Tab("four", "Four"));
    };

    private static RenderFragment Tab(string key, string label) => builder =>
    {
        builder.OpenComponent<MdTab>(0);
        builder.AddComponentParameter(1, nameof(MdTab.Key), key);
        builder.AddComponentParameter(2, nameof(MdTab.Label), label);
        builder.CloseComponent();
    };
}
