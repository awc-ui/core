using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>Interactive Server only. Core owns the native menu and the shared overlay owns exit completion.</remarks>
public sealed partial class MdMenu : IAsyncDisposable
{
    private readonly OrderedChildCollector<IMenuRegistration> _children;
    private SnapshotActionChannel? _adapter;
    private bool _publishQueued;
    private bool _disposed;

    /// <summary>Creates a menu with a typed collection.</summary>
    public MdMenu() => _children = new(SchedulePublish);

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>Direct keyed menu items, item groups, and submenu declarations.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <summary>Rejects native dismissal synchronously using the current browser snapshot.</summary>
    [Parameter] public bool CancelDismiss { get; set; }

    private bool IsServer => RendererInfo is { IsInteractive: true, Name: "Server" };

    /// <inheritdoc />
    protected override void OnParametersSet() => PrepareCatalogParameters();

    private void PrepareCatalogParameters()
    {
        if (RendererInfo.IsInteractive && !IsServer)
            throw new InvalidOperationException("MdMenu requires Interactive Server.");
        if (Density is < -4 or > 0) throw new ArgumentOutOfRangeException(nameof(Density));
        if (IsServer && string.IsNullOrWhiteSpace(Anchor))
            throw new InvalidOperationException("MdMenu requires the HTML id of its trigger in Anchor.");
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (RendererInfo.IsInteractive && !IsServer) return;

        if (IsServer) _adapter ??= new SnapshotActionChannel(this, Services, BuildPresentation, DispatchCommand,
            DispatchExceptionAsync, StateHasChanged, buildChildren: () => MenuRegistration.Layout(_children.DeclaredChildren));
        RenderShell(builder, _adapter?.AttachId);
        builder.OpenComponent<CascadingValue<MdMenu>>(10);
        builder.AddComponentParameter(11, nameof(CascadingValue<MdMenu>.Value), this);
        builder.AddComponentParameter(12, nameof(CascadingValue<MdMenu>.IsFixed), true);
        builder.AddComponentParameter(13, nameof(CascadingValue<MdMenu>.ChildContent),
            _children.RenderChildren<IMenuRegistration>(ChildContent, static child => child, () => _catalogRegistrationPass?.TrySetResult(), directOnly: true));
        builder.CloseComponent();
    }

    /// <inheritdoc />
    protected override Task OnAfterRenderAsync(bool firstRender) =>
        _adapter?.AfterRenderAsync(firstRender) ?? Task.CompletedTask;

    internal void SchedulePublish()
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

    private JsonElement BuildPresentation()
    {
        var attributes = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
        if (AdditionalAttributes is not null)
        {
            foreach (var (name, value) in AdditionalAttributes) attributes[name] = value;
        }
        attributes["awc-menu-cancel-dismiss"] = CancelDismiss ? "true" : "false";
        return SnapshotActionChannel.CreatePresentation(attributes, false, null,
            WritePresentationProperties, WritePresentationSlots);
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

        if (message.Name != "mdClick" || message.Payload.ValueKind != JsonValueKind.Object ||
            !message.Payload.TryGetProperty("instance", out var instance) || instance.ValueKind != JsonValueKind.String ||
            !message.Payload.TryGetProperty("selected", out var selected) || selected.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
            return Task.CompletedTask;

        var item = Find(_children.DeclaredChildren, message.ChildKey);
        return item is not null && item.Instance == instance.GetString()
            ? item.ActivateAsync(selected.GetBoolean()) : Task.CompletedTask;
    });

    private static IMenuRegistration? Find(IEnumerable<IMenuRegistration> children, string key)
    {
        foreach (var child in children)
        {
            if (child.Key == key) return child;
            if (Find(child.Children, key) is { } nested) return nested;
        }
        return null;
    }

    /// <inheritdoc />
    public async ValueTask DisposeAsync()
    {
        if (_disposed) return;
        _disposed = true;
        Dispose();
        if (_adapter is { } adapter) await adapter.DisposeAsync();
    }
}
