using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.AspNetCore.Components.Routing;

namespace Awc.Blazor.Components;


/// <remarks>Interactive Server only. Href destinations derive their selection from the current route.</remarks>
public sealed partial class MdNavigationBar : IAsyncDisposable
{
    private readonly OrderedChildCollector<MdNavigationTab> _tabs;
    private SnapshotActionChannel? _adapter;
    private bool _publishQueued;
    private bool _disposed;

    /// <summary>Creates a navigation bar with its own destination registrations.</summary>
    public MdNavigationBar() => _tabs = new(TabsChanged);

    [Inject] private NavigationManager Navigation { get; set; } = default!;
    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>Direct keyed navigation tab declarations in display order.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <summary>Use native navigation for every href in the bar.</summary>
    [Parameter] public bool DisableEnhancedNavigation { get; set; }

    private bool IsServer => RendererInfo is { IsInteractive: true, Name: "Server" };

    /// <inheritdoc />
    protected override void OnInitialized()
    {
        if (IsServer) Navigation.LocationChanged += LocationChanged;
    }

    /// <inheritdoc />
    protected override void OnParametersSet() => PrepareCatalogParameters();

    private void PrepareCatalogParameters()
    {
        if (RendererInfo.IsInteractive && !IsServer)
            throw new InvalidOperationException("MdNavigationBar requires Interactive Server.");
        if (Density is < -4 or > 0) throw new ArgumentOutOfRangeException(nameof(Density));
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (RendererInfo.IsInteractive && !IsServer) return;

        if (IsServer) _adapter ??= new SnapshotActionChannel(this, Services, BuildPresentation, DispatchCommand,
            DispatchExceptionAsync, StateHasChanged, buildChildren: BuildChildren);
        RenderShell(builder, _adapter?.AttachId);
        builder.AddContent(10, _tabs.RenderChildren<MdNavigationTab>(ChildContent, static tab => tab, () => _catalogRegistrationPass?.TrySetResult(), directOnly: true));
    }

    /// <inheritdoc />
    protected override Task OnAfterRenderAsync(bool firstRender) =>
        _adapter?.AfterRenderAsync(firstRender) ?? Task.CompletedTask;

    private void LocationChanged(object? sender, LocationChangedEventArgs args) => TabsChanged();

    private void TabsChanged()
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

        // Include the route in the snapshot so programmatic router changes refresh selection.
        attributes["data-awc-navigation-location"] = Navigation.Uri;
        if (DisableEnhancedNavigation) attributes["data-enhance-nav"] = "false";
        return SnapshotActionChannel.CreatePresentation(attributes, false, DisableEnhancedNavigation,
            WritePresentationProperties, WritePresentationSlots);
    }

    private IReadOnlyList<ChildEntry> BuildChildren()
    {
        var tabs = _tabs.DeclaredChildren;
        var keys = new HashSet<string>(StringComparer.Ordinal);
        var ids = new HashSet<string>(StringComparer.Ordinal);
        foreach (var tab in tabs)
        {
            if (!keys.Add(tab.Key)) throw new InvalidOperationException("MdNavigationTab keys must be unique within the bar.");
            if (tab.Id is { } id && !ids.Add(id)) throw new InvalidOperationException("MdNavigationTab ids must be unique within the bar.");
        }
        return [.. tabs.Select(tab => tab.ToChild())];
    }

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);

    private Task DispatchCommand(CommandMessage message) => InvokeAsync(() =>
    {
        if (_disposed || message.Payload.ValueKind != JsonValueKind.Object ||
            !message.Payload.TryGetProperty("detail", out var detail) || detail.ValueKind != JsonValueKind.Object ||
            !TryIndex(detail, "index", out var index)) return Task.CompletedTask;

        var tabs = _tabs.DeclaredChildren;
        if (message.Name == "mdChange" && message.ChildKey is null && index >= -1 && index < tabs.Count &&
            TryIndex(detail, "previousIndex", out var previousIndex))
        {
            return OnMdChange.InvokeAsync(new() { Index = index, PreviousIndex = previousIndex });
        }

        if (message.Name == "mdTabClick" && message.ChildKey is { } key &&
            message.Payload.TryGetProperty("instance", out var instance) && instance.ValueKind == JsonValueKind.String &&
            index >= 0 && index < tabs.Count && tabs[index] is { } tab && tab.Key == key &&
            tab.Instance == instance.GetString())
        {
            return tab.OnMdTabClick.InvokeAsync(new() { Index = index });
        }

        return Task.CompletedTask;
    });

    private static bool TryIndex(JsonElement value, string name, out int index)
    {
        index = 0;
        return value.TryGetProperty(name, out var item) && item.ValueKind == JsonValueKind.Number &&
            item.TryGetInt32(out index);
    }

    /// <inheritdoc />
    public async ValueTask DisposeAsync()
    {
        if (_disposed) return;
        _disposed = true;
        Navigation.LocationChanged -= LocationChanged;
        Dispose();
        if (_adapter is { } adapter) await adapter.DisposeAsync();
    }
}
