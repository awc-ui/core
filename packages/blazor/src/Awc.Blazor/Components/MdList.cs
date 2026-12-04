using System.Globalization;
using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.AspNetCore.Components.RenderTree;

namespace Awc.Blazor.Components;

/// <remarks>Shell-hosted Interactive Server. Core owns row selection and roving focus.</remarks>
public sealed partial class MdList : IAsyncDisposable
{
    private readonly OrderedChildCollector<ListItemRegistration> _collector;
    private readonly ControlMethodExchange _methods = new("MdList");
    private SnapshotActionChannel? _adapter;
    private readonly HashSet<MdListItem> _razorKeyed = new();
    private Dictionary<string, PublishedRow> _rows = new(StringComparer.Ordinal);
    private bool _reportedBothSources;
    private int _reportedDuplicateKeys;
    private bool _publishQueued;
    private bool _disposed;

    /// <summary>Creates a list with its own registration scope.</summary>
    public MdList() => _collector = new(RowsChanged);

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>Direct <see cref="MdListItem"/> registrations. Use Razor keys or Items when reordering.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <summary>Receives one primary activation from a registered row.</summary>
    [Parameter] public EventCallback<MdListItemClickEventArgs> OnItemClick { get; set; }

    /// <summary>Focuses a current row by key. Returns false if the row is absent or unfocusable.</summary>
    public Task<bool> FocusItemAsync(string key, CancellationToken cancellationToken = default) =>
        CallAsync("focusItem", key, cancellationToken);

    /// <summary>Selects or toggles a current row according to Core's selection mode. Returns false if ineligible.</summary>
    /// <remarks>Programmatic selection follows Core and does not emit a user selection event.</remarks>
    public Task<bool> SelectItemAsync(string key, CancellationToken cancellationToken = default) =>
        CallAsync("selectItem", key, cancellationToken);

    private bool IsInteractiveServer => RendererInfo.IsInteractive && RendererInfo.Name == "Server";

    /// <inheritdoc />
    protected override void OnParametersSet() => PrepareCatalogParameters();

    private void PrepareCatalogParameters()
    {
        if (RendererInfo.IsInteractive && !IsInteractiveServer)
        {
            throw new InvalidOperationException("MdList requires an active Interactive Server renderer.");
        }

        var both = Items is not null && ChildContent is not null;
        if (both && !_reportedBothSources)
        {
            Diagnostics.ListBothItemSources();
        }

        _reportedBothSources = both;
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (IsInteractiveServer)
        {
            _adapter ??= new SnapshotActionChannel(this, Services, BuildPresentation, DispatchCommand,
                DispatchExceptionAsync, StateHasChanged, buildChildren: CollectRows, methods: _methods);
        }

        RenderShell(builder, _adapter?.AttachId);
        if ((IsInteractiveServer || !RendererInfo.IsInteractive) && Items is null)
        {
            builder.AddContent(10, RenderDeclarations(ChildContent));
        }
        else
        {
            _razorKeyed.Clear();
        }
    }

    private RenderFragment RenderDeclarations(RenderFragment? content)
    {
        RenderTreeBuilder? declarations = null;
        return _collector.RenderChildren<MdListItem>(builder =>
        {
            builder.AddContent(0, content);
            declarations = builder;
        }, static child => child, () =>
        {
            _razorKeyed.Clear();
            if (declarations is not null)
            {
                ReadRazorKeys(declarations);
                declarations = null;
            }
            _catalogRegistrationPass?.TrySetResult();
        }, directOnly: true);
    }

#pragma warning disable BL0006 // Inspect the same authored frames the collector reads after Blazor has diffed them.
    private void ReadRazorKeys(RenderTreeBuilder builder)
    {
        var frames = builder.GetFrames();
        foreach (var frame in frames.Array.AsSpan(0, frames.Count))
        {
            if (frame.FrameType == RenderTreeFrameType.Component && frame.ComponentKey is not null &&
                frame.Component is MdListItem item)
            {
                _razorKeyed.Add(item);
            }
        }
    }
#pragma warning restore BL0006

    /// <inheritdoc />
    protected override Task OnAfterRenderAsync(bool firstRender) =>
        _adapter?.AfterRenderAsync(firstRender) ?? Task.CompletedTask;

    /// <inheritdoc />
    public ValueTask DisposeAsync()
    {
        _disposed = true;
        _razorKeyed.Clear();
        _rows.Clear();
        _methods.Close();
        Dispose();
        return _adapter?.DisposeAsync() ?? ValueTask.CompletedTask;
    }

