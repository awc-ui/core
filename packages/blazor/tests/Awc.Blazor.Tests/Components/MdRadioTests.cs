using System.Linq.Expressions;
using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Interop;
using Awc.Blazor.Tests.Identity;
using Microsoft.AspNetCore.Components.Infrastructure;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.Logging.Abstractions;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Components;


public sealed class MdRadioTests : BunitContext
{
    [Fact]
    public void DirectChildrenPublishInOrderToOneOwnedGroupShell()
    {
        var peer = StartServer();
        var group = Render<MdRadioGroup>(p => p.Add(x => x.Name, "choices")
            .Add(x => x.Value, "right").Add(x => x.ChildContent, Children("left", "right")));
        group.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        var shell = Assert.Single(group.FindAll("awc-shell[data-awc-kind=div]"));
        Assert.Empty(shell.ChildNodes); // The shared browser ownership store retains/mounts the group.
        Assert.Empty(group.FindAll("awc-radio"));
        var connection = Assert.Single(peer.Calls, call => call.Identifier == "connect");
        Assert.Equal(shell.GetAttribute("data-awc-id"), connection.Args[0]);
        Assert.Equal(shell.GetAttribute("data-awc-attach"), connection.Args[5]);
        Assert.NotEqual(connection.Args[0], connection.Args[5]);
        Assert.All(group.FindComponents<MdRadio>(), child => Assert.Empty(child.Nodes));

        var first = Snapshots(peer).Single();
        Assert.Equal("right", first.Presentation.GetProperty("selected").GetString());
        Assert.Equal(new[] { "left", "right" }, first.Children!.Select(child => child.Key));
        Assert.All(first.Children!, child => Assert.Equal("same", child.Data.GetProperty("value").GetString()));

        group.Render(p => p.Add(x => x.ChildContent, Children("right", "middle", "left")));
        group.WaitForAssertion(() => Assert.Equal(new[] { "right", "middle", "left" }, Snapshots(peer).Last().Children!.Select(child => child.Key)));
        Assert.Single(peer.Calls, call => call.Identifier == "connect");
        var latest = Snapshots(peer).Last();
        Assert.Equal(first.Children![1].Data.GetProperty("instance").GetString(),
            latest.Children![0].Data.GetProperty("instance").GetString());
    }

    [Fact]
    public async Task GroupUsesThePersistentControlIdentityAcrossStaticAndInteractiveInstances()
    {
        await using var prerender = new BunitContext();
        prerender.Services.AddAwcBlazor();
        prerender.Services.AddAwcTestDiagnostics(development: false);
        var before = new ComponentStatePersistenceManager(NullLogger<ComponentStatePersistenceManager>.Instance);
        prerender.Services.AddSingleton(before.State);
        prerender.SetRendererInfo(new RendererInfo("Static", isInteractive: false));
        var original = prerender.Render<MdRadioGroup>(p => p.Add(x => x.Name, "stable-choice")
            .Add(x => x.Value, "right").Add(x => x.ChildContent, Children("left", "right"))
            .SetAssignedRenderMode(RenderMode.InteractiveServer));
        original.WaitForAssertion(() => Assert.Equal(2, original.FindAll("awc-radio").Count));
        var shell = original.Find("awc-shell");
        var id = shell.GetAttribute("data-awc-id");
        Assert.StartsWith("server:", shell.GetAttribute("data-awc-restore"));
        Assert.Equal(id, original.Find("[role=radiogroup]").GetAttribute("data-awc-radio-group-id"));
        var store = new IdentityStateStore(RenderMode.InteractiveServer);
        await prerender.Renderer.Dispatcher.InvokeAsync(() => before.PersistStateAsync(store, prerender.Renderer));
        Assert.Single(store.Data);

        var after = new ComponentStatePersistenceManager(NullLogger<ComponentStatePersistenceManager>.Instance);
        Services.AddSingleton(after.State);
        var peer = StartServer();
        await after.RestoreStateAsync(store, RestoreContext.InitialValue);
        var active = Render<MdRadioGroup>(p => p.Add(x => x.Name, "stable-choice")
            .Add(x => x.Value, "right").Add(x => x.ChildContent, Children("left", "right"))
            .SetAssignedRenderMode(RenderMode.InteractiveServer));
        active.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        Assert.Equal(id, active.Find("awc-shell").GetAttribute("data-awc-id"));
        Assert.Empty(active.Find("awc-shell").ChildNodes);
        Assert.Equal(id, peer.Calls.Single(call => call.Identifier == "connect").Args[0]);
        Assert.Equal("right", Snapshots(peer).Single().Presentation.GetProperty("selected").GetString());
    }

