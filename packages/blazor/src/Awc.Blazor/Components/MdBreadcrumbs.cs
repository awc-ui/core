using System.Globalization;
using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>Interactive Server shell. Core treats the final crumb as the current page.</remarks>
public sealed partial class MdBreadcrumbs : IAsyncDisposable
{
    private readonly OrderedChildCollector<BreadcrumbItemRegistration> _collector;
    private SnapshotActionChannel? _adapter;
    private Dictionary<string, BreadcrumbItemRegistration> _crumbs = new(StringComparer.Ordinal);
    private string? _currentKey;
    private bool _reportedBothSources;
    private int _reportedDuplicateKeys;
    private bool _publishQueued;
    private bool _disposed;

    /// <summary>Creates a trail with its own item registration scope.</summary>
    public MdBreadcrumbs() => _collector = new(ItemsChanged);

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>The keyed crumbs in display order. Use this collection to reorder retained crumbs.</summary>
    [Parameter] public IReadOnlyList<MdBreadcrumbItemData>? Items { get; set; }

    /// <summary>Direct <see cref="MdBreadcrumbItem"/> declarations for the trail.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <summary>Receives a keyed link activation. Browser navigation is decided synchronously.</summary>
    [Parameter] public EventCallback<MdBreadcrumbItemSelectEventArgs> OnItemSelect { get; set; }

    private bool IsInteractiveServer => RendererInfo.IsInteractive && RendererInfo.Name == "Server";

    /// <inheritdoc />
    protected override void OnParametersSet() => PrepareCatalogParameters();

    private void PrepareCatalogParameters()
    {
        if (RendererInfo.IsInteractive && !IsInteractiveServer)
        {
            throw new InvalidOperationException("MdBreadcrumbs requires an active Interactive Server renderer.");
        }

        if (MaxItems < 0 || ItemsBeforeCollapse < 0 || ItemsAfterCollapse < 1)
        {
            throw new ArgumentException("MaxItems and ItemsBeforeCollapse must be nonnegative and ItemsAfterCollapse must be at least one.");
        }

        var both = Items is not null && ChildContent is not null;
        if (both && !_reportedBothSources)
        {
            Diagnostics.BreadcrumbsBothItemSources();
        }

        _reportedBothSources = both;
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (IsInteractiveServer)
        {
            _adapter ??= new SnapshotActionChannel(this, Services, BuildPresentation, DispatchCommand,
                DispatchExceptionAsync, StateHasChanged, buildChildren: CollectItems);
        }

        RenderShell(builder, _adapter?.AttachId);
        if ((IsInteractiveServer || !RendererInfo.IsInteractive) && Items is null)
        {
            builder.AddContent(10, _collector.RenderChildren<MdBreadcrumbItem>(ChildContent, static child => child, () => _catalogRegistrationPass?.TrySetResult(), directOnly: true));
        }
    }

    /// <inheritdoc />
    protected override Task OnAfterRenderAsync(bool firstRender) =>
        _adapter?.AfterRenderAsync(firstRender) ?? Task.CompletedTask;

    /// <inheritdoc />
    public ValueTask DisposeAsync()
    {
        _disposed = true;
        Dispose();
        return _adapter?.DisposeAsync() ?? ValueTask.CompletedTask;
    }

    private JsonElement BuildPresentation() => SnapshotActionChannel.CreatePresentation(AdditionalAttributes,
        false, null, WritePresentationProperties, WritePresentationSlots);

    private void ItemsChanged()
    {
        CatalogChanged();
        if (_disposed || _adapter is null || _publishQueued)
        {
            return;
        }

        _publishQueued = true;
        _ = InvokeAsync(async () =>
        {
            await Task.Yield();
            _publishQueued = false;
            if (!_disposed && _adapter is { } adapter)
            {
                try
                {
                    await adapter.AfterRenderAsync(firstRender: false);
                }
                catch (Exception error)
                {
                    await DispatchExceptionAsync(error);
                }
            }
        });
    }

    private IReadOnlyList<ChildEntry> CollectItems()
    {
        var crumbs = new Dictionary<string, BreadcrumbItemRegistration>(StringComparer.Ordinal);
        var children = new List<ChildEntry>();
        var ordinal = 0;
        var duplicates = 0;
        var declarations = Items is { } items
            ? items.Select(item => new BreadcrumbItemRegistration(item, default))
            : _collector.DeclaredChildren;
        foreach (var registration in declarations)
        {
            var item = registration.Data ?? throw new ArgumentException("Breadcrumbs cannot contain null items.", nameof(Items));
            var index = ordinal++;
            if (string.IsNullOrEmpty(item.Key) && Items is null)
            {
                item = item with { Key = "position:" + index.ToString(CultureInfo.InvariantCulture) };
            }

            if (string.IsNullOrEmpty(item.Key) || !ProtocolValidator.IsWellFormed(item.Key) ||
                string.IsNullOrWhiteSpace(item.Label) || item.Density is < -4 or > 0)
            {
                throw new ArgumentException("Breadcrumbs require a well-formed key, a label, and density from -4 through 0.");
            }

            if (!crumbs.TryAdd(item.Key, registration))
            {
                duplicates++;
                continue;
            }

            children.Add(MdBreadcrumbItem.SnapshotCrumb(item));
        }

        if (duplicates > 0 && duplicates != _reportedDuplicateKeys)
        {
            Diagnostics.BreadcrumbsDuplicateItemKeys(duplicates);
        }

        if (_collector.TakeIncompleteRegistrations() is > 0 and var incomplete && Items is null)
        {
            Diagnostics.BreadcrumbsIncompleteItemPass(incomplete);
        }

        _reportedDuplicateKeys = duplicates;
        _crumbs = crumbs;
        _currentKey = children.Count == 0 ? null : children[^1].Key;
        return children;
    }

    private Task DispatchCommand(CommandMessage message)
    {
        if (_disposed || message.Payload.ValueKind != JsonValueKind.Object ||
            !message.Payload.TryGetProperty("detail", out var detail) || detail.ValueKind != JsonValueKind.Object)
        {
            return Task.CompletedTask;
        }

        if (message.Name == "mdExpand" && message.ChildKey is null &&
            detail.TryGetProperty("expanded", out var expanded) && expanded.ValueKind is JsonValueKind.True or JsonValueKind.False &&
            detail.TryGetProperty("itemCount", out var count) && count.ValueKind == JsonValueKind.Number &&
            count.TryGetInt32(out var itemCount) && itemCount >= 0)
        {
            return OnMdExpand.InvokeAsync(new() { Expanded = expanded.GetBoolean(), ItemCount = itemCount });
        }

        if (message.Name == "mdSelect" && message.ChildKey is { } key && key != _currentKey &&
            _crumbs.TryGetValue(key, out var item) && !item.Data.Disabled && !string.IsNullOrWhiteSpace(item.Data.Href))
        {
            var args = new MdBreadcrumbItemSelectEventArgs { Key = key, Label = item.Data.Label, Href = item.Data.Href };
            return Task.WhenAll(item.Select.InvokeAsync(args), OnItemSelect.InvokeAsync(args));
        }

        return Task.CompletedTask;
    }
}