    private async Task<bool> CallAsync(string name, string key, CancellationToken cancellationToken)
    {
        ArgumentException.ThrowIfNullOrEmpty(key);
        var result = false;
        await InvokeAsync(async () =>
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            var adapter = _adapter ?? throw new InvalidOperationException("The list is not interactive.");
            result = await adapter.CallBooleanMethodAsync(name, key, cancellationToken);
        });
        return result;
    }

    private JsonElement BuildPresentation() => SnapshotActionChannel.CreatePresentation(AdditionalAttributes,
        false, null, WritePresentationProperties, WritePresentationSlots);

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);

    private void RowsChanged()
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

    private IReadOnlyList<ChildEntry> CollectRows()
    {
        var rows = new Dictionary<string, PublishedRow>(StringComparer.Ordinal);
        var children = new List<ChildEntry>();
        var ordinal = 0;
        var duplicates = 0;
        var declarations = Items is { } items
            ? items.Select(item => new ListItemRegistration(item, default)).ToArray()
            : _collector.DeclaredChildren;
        var reserved = declarations.Select(registration => registration.Data?.Key)
            .OfType<string>().Where(key => key.Length > 0).ToHashSet(StringComparer.Ordinal);
        foreach (var registration in declarations)
        {
            var row = registration.Data ?? throw new ArgumentException("List items cannot be null.", nameof(Items));
            var index = ordinal++;
            if (string.IsNullOrEmpty(row.Key) && registration.Component is { } component)
            {
                var positional = "position:" + index.ToString(CultureInfo.InvariantCulture);
                var key = !_razorKeyed.Contains(component) && !reserved.Contains(positional)
                    ? positional : component.GetImplicitKey(reserved);
                reserved.Add(key);
                row = row with { Key = key };
            }

            ValidateRow(row);
            var prior = _rows.GetValueOrDefault(row.Key);
            var version = prior is not null && prior.Data == row && ReferenceEquals(prior.Component, registration.Component)
                ? prior.Version : Guid.NewGuid().ToString("N");
            if (!rows.TryAdd(row.Key, new(row, registration.Component, registration.Click, version)))
            {
                duplicates++;
                continue;
            }

            children.Add(MdListItem.SnapshotRow(row, version));
        }

        if (duplicates > 0 && duplicates != _reportedDuplicateKeys)
        {
            Diagnostics.ListDuplicateItemKeys(duplicates);
        }

        if (_collector.TakeIncompleteRegistrations() is > 0 and var incomplete && Items is null)
        {
            Diagnostics.ListIncompleteItemPass(incomplete);
        }

        _reportedDuplicateKeys = duplicates;
        _rows = rows;
        return children;
    }

    private void ValidateRow(MdListItemData row)
    {
        if (string.IsNullOrEmpty(row.Key) || !ProtocolValidator.IsWellFormed(row.Key) ||
            string.IsNullOrWhiteSpace(row.Headline) || row.Lines is < 1 or > 3 || row.Density is < -4 or > 0)
        {
            throw new ArgumentException("List rows require a well-formed key, a headline, 1–3 lines, and density from -4 through 0.");
        }

        if (row.Type == MdListItemType.Link && (SelectionMode != MdListSelectionMode.None || string.IsNullOrWhiteSpace(row.Href)))
        {
            throw new ArgumentException("A link row requires an Href and a non-selection list.");
        }
    }

    private async Task DispatchCommand(CommandMessage message)
    {
        if (_disposed || message.ChildKey is not { } key || !_rows.TryGetValue(key, out var registration) ||
            registration.Data.Disabled || message.Payload.ValueKind != JsonValueKind.Object ||
            !message.Payload.TryGetProperty("version", out var version) || version.ValueKind != JsonValueKind.String ||
            version.GetString() != registration.Version ||
            !message.Payload.TryGetProperty("detail", out var detail) || detail.ValueKind != JsonValueKind.Object)
        {
            return;
        }

        switch (message.Name)
        {
            case "mdActivate" when SelectionMode != MdListSelectionMode.None || registration.Data.Type != MdListItemType.Text:
                await OnMdActivate.InvokeAsync(new() { Key = key });
                break;
            case "mdSelect" when SelectionMode != MdListSelectionMode.None && !registration.Data.SoftDisabled &&
                detail.TryGetProperty("selected", out var selected) && selected.ValueKind is JsonValueKind.True or JsonValueKind.False:
                await OnMdSelect.InvokeAsync(new() { Key = key, Selected = selected.GetBoolean() });
                break;
            case "mdClick" when !registration.Data.SoftDisabled &&
                (SelectionMode != MdListSelectionMode.None || registration.Data.Type != MdListItemType.Text):
                var args = new MdListItemClickEventArgs { Key = key };
                await Task.WhenAll(registration.Click.InvokeAsync(args), OnItemClick.InvokeAsync(args));
                break;
        }
    }
    private sealed record PublishedRow(MdListItemData Data, MdListItem? Component,
        EventCallback<MdListItemClickEventArgs> Click, string Version);
}
