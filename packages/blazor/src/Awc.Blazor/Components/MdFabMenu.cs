using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>Shell support is limited to Interactive Server.</remarks>
public sealed partial class MdFabMenu : IAsyncDisposable
{
    private readonly OrderedChildCollector<FabMenuItemRegistration> _children;
    private readonly ControlMethodExchange _methods = new("MdFabMenu");
    private SnapshotActionChannel? _adapter;
    private bool _publishQueued;
    private bool _disposed;

    /// <summary>Creates a menu with a typed collection.</summary>
    public MdFabMenu() => _children = new(SchedulePublish);

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>Direct MdFabMenuItem declarations in navigation order.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <summary>Vetoes trigger, Escape, Tab-out, and outside dismissal in the current browser snapshot.</summary>
    [Parameter] public bool CancelDismiss { get; set; }

    private bool IsServer => RendererInfo is { IsInteractive: true, Name: "Server" };

    /// <inheritdoc />
    protected override void OnParametersSet() => PrepareCatalogParameters();

    private void PrepareCatalogParameters()
    {
        if (RendererInfo.IsInteractive && !IsServer)
            throw new InvalidOperationException("MdFabMenu requires Interactive Server.");
        if (IsServer && string.IsNullOrWhiteSpace(Anchor))
            throw new InvalidOperationException("MdFabMenu needs the HTML id of its FAB trigger in Anchor.");
        if (Density is < -4 or > 0) throw new ArgumentOutOfRangeException(nameof(Density));
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (RendererInfo.IsInteractive && !IsServer) return;

        if (IsServer) _adapter ??= new SnapshotActionChannel(this, Services, BuildPresentation, DispatchCommand,
            DispatchExceptionAsync, StateHasChanged, buildChildren: BuildChildren, methods: _methods);
        RenderShell(builder, _adapter?.AttachId);
        builder.AddContent(10, _children.RenderChildren<MdFabMenuItem>(ChildContent, static child => child, () => _catalogRegistrationPass?.TrySetResult(), directOnly: true));
    }

    /// <inheritdoc />
    protected override Task OnAfterRenderAsync(bool firstRender) =>
        _adapter?.AfterRenderAsync(firstRender) ?? Task.CompletedTask;

    /// <summary>Opens the attached menu for its current anchor. Returns whether the request opened it.</summary>
    public Task<bool> ShowAsync(CancellationToken cancellationToken = default) =>
        CallAsync("show", cancellationToken);

    /// <summary>Requests closure. OnMdClose reports when Core finishes its exit.</summary>
    public Task<bool> CloseAsync(CancellationToken cancellationToken = default) =>
        CallAsync("close", cancellationToken);

    private Task<bool> CallAsync(string name, CancellationToken cancellationToken)
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        return (_adapter ?? throw new InvalidOperationException("The FAB menu has not rendered."))
            .CallBooleanMethodAsync(name, Anchor, cancellationToken);
    }

    private void SchedulePublish()
    {
        CatalogChanged();
        if (_disposed || _adapter is null || _publishQueued) return;
        _publishQueued = true;
        _ = InvokeAsync(async () =>
        {
            await Task.Yield();
            _publishQueued = false;
            try
            {
                if (!_disposed && _adapter is { } adapter) await adapter.AfterRenderAsync(firstRender: false);
            }
            catch (Exception exception)
            {
                await DispatchExceptionAsync(exception);
            }
        });
    }

    private IReadOnlyList<ChildEntry> BuildChildren()
    {
        var keys = new HashSet<string>(StringComparer.Ordinal);
        return [.. _children.DeclaredChildren.Select(item =>
        {
            if (string.IsNullOrWhiteSpace(item.Key) || !ProtocolValidator.IsWellFormed(item.Key) || !keys.Add(item.Key))
                throw new InvalidOperationException("MdFabMenuItem keys must be nonempty, well-formed, and unique.");
            return new ChildEntry(item.Key, JsonSerializer.SerializeToElement(item.Projection,
                FabMenuItemJsonContext.Default.FabMenuItemProjection));
        })];
    }

    private JsonElement BuildPresentation()
    {
        var attributes = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
        if (AdditionalAttributes is not null)
        {
            foreach (var (name, value) in AdditionalAttributes) attributes[name] = value;
        }

        attributes["awc-fab-menu-cancel-dismiss"] = CancelDismiss ? "true" : "false";
        return SnapshotActionChannel.CreatePresentation(attributes, false, null, WritePresentationProperties,
            WritePresentationSlots);
    }

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);

    private Task DispatchCommand(CommandMessage message) => InvokeAsync(() =>
    {
        if (_disposed) return Task.CompletedTask;
        if (message.ChildKey is null)
        {
            return message.Name switch
            {
                "mdOpen" => OnMdOpen.InvokeAsync(),
                "mdClose" => OnMdClose.InvokeAsync(),
                _ => Task.CompletedTask,
            };
        }

        if (message.Name != "mdClick" || message.Payload.ValueKind != JsonValueKind.Object
            || !message.Payload.TryGetProperty("instance", out var instance) || instance.ValueKind != JsonValueKind.String)
            return Task.CompletedTask;

        var item = _children.DeclaredChildren.FirstOrDefault(candidate =>
            candidate.Key == message.ChildKey && candidate.Projection.Instance == instance.GetString());
        return item?.OnClick.InvokeAsync() ?? Task.CompletedTask;
    });

    /// <inheritdoc />
    public async ValueTask DisposeAsync()
    {
        if (_disposed) return;
        _disposed = true;
        Dispose();
        if (_adapter is { } adapter) await adapter.DisposeAsync();
    }
}
