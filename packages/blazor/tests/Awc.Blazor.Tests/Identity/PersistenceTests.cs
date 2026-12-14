using System.Linq.Expressions;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Identity;
using Awc.Blazor.Tests.Components;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Infrastructure;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;
namespace Awc.Blazor.Tests.Identity;

internal sealed class IdentityStateStore(IComponentRenderMode? mode = null) : IPersistentComponentStateStore
{
    internal Dictionary<string, byte[]> Data { get; set; } = [];
    public Task<IDictionary<string, byte[]>> GetPersistedStateAsync() => Task.FromResult<IDictionary<string, byte[]>>(new Dictionary<string, byte[]>(Data));
    public Task PersistStateAsync(IReadOnlyDictionary<string, byte[]> state) { Data = new(state); return Task.CompletedTask; }
    public bool SupportsRenderMode(IComponentRenderMode renderMode) => mode is null || renderMode.GetType() == mode.GetType();
}
public sealed class PersistenceTests
{
    private sealed class Model { public string Text { get; set; } = ""; }
    private sealed class RemovableField : ComponentBase
    {
        [Parameter] public bool Show { get; set; }
        [Parameter] public string? RecoveryScope { get; set; }
        private readonly Model _model = new();
        protected override void BuildRenderTree(RenderTreeBuilder builder)
        {
            if (!Show) return;
            builder.OpenComponent<MdTextField>(0);
            builder.AddComponentParameter(1, "ValueExpression", (Expression<Func<string>>)(() => _model.Text));
            builder.AddComponentParameter(2, "AdditionalAttributes", new Dictionary<string, object> { ["id"] = "shared" });
            builder.AddComponentParameter(3, nameof(MdTextField.DraftRecoveryScope), RecoveryScope);
            builder.AddComponentRenderMode(RenderMode.InteractiveAuto);
            builder.CloseComponent();
        }
    }
    private static (BunitContext Context, ComponentStatePersistenceManager Manager, LogCapture Logs) Create(bool interactive, string runtime="Server")
    {
        var context=new BunitContext();var logs=context.Services.AddAwcTestDiagnostics(false);
        var manager=new ComponentStatePersistenceManager(NullLogger<ComponentStatePersistenceManager>.Instance);
        context.Services.AddSingleton(manager.State);
        context.SetRendererInfo(new(interactive?runtime:"Static",interactive));
        return(context,manager,logs);
    }
    private static IRenderedComponent<MdTextField> Field(BunitContext context, string? id, IComponentRenderMode? mode)
    {
        var model=new Model(); Expression<Func<string>> expression=()=>model.Text;
        return context.Render<MdTextField>(p=> {
            p.Add(x=>x.ValueExpression,expression);
            if(id is not null) p.AddUnmatched("id",id);
            if(mode is not null) p.SetAssignedRenderMode(mode);
        });
    }
    [Theory] [InlineData("stable")] [InlineData("deferred")] [InlineData("interactive-only")]
    public async Task TwoPassBunitSharesRealPersistentState(string variant)
    {
        var pre=Create(false); await using var prerender=pre.Context;
        var store=new IdentityStateStore(RenderMode.InteractiveServer);
        var ids=new Dictionary<string,Guid>();
        var order=variant=="deferred"?new[]{"b","a"}:new[]{"a","b"};
        foreach(var id in order) ids[id]=Field(prerender,id,RenderMode.InteractiveServer).Instance.ControlIdentity.Id;
        await prerender.Renderer.Dispatcher.InvokeAsync(()=>pre.Manager.PersistStateAsync(store,prerender.Renderer));
        Assert.Single(store.Data);
        var wire = store.Data["awc:control-identity:server"];
        Assert.Equal(wire, IdentityMap.Decode(wire)!.Encode()); // public JsonElement persistence preserves exact v1 bytes

        var active=Create(true);await using var interactive=active.Context;
        await active.Manager.RestoreStateAsync(store,RestoreContext.InitialValue);
        if(variant=="interactive-only") Assert.DoesNotContain(Field(interactive,"extra",RenderMode.InteractiveServer).Instance.ControlIdentity.Id,ids.Values);
        foreach(var id in new[]{"a","b"}) Assert.Equal(ids[id],Field(interactive,id,RenderMode.InteractiveServer).Instance.ControlIdentity.Id);
        Assert.Contains(active.Logs.Entries,e=>e.Message.Contains("window closed",StringComparison.Ordinal));
    }
    [Fact] public async Task StaticIgnoredAndAutoPersistsToBothRuntimeMaps()
    {
        var pre=Create(false);await using var context=pre.Context;
        var staticField=Field(context,"same",null);var island=Field(context,"same",RenderMode.InteractiveServer);
        var wasm=Field(context,"wasm",RenderMode.InteractiveWebAssembly);var auto=Field(context,"auto",RenderMode.InteractiveAuto);
        Assert.Equal(0,island.Instance.ControlIdentity.Ordinal);
        var store=new IdentityStateStore();
        await context.Renderer.Dispatcher.InvokeAsync(()=>pre.Manager.PersistStateAsync(store,context.Renderer));
        Assert.Equal(2,store.Data.Count);
        var serverMap=IdentityMap.Decode(store.Data["awc:control-identity:server"])!;
        var wasmMap=IdentityMap.Decode(store.Data["awc:control-identity:webassembly"])!;
        Assert.Equal(new[]{island.Instance.ControlIdentity.Id,auto.Instance.ControlIdentity.Id},serverMap.Entries.Select(e=>e.Id));
        Assert.Equal(new[]{wasm.Instance.ControlIdentity.Id,auto.Instance.ControlIdentity.Id},wasmMap.Entries.Select(e=>e.Id));
        Assert.DoesNotContain(serverMap.Entries,e=>e.Id==staticField.Instance.ControlIdentity.Id);
        foreach(var runtime in new[]{"Server","WebAssembly"})
        {
            var active=Create(true,runtime);await using var c=active.Context;
            var selected=runtime=="Server"?"server":"webassembly";
            await active.Manager.RestoreStateAsync(new IdentityStateStore { Data=new() { ["awc:control-identity:"+selected]=store.Data["awc:control-identity:"+selected] } });
            var first=Field(c,runtime=="Server"?"same":"wasm",runtime=="Server"?RenderMode.InteractiveServer:RenderMode.InteractiveWebAssembly);
            Assert.Equal((runtime=="Server"?serverMap:wasmMap).Entries[0].Id,first.Instance.ControlIdentity.Id);
        }
    }
    [Theory]
    [InlineData("server", false)]
    [InlineData("server", true)]
    [InlineData("wasm", false)]
    [InlineData("wasm", true)]
    [InlineData("both", false)]
    [InlineData("both", true)]
    public async Task MixedAutoAndExplicitKeysAreOmittedFromBothMaps(string explicitModes, bool autoFirst)
    {
        var pre = Create(false); await using var prerender = pre.Context;
        var ambiguousIds = new List<Guid>();
        void Add(IComponentRenderMode mode) => ambiguousIds.Add(Field(prerender, "shared", mode).Instance.ControlIdentity.Id);
        if (autoFirst) Add(RenderMode.InteractiveAuto);
        if (explicitModes is "server" or "both") Add(RenderMode.InteractiveServer);
        if (explicitModes is "wasm" or "both") Add(RenderMode.InteractiveWebAssembly);
        if (!autoFirst) Add(RenderMode.InteractiveAuto);
        var server = Field(prerender, "unique-server", RenderMode.InteractiveServer).Instance.ControlIdentity.Id;
        var wasm = Field(prerender, "unique-wasm", RenderMode.InteractiveWebAssembly).Instance.ControlIdentity.Id;
        var auto = Field(prerender, "unique-auto", RenderMode.InteractiveAuto).Instance.ControlIdentity.Id;
        var store = new IdentityStateStore();
        await prerender.Renderer.Dispatcher.InvokeAsync(() => pre.Manager.PersistStateAsync(store, prerender.Renderer));
        Assert.Equal(2, store.Data.Count);
        foreach (var bytes in store.Data.Values)
        {
            var map = IdentityMap.Decode(bytes)!;
            Assert.Equal(2, map.Entries.Count);
            Assert.DoesNotContain(map.Entries, e => ambiguousIds.Contains(e.Id));
        }
        foreach (var autoRuntime in new[] { "Server", "WebAssembly" })
        {
            var documentIds = new HashSet<Guid>();
            foreach (var runtime in new[] { "Server", "WebAssembly" })
            {
                var active = Create(true, runtime); await using var context = active.Context;
                var mode = runtime == "Server" ? (IComponentRenderMode)RenderMode.InteractiveServer : RenderMode.InteractiveWebAssembly;
                var runtimeKey = "awc:control-identity:" + (runtime == "Server" ? "server" : "webassembly");
                await active.Manager.RestoreStateAsync(new IdentityStateStore { Data = new() { [runtimeKey] = store.Data[runtimeKey] } });
                // Include a new same-key claim even in the seemingly Auto-only opposite map.
                var count = 1 + (autoRuntime == runtime ? 1 : 0) +
                    (explicitModes == "both" || explicitModes == (runtime == "Server" ? "server" : "wasm") ? 1 : 0);
                for (var i = 0; i < count; i++)
                {
                    var claim = Field(context, "shared", mode).Instance.ControlIdentity;
                    Assert.Null(claim.EntryIndex);
                    Assert.DoesNotContain(claim.Id, ambiguousIds);
                    Assert.True(documentIds.Add(claim.Id));
                }
                var unique = Field(context, runtime == "Server" ? "unique-server" : "unique-wasm", mode).Instance.ControlIdentity;
                Assert.Equal(runtime == "Server" ? server : wasm, unique.Id);
                Assert.True(documentIds.Add(unique.Id));
                if (autoRuntime == runtime)
                {
                    var restoredAuto = Field(context, "unique-auto", mode).Instance.ControlIdentity;
                    Assert.Equal(auto, restoredAuto.Id);
                    Assert.True(documentIds.Add(restoredAuto.Id));
                }
            }
        }
    }
    [Fact] public async Task DisposedPrerenderClaimIsNotPersistedAheadOfItsReplacement()
    {
        var pre = Create(false); await using var prerender = pre.Context;
        var host = prerender.Render<RemovableField>(p => p.Add(x => x.Show, true));
        var removed = host.FindComponent<MdTextField>().Instance.ControlIdentity;
        var removedId = removed.Id;
        var survivor = Field(prerender, "shared", RenderMode.InteractiveServer);
        host.Render(p => p.Add(x => x.Show, false));
        Assert.Empty(host.FindComponents<MdTextField>());
        // Probe live ownership before persistence: the removed GUID can be restored in this
        // scope only if the renderer's disposal already reached the ledger's Release.
        await pre.Manager.RestoreStateAsync(new IdentityStateStore
        {
            Data = new() { ["awc:control-identity:server"] = new IdentityMap([new(removed.Key.Digest, removedId)]).Encode() },
        });
        var allocator = prerender.Services.GetRequiredService<ControlIdentityAllocator>();
        var probe = allocator.Claim(removed.Key, true, "Server", RenderMode.InteractiveServer);
        Assert.Equal(removedId, probe.Id);
        allocator.Release(probe);
        var replacement = Field(prerender, "shared", RenderMode.InteractiveServer);
        Assert.Equal(1, replacement.Instance.ControlIdentity.Ordinal);
        var store = new IdentityStateStore();
        await prerender.Renderer.Dispatcher.InvokeAsync(() => pre.Manager.PersistStateAsync(store, prerender.Renderer));
        Assert.Single(store.Data); // Disposed Auto no longer makes the surviving Server key ambiguous.
        var map = IdentityMap.Decode(store.Data["awc:control-identity:server"])!;
        Assert.Equal(new[] { survivor.Instance.ControlIdentity.Id, replacement.Instance.ControlIdentity.Id }, map.Entries.Select(e => e.Id));
        Assert.DoesNotContain(map.Entries, e => e.Id == removedId);
        var active = Create(true); await using var interactive = active.Context;
        await active.Manager.RestoreStateAsync(store);
        Assert.Equal(survivor.Instance.ControlIdentity.Id, Field(interactive, "shared", RenderMode.InteractiveServer).Instance.ControlIdentity.Id);
        Assert.Equal(replacement.Instance.ControlIdentity.Id, Field(interactive, "shared", RenderMode.InteractiveServer).Instance.ControlIdentity.Id);
    }
    [Fact]
    public async Task FreshFieldInAnUnrelatedWindowDoesNotExposeAPreviousDraftKey()
    {
        var active = Create(true);
        await using var context = active.Context;
        var attributes = new IdentityAttributes();
        attributes.Capture(ParameterView.FromDictionary(new Dictionary<string, object?> { ["id"] = "shared" }));
        var key = IdentityKey.Create(typeof(MdTextField), attributes, null);
        var firstId = Guid.NewGuid();
        await active.Manager.RestoreStateAsync(new IdentityStateStore
        {
            Data = new()
            {
                ["awc:control-identity:server"] = new IdentityMap([new(key.Digest, firstId)]).Encode(),
            },
        }, RestoreContext.InitialValue);
        var host = context.Render<RemovableField>(p => p.Add(x => x.Show, true).Add(x => x.RecoveryScope, "same-record"));
        var firstShell = host.Find("awc-shell");
        Assert.Equal(firstId.ToString("N"), firstShell.GetAttribute("data-awc-id"));
        var claim = Assert.IsType<string>(firstShell.GetAttribute("data-awc-draft-claim"));
        Assert.NotNull(firstShell.GetAttribute("data-awc-draft-key"));
        host.Render(p => p.Add(x => x.Show, false));

        await active.Manager.RestoreStateAsync(new IdentityStateStore
        {
            Data = new()
            {
                ["awc:control-identity:server"] = new IdentityMap([new(IdentityKey.DigestOf("another-control"), Guid.NewGuid())]).Encode(),
            },
        }, RestoreContext.ValueUpdate);
        host.Render(p => p.Add(x => x.Show, true));

        var freshShell = host.Find("awc-shell");
        Assert.Equal(claim, freshShell.GetAttribute("data-awc-draft-claim"));
        Assert.Null(freshShell.GetAttribute("data-awc-draft-key"));
    }