    [Fact]
    public void GroupPresentationUpdatesStayOnTheOwnedHostAndPreserveBooleanInert()
    {
        var peer = StartServer();
        var group = Render<MdRadioGroup>(p => p.Add(x => x.Name, "choice")
            .Add(x => x.AdditionalAttributes, new Dictionary<string, object> { ["aria-label"] = "Choices", ["inert"] = true })
            .Add(x => x.ChildContent, Children("a")));
        group.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        var first = Assert.IsType<JsonElement>(peer.Calls.Last(call => call.Identifier == "present").Args[0]);
        Assert.Equal("", first.GetProperty("inert").GetString());
        Assert.Equal("Choices", first.GetProperty("aria-label").GetString());
        group.Render(p => p.Add(x => x.AdditionalAttributes, new Dictionary<string, object> { ["aria-label"] = "Updated" }));
        group.WaitForAssertion(() =>
        {
            var latest = Assert.IsType<JsonElement>(peer.Calls.Last(call => call.Identifier == "present").Args[0]);
            Assert.False(latest.TryGetProperty("inert", out _));
            Assert.Equal("Updated", latest.GetProperty("aria-label").GetString());
        });
        Assert.Single(peer.Calls, call => call.Identifier == "connect");
    }

    [Fact]
    public async Task RebindResetAndKeyReuseRejectOldCommands()
    {
        var peer = StartServer();
        var changes = new List<string?>();
        var callbacks = new List<string>();
        var writer = new Choice();
        var nextWriter = new Choice();
        Expression<Func<string?>> original = () => writer.Value;
        Expression<Func<string?>> replacement = () => nextWriter.Value;
        var group = Render<MdRadioGroup>(p => p
            .Add(x => x.Name, "choice").Add(x => x.ValueExpression, original)
            .Add(x => x.ValueChanged, changes.Add).Add(x => x.ChildContent, Children(callbacks, "a", "b")));
        group.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        var first = Snapshots(peer).Single();
        await Receive(peer, Pick(first, "b", 1));
        Assert.Equal(new[] { "b" }, changes);
        Assert.Equal(new[] { "b" }, callbacks);

        group.Render(p => p.Add(x => x.Value, "b"));
        Assert.Single(Snapshots(peer)); // Model echo acknowledges the winner without revising the snapshot.
        group.Render(p => p.Add(x => x.ValueExpression, replacement));
        group.WaitForAssertion(() => Assert.True(Snapshots(peer).Last().Generation > first.Generation));
        await Receive(peer, Pick(first, "a", 2));
        Assert.Single(changes);

        var rebound = Snapshots(peer).Last();
        await group.Instance.ResetAsync("a");
        await Receive(peer, Pick(rebound, "b", 3));
        Assert.Equal(new[] { "b", "a" }, changes);
        var beforeReuse = Snapshots(peer).Last();
        group.Render(p => p.Add(x => x.ChildContent, Children(callbacks, "b")));
        group.WaitForAssertion(() => Assert.Single(Snapshots(peer).Last().Children!));
        group.Render(p => p.Add(x => x.ChildContent, Children(callbacks, "b", "a")));
        group.WaitForAssertion(() => Assert.Equal(2, Snapshots(peer).Last().Children!.Count));
        var afterReuse = Snapshots(peer).Last();
        Assert.Null(afterReuse.Presentation.GetProperty("selected").GetString());
        Assert.NotEqual(Instance(beforeReuse, "a"), Instance(afterReuse, "a"));
        await Receive(peer, Pick(beforeReuse, "a", 4));
        Assert.Equal(new[] { "b", "a" }, changes);
        await Receive(peer, Pick(afterReuse, "a", 5));
        Assert.Equal(new[] { "b", "a", "a" }, changes);

        var current = Snapshots(peer).Last();
        await Receive(peer, new CommandMessage("radioReset", JsonSerializer.SerializeToElement(new
        {
            generation = current.Generation, revision = current.Revision, sequence = 6,
        })));
        Assert.Equal(new string?[] { "b", "a", "a", null }, changes);
        Assert.Equal(new[] { "b", "a" }, callbacks);
    }

