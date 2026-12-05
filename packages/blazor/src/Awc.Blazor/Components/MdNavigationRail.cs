using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.AspNetCore.Components.Routing;

namespace Awc.Blazor.Components;

/// <remarks>Standard and expanded vertical rails are supported in Interactive Server.</remarks>
public sealed partial class MdNavigationRail : IAsyncDisposable
{
    private readonly OrderedChildCollector<NavigationRailTabData> _tabs;
    private SnapshotActionChannel? _adapter;
    private string? _selectedTab;
    private bool _renderQueued;
    private bool _subscribed;
    private bool _disposed;

    /// <summary>Creates a navigation rail with its own destination registrations.</summary>
    public MdNavigationRail() => _tabs = new(RegistrationsChanged);

    [Inject] private IServiceProvider Services { get; set; } = default!;
    [Inject] private NavigationManager Navigation { get; set; } = default!;

    /// <summary>Direct MdNavigationRailTab declarations in display order.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <inheritdoc />
    protected override void OnInitialized()
    {
        if (RendererInfo is { IsInteractive: true, Name: "Server" })
        {
            Navigation.LocationChanged += LocationChanged;
            _subscribed = true;
        }
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (_subscribed && ControlIdentity.Interactive)
        {
            _adapter ??= new SnapshotActionChannel(this, Services, BuildPresentation, DispatchTabChange,
                DispatchExceptionAsync, StateHasChanged, buildChildren: BuildChildren);
        }

        RenderShell(builder, _adapter?.AttachId);
        if (_adapter is not null || !RendererInfo.IsInteractive)
        {
            builder.AddContent(1, _tabs.RenderChildren<MdNavigationRailTab>(ChildContent, static tab => tab, () => _catalogRegistrationPass?.TrySetResult(), directOnly: true));
        }
    }

    /// <inheritdoc />
    protected override Task OnAfterRenderAsync(bool firstRender) =>
        _adapter?.AfterRenderAsync(firstRender) ?? Task.CompletedTask;

    /// <inheritdoc />
    public ValueTask DisposeAsync()
    {
        if (_disposed)
        {
            return ValueTask.CompletedTask;
        }

        _disposed = true;
        if (_subscribed)
        {
            Navigation.LocationChanged -= LocationChanged;
        }

        Dispose();
        return _adapter?.DisposeAsync() ?? ValueTask.CompletedTask;
    }

    private void RegistrationsChanged()
    {
        CatalogChanged();
        // Static catalog updates have their own tracked content refresh. Re-rendering the
        // declarations here would keep registering fresh records and prevent quiescence.
        if (_disposed || _adapter is null || _renderQueued)
        {
            return;
        }

        _renderQueued = true;
        _ = InvokeAsync(async () =>
        {
            await Task.Yield(); // Publish the completed collection pass.
            _renderQueued = false;
            if (!_disposed)
            {
                StateHasChanged();
            }
        });
    }

    private void LocationChanged(object? sender, LocationChangedEventArgs args) =>
        _ = InvokeAsync(() =>
        {
            if (!_disposed)
            {
                _selectedTab = null;
                StateHasChanged();
            }
        });

    private IReadOnlyList<ChildEntry> BuildChildren()
    {
        var tabs = _tabs.DeclaredChildren;
        var keys = new HashSet<string>(StringComparer.Ordinal);
        foreach (var tab in tabs)
        {
            if (string.IsNullOrEmpty(tab.Value) || !ProtocolValidator.IsWellFormed(tab.Value) || !keys.Add(tab.Value))
            {
                throw new InvalidOperationException("Each MdNavigationRailTab must have a nonempty, well-formed, unique Value.");
            }

            if (string.IsNullOrWhiteSpace(tab.Label))
            {
                throw new InvalidOperationException("Each MdNavigationRailTab must have a nonblank Label.");
            }
        }

        var app = new Uri(Navigation.BaseUri);
        var current = new Uri(Navigation.Uri);
        var active = tabs.FirstOrDefault(tab => !tab.Disabled && tab.Href.Length == 0 && tab.Value == _selectedTab);
        if (active is null)
        {
            var best = -1;
            foreach (var tab in tabs)
            {
                if (tab.Disabled || (tab.Target.Length > 0 && !tab.Target.Equals("_self", StringComparison.OrdinalIgnoreCase)))
                {
                    continue;
                }

                var score = MatchRoute(app, current, tab.Href);
                if (score <= best) continue;
                active = tab;
                best = score;
            }
        }

        return tabs.Select(tab => tab.ToSnapshotChild(ReferenceEquals(active, tab))).ToArray();
    }

    private static int MatchRoute(Uri app, Uri current, string href)
    {
        if (href.Length == 0 || href[0] == '#' || !Uri.TryCreate(app, href, out var destination) ||
            destination.Scheme != app.Scheme || !destination.Authority.Equals(app.Authority, StringComparison.OrdinalIgnoreCase) ||
            destination.UserInfo.Length != 0)
        {
            return -1;
        }

        var path = destination.AbsolutePath.TrimEnd('/');
        var basePath = app.AbsolutePath.TrimEnd('/');
        if ((path != basePath && !path.StartsWith(basePath + "/", StringComparison.Ordinal)) ||
            !path.Equals(current.AbsolutePath.TrimEnd('/'), StringComparison.Ordinal) ||
            (destination.Query.Length > 0 && destination.Query != current.Query) ||
            (destination.Fragment.Length > 0 && destination.Fragment != current.Fragment))
        {
            return -1;
        }

        return (destination.Query.Length > 0 ? 1 : 0) + (destination.Fragment.Length > 0 ? 1 : 0);
    }

    private Task DispatchTabChange(CommandMessage message) => InvokeAsync(async () =>
    {
        if (_disposed || message.Name != "mdTabChange" || message.ChildKey is not { } key ||
            message.Payload.ValueKind != JsonValueKind.Object ||
            !message.Payload.TryGetProperty("detail", out var detail) || detail.ValueKind != JsonValueKind.Object ||
            !detail.TryGetProperty("index", out var indexElement) || indexElement.ValueKind != JsonValueKind.Number ||
            !indexElement.TryGetInt32(out var index))
        {
            return;
        }

        var tabs = _tabs.DeclaredChildren;
        // An older event still identifies its tab by key after a structure update.
        var tab = tabs.FirstOrDefault(candidate => candidate.Value == key);
        if (index < 0 || tab is null || tab.Disabled)
        {
            return;
        }

        if (tab.Href.Length == 0)
        {
            _selectedTab = tab.Value;
            StateHasChanged();
        }

        await OnMdTabChange.InvokeAsync(new() { Index = index, Value = key });
    });

    private JsonElement BuildPresentation() =>
        SnapshotActionChannel.CreatePresentation(AdditionalAttributes, false, null,
            WritePresentationProperties, WritePresentationSlots);

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);
}