    [Fact] public async Task ValueUpdateClosesOpenWindowAndDeliversNewMap()
    {
        var active=Create(true);await using var context=active.Context;
        var attrs=new IdentityAttributes();attrs.Capture(ParameterView.FromDictionary(new Dictionary<string,object?> { ["id"]="a" }));
        var key=IdentityKey.Create(typeof(MdTextField),attrs,null);
        var first=new IdentityMap([new(key.Digest,Guid.NewGuid()),new(key.Digest,Guid.NewGuid())]);
        var next=new IdentityMap([new(key.Digest,Guid.NewGuid())]);
        await active.Manager.RestoreStateAsync(new IdentityStateStore { Data=new() { ["awc:control-identity:server"]=first.Encode() } });
        var a=Field(context,"a",RenderMode.InteractiveServer);
        await active.Manager.RestoreStateAsync(new IdentityStateStore { Data=new() { ["awc:control-identity:server"]=next.Encode() } },RestoreContext.ValueUpdate);
        Assert.Equal(ControlIdentityVerdict.Flagged,await a.Instance.ControlIdentity.Verdict);
        var b=Field(context,"a",RenderMode.InteractiveServer);Assert.Equal(next.Entries[0].Id,b.Instance.ControlIdentity.Id);
    }
    [Fact] public async Task DomFixtureIsRealBunitPrerenderAndInteractiveAttributesRemain()
    {
        var pre=Create(false);await using var context=pre.Context;
        var field=Field(context,"fixture",RenderMode.InteractiveServer);
        var normalized=field.Markup.Replace(field.Instance.ControlIdentity.Id.ToString("N"),"0123456789abcdef0123456789abcdef",StringComparison.Ordinal);
        var path=Path.GetFullPath(Path.Combine(AppContext.BaseDirectory,"../../../../../protocol/fixtures/dom/awc-text-field.prerender.html"));
        Assert.Equal(File.ReadAllText(path).Trim(),normalized);
        var active=Create(true);await using var interactive=active.Context;
        var cut=Field(interactive,"fixture",RenderMode.InteractiveServer);
        var id = cut.Instance.ControlIdentity.Id;
        var attach = cut.Find("awc-shell").GetAttribute("data-awc-attach");
        Assert.True(Guid.TryParseExact(attach, "N", out var locator));
        Assert.NotEqual(id, locator);
        cut.Render(p => p.Add(x => x.Label, "changed"));
        Assert.Equal(attach, cut.Find("awc-shell").GetAttribute("data-awc-attach"));
        Assert.Equal(id.ToString("N"),cut.Find("awc-shell").GetAttribute("data-awc-id"));
        Assert.Equal("awc-text-field",cut.Find("awc-shell").GetAttribute("data-awc-kind"));
        Assert.Equal("shell",cut.Find("awc-shell").GetAttribute("data-awc-mode"));
        Assert.Empty(cut.Find("awc-shell").Children);
        // bUnit supplies the two real renders; the contract harness transfers the retained
        // prerender host, as the separately owned JS activation boundary does in a browser.
        cut.Find("awc-shell").AppendChild(field.Find("awc-text-field").Clone(true));
        var adopted = cut.Find("awc-shell").OuterHtml
            .Replace(id.ToString("N"), "0123456789abcdef0123456789abcdef", StringComparison.Ordinal)
            .Replace(attach!, "fedcba9876543210fedcba9876543210", StringComparison.Ordinal);
        Assert.Equal(File.ReadAllText(path.Replace(".prerender.", ".interactive.", StringComparison.Ordinal)).Trim(), adopted);
    }
}