    [Fact]
    public async Task RebindingBeforePublicationFencesOutstandingCallbacksAndOldInput()
    {
        var gate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var started = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var callbacks = 0;
        var writes = new List<string?>();
        await using var session = new RadioPreviewSession("MdRadioGroup", new RecordingDiagnostics(), work => work(), async key =>
        {
            writes.Add(key);
            started.TrySetResult();
            await gate.Task;
        });
        var peer = new RecordingModule();
        var id = new string('a', 32);
        var member = new RadioRegistration("a", id, JsonSerializer.SerializeToElement(new
        {
            instance = id, value = "same", disabled = false, softDisabled = false,
        }), () => true, (_, _) =>
        {
            callbacks++;
            return Task.CompletedTask;
        });
        session.ReceiveParameter(null, rebound: false);
        await session.PublishAsync("choice", [member]);
        await session.ConnectAsync(peer, id, "Production", id);
        var first = Snapshots(peer).Single();

        var admitted = Receive(peer, Pick(first, "a", 1));
        await started.Task;
        var cut = new SubmitWatermark(first.Generation, first.Revision, 1);
        var early = await Receive(peer, new SubmitRequestedMessage("early", After: cut));
        Assert.Equal(SubmitDecision.Hold, Assert.IsType<SubmitDecisionMessage>(early).Decision);
        session.ReceiveParameter(null, rebound: true);
        await Receive(peer, Pick(first, "a", 2)); // The new snapshot has not been published yet.
        gate.SetResult();
        await admitted;
        Assert.Equal(new[] { "a" }, writes);
        Assert.Equal(0, callbacks);
        var stale = await Receive(peer, new SubmitRequestedMessage("stale", After: cut));
        Assert.Equal(SubmitDecision.Hold, Assert.IsType<SubmitDecisionMessage>(stale).Decision);
    }

    [Fact]
    public async Task ResetUpdatesTheCallerOnceAndDoesNotReplayASelectionOnSubmit()
    {
        var peer = StartServer();
        var model = new Choice { Value = "a" };
        var changes = new List<string?>();
        var callbacks = new List<string>();
        var group = Render<MdRadioGroup>(p => p.Add(x => x.Name, "choices")
            .Add(x => x.Value, model.Value)
            .Add(x => x.ValueChanged, value => { model.Value = value; changes.Add(value); })
            .Add(x => x.ChildContent, Children(callbacks, "a", "b")));
        group.WaitForAssertion(() => Assert.Single(Snapshots(peer)));

        await group.Instance.ResetAsync("b");
        var reset = Snapshots(peer).Last();
        Assert.Equal("b", model.Value);
        Assert.Equal("b", group.Instance.Value);
        await group.Instance.ResetAsync("b");
        Assert.Equal(new[] { "b" }, changes);
        Assert.Empty(callbacks);
        Assert.True(Snapshots(peer).Last().Generation > reset.Generation);

        var snapshot = Snapshots(peer).Last();
        await Receive(peer, Pick(snapshot, "a", 1));
        var after = new SubmitWatermark(snapshot.Generation, snapshot.Revision, 1);
        var reply = await Receive(peer, new SubmitRequestedMessage("save", After: after));
        Assert.Equal(SubmitDecision.Release, Assert.IsType<SubmitDecisionMessage>(reply).Decision);
        Assert.Equal(new[] { "b", "a" }, changes);
        Assert.Equal(new[] { "a" }, callbacks);
    }

    [Fact]
    public void OutsideTheGroupRadioRendersOnlyItsOwnShell()
    {
        var peer = StartServer();
        var radio = Render<MdRadio>(p => p.Add(x => x.Name, "standalone").Add(x => x.Value, true));
        Assert.Single(radio.FindAll("awc-shell[data-awc-kind=awc-radio]"));
        Assert.Empty(radio.FindAll("awc-radio"));
        radio.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        Assert.Equal("radio", Snapshots(peer).Single().Presentation.GetProperty("selected").GetString());
        Assert.DoesNotContain(peer.Calls, call => call.Identifier == "createRadioGroup");
    }

    [Fact]
    public void RejectsIndirectAndDuplicateDeclarations()
    {
        StartServer();
        var indirect = Assert.Throws<InvalidOperationException>(() => Render<MdRadioGroup>(p => p.Add(x => x.Name, "choice")
            .Add(x => x.ChildContent, builder =>
            {
                builder.OpenElement(0, "span");
                builder.AddContent(1, Children("a"));
                builder.CloseElement();
            })));
        Assert.Contains("direct MdRadio", indirect.Message);

        var duplicate = Assert.Throws<InvalidOperationException>(() => Render<MdRadioGroup>(p => p.Add(x => x.Name, "duplicate")
            .Add(x => x.ChildContent, builder =>
            {
                builder.OpenComponent<MdRadio>(0);
                builder.AddComponentParameter(1, nameof(MdRadio.Key), "same");
                builder.CloseComponent();
                builder.OpenComponent<MdRadio>(2);
                builder.AddComponentParameter(3, nameof(MdRadio.Key), "same");
                builder.CloseComponent();
            })));
        Assert.Contains("unique Key", duplicate.Message);
    }

    private static RenderFragment Children(params string[] keys) => Children([], keys);

    private static RenderFragment Children(List<string> callbacks, params string[] keys) => builder =>
    {
        foreach (var key in keys)
        {
            builder.OpenComponent<MdRadio>(0);
            builder.SetKey(key);
            builder.AddComponentParameter(1, nameof(MdRadio.Key), key);
            builder.AddComponentParameter(2, nameof(MdRadio.SubmissionValue), "same");
            builder.AddComponentParameter(3, nameof(MdRadio.OnMdChange),
                EventCallback.Factory.Create<MdRadioChangeEventArgs>(callbacks, _ => callbacks.Add(key)));
            builder.CloseComponent();
        }
    };

    private RecordingModule StartServer()
    {
        var module = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(new GroupModule(module)));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        return module;
    }

    private static CommandMessage Pick(SnapshotMessage state, string key, long sequence) =>
        new("mdChange", JsonSerializer.SerializeToElement(new
        {
            generation = state.Generation, revision = state.Revision, sequence, instance = Instance(state, key),
        }), key);

    private static string Instance(SnapshotMessage state, string key) =>
        state.Children!.Single(child => child.Key == key).Data.GetProperty("instance").GetString()!;

    private static async Task<ToScriptMessage?> Receive(RecordingModule peer, ToDotNetMessage message)
    {
        var reference = Assert.IsType<DotNetObjectReference<JsControlChannel>>(
            peer.Calls.Single(call => call.Identifier == "connect").Args[2]);
        var reply = await reference.Value.ReceiveAsync(ProtocolCodec.Serialize(message));
        if (reply is null) return null;
        Assert.True(ProtocolCodec.TryParseToScript(reply, out var parsed));
        return parsed;
    }

    private static SnapshotMessage[] Snapshots(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive")
        .Select(call =>
        {
            Assert.True(ProtocolCodec.TryParseToScript(Assert.IsType<JsonElement>(call.Args[2]).GetRawText(), out var message));
            return message;
        })
        .OfType<SnapshotMessage>().ToArray();

    private sealed class Choice { public string? Value { get; set; } }

    private sealed class GroupModule(RecordingModule inner) : IJSObjectReference
    {
        public ValueTask<T> InvokeAsync<T>(string identifier, object?[]? args) =>
            InvokeAsync<T>(identifier, CancellationToken.None, args);

        public ValueTask<T> InvokeAsync<T>(string identifier, CancellationToken token, object?[]? args) =>
            identifier == "createRadioGroup" ? ValueTask.FromResult((T)(object)inner) : inner.InvokeAsync<T>(identifier, token, args);

        public ValueTask<IJSObjectReference> InvokeConstructorAsync(string identifier, object?[]? args) => throw new NotSupportedException();
        public ValueTask<IJSObjectReference> InvokeConstructorAsync(string identifier, CancellationToken token, object?[]? args) => throw new NotSupportedException();
        public ValueTask<T> GetValueAsync<T>(string identifier, object?[]? args) => throw new NotSupportedException();
        public ValueTask<T> GetValueAsync<T>(string identifier, CancellationToken token, object?[]? args) => throw new NotSupportedException();
        public ValueTask SetValueAsync(string identifier, object?[]? args) => throw new NotSupportedException();
        public ValueTask SetValueAsync(string identifier, CancellationToken token, object?[]? args) => throw new NotSupportedException();
        public ValueTask DisposeAsync() => ValueTask.CompletedTask;
    }
}
