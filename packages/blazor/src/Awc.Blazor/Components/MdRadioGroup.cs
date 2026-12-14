using System.Linq.Expressions;
using Awc.Blazor.Prerendering;
using Awc.Blazor.Internal.Prerendering;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Identity;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.JSInterop;

namespace Awc.Blazor.Components;


/// <summary>Groups direct MdRadio declarations with one Interactive Server selection binding.</summary>
/// <remarks>Supported in Interactive Server. Other hosting modes are outside this helper's supported profile. ChildContent accepts direct keyed MdRadio declarations only.</remarks>
public sealed class MdRadioGroup : ComponentBase, IAsyncDisposable
{
    internal sealed class RadioCollector(Action changed) : OrderedChildCollector<RadioRegistration>(changed)
    {
        internal RadioPreviewSession? Session { get; set; }
    }

    private readonly TaskCompletionSource _prerenderPass = new(TaskCreationOptions.RunContinuationsAsynchronously);
    private string? _prerenderHtml;
    private CatalogPrerenderContent? _prerenderContent;
    private AwcCatalogPrerenderRequest[]? _prerenderRequests;
    private Task _pendingPrerender = Task.CompletedTask;
    private long _prerenderRevision;
    [Inject] private IAwcPrerenderer Prerenderer { get; set; } = default!;

    private readonly IdentityAttributes _identityAttributes = new();
    private readonly string _attachId = Guid.NewGuid().ToString("N");
    private ControlIdentity _identity = default!;
    private bool _retryAttach;
    [Inject] private ControlIdentityAllocator IdentityAllocator { get; set; } = default!;
    private string Id => _identity.Id.ToString("N");
    private readonly RadioCollector _collector;
    private ElementReference _element;
    private IJSObjectReference? _peer;
    private string? _name;
    private string? _resetValue;
    private string? _resetParameter;
    private (EditContext? Context, FieldIdentifier? Field)? _binding;
    private bool _resetOverride;
    private bool _publishQueued;
    private bool _disposed;

    /// <summary>Creates a group with its own member registrations.</summary>
    public MdRadioGroup() => _collector = new(RegistrationsChanged);

    [Inject] private IServiceProvider Services { get; set; } = default!;
    [Inject] private IAwcDiagnostics Diagnostics { get; set; } = default!;
    [CascadingParameter] private EditContext? Form { get; set; }
    [CascadingParameter] private OrderedChildCollector<RadioRegistration>.RenderPass? ParentPass { get; set; }

    /// <summary>The native form name. Use a distinct name for each separate group in a DOM root.</summary>
    [Parameter, EditorRequired] public string Name { get; set; } = "";

    /// <summary>The selected member's Key, or null for no selection.</summary>
    [Parameter] public string? Value { get; set; }

    /// <summary>Updates the selection after Core activation or a native form reset.</summary>
    [Parameter] public EventCallback<string?> ValueChanged { get; set; }

    /// <summary>Identifies the selection field when used with an EditContext.</summary>
    [Parameter] public Expression<Func<string?>>? ValueExpression { get; set; }

    /// <summary>Direct keyed MdRadio declarations in browser order.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <summary>Presentation attributes, including the accessible name, applied to the radiogroup.</summary>
    [Parameter(CaptureUnmatchedValues = true)] public IReadOnlyDictionary<string, object>? AdditionalAttributes { get; set; }

    private bool IsServer => RendererInfo is { IsInteractive: true, Name: "Server" };
    private string CatalogLoadingText => Services.GetRequiredService<IOptions<AwcBlazorOptions>>().Value.Strings.Slow;

    /// <inheritdoc />
    public override Task SetParametersAsync(ParameterView parameters)
    {
        _identityAttributes.Capture(parameters);
        return base.SetParametersAsync(parameters);
    }

    /// <inheritdoc />
    protected override void OnParametersSet() => PrepareParameters();

    private void PrepareParameters()
    {
        if (ParentPass is not null) throw new InvalidOperationException("MdRadioGroup cannot be nested.");
        if (RendererInfo.IsInteractive && !IsServer)
            throw new InvalidOperationException("MdRadioGroup requires Interactive Server.");
        if (string.IsNullOrWhiteSpace(Name) || !ProtocolValidator.IsWellFormed(Name) ||
            (_name is not null && _name != Name))
            throw new InvalidOperationException("MdRadioGroup.Name must be a stable, well-formed, nonempty string.");
        ValidateKey(Value);
        _name = Name;

        if (_resetOverride && !StringComparer.Ordinal.Equals(Value, _resetParameter)) _resetOverride = false;
        ReceiveBinding();
    }

    /// <inheritdoc />
    protected override async Task OnInitializedAsync()
    {
        PrepareParameters();
        _identity = IdentityAllocator.Claim(IdentityKey.Create(GetType(), _identityAttributes, ValueExpression),
            RendererInfo.IsInteractive, RendererInfo.Name, AssignedRenderMode);
        if (RendererInfo.IsInteractive) return;
        await _prerenderPass.Task;
        await RefreshPrerenderAsync();
    }

    private Task RefreshPrerenderAsync()
    {
        var members = _collector.DeclaredChildren;
        _ = RadioPreviewSession.ProjectChildren(members); // Validate the whole group's keys before rendering any member.
        var requests = members.Select(member => CatalogPrerender.Create("awc-radio",
            RadioPreviewSession.Presentation(Name, Value), children: RadioPreviewSession.ProjectChildren([member]))).ToArray();
        if (_prerenderRequests is not null && _prerenderRequests.SequenceEqual(requests)) return _pendingPrerender;
        _prerenderRequests = requests;
        return _pendingPrerender = RenderMembersAsync(requests, ++_prerenderRevision);
    }

    private async Task RenderMembersAsync(AwcCatalogPrerenderRequest[] requests, long revision)
    {
        var html = new System.Text.StringBuilder();
        foreach (var request in requests)
        {
            AwcPrerenderResult? result;
            try { result = await Prerenderer.RenderAsync(request); }
            catch (Exception) { result = null; }
            html.Append(result is { Kind: AwcPrerenderResultKind.Host or AwcPrerenderResultKind.Placeholder }
                ? result.Html : BrowserOnlyPrerenderer.CatalogPlaceholder(request.Tag, CatalogLoadingText));
        }
        if (revision == _prerenderRevision) _prerenderHtml = html.ToString();
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (RendererInfo.IsInteractive && !IsServer) return;
        // Only the Shell belongs to the interactive renderer. Its existing ownership
        // store moves the complete prerendered group before the library module arrives.
        builder.OpenElement(0, "awc-shell");
        builder.AddAttribute(1, "data-awc-id", Id);
        builder.AddAttribute(2, "data-awc-kind", "div");
        builder.AddAttribute(3, "data-awc-mode", "shell");
        builder.AddAttribute(4, "data-awc-attach", IsServer ? _attachId : null);
        builder.AddAttribute(5, "data-awc-restore", _identity.RestoreHint);
        builder.AddElementReferenceCapture(6, reference => _element = reference);
        if (!RendererInfo.IsInteractive)
        {
            builder.OpenElement(7, "div");
            foreach (var attribute in PresentationAttributes().EnumerateObject())
                builder.AddAttribute(8, attribute.Name, attribute.Value.GetString());
            builder.AddAttribute(9, "role", "radiogroup");
            builder.AddAttribute(10, "data-awc-radio-group-id", Id);
            builder.AddAttribute(11, "data-awc-radio-group-name", Name);
            builder.AddAttribute(12, "data-awc-catalog-pending", "");
            if (!PresentationAttributes().TryGetProperty("inert", out _))
                builder.AddAttribute(13, "inert", "awc-catalog");
            if (_prerenderRequests is not null)
            {
                builder.OpenComponent<CatalogPrerenderContent>(14);
                builder.AddComponentParameter(15, nameof(CatalogPrerenderContent.Refresh), (Func<Task>)RefreshPrerenderAsync);
                builder.AddComponentParameter(16, nameof(CatalogPrerenderContent.Html), (Func<string?>)(() => _prerenderHtml));
                builder.AddComponentReferenceCapture(17, value => _prerenderContent = (CatalogPrerenderContent)value);
                builder.CloseComponent();
            }
            builder.CloseElement();
            builder.OpenElement(18, "span");
            builder.AddAttribute(19, "data-awc-catalog-status", "");
            builder.AddAttribute(20, "role", "status");
            builder.AddAttribute(21, "aria-live", "polite");
            builder.AddContent(22, CatalogLoadingText);
            builder.CloseElement();
        }
        builder.CloseElement();
        builder.AddContent(23, _collector.RenderChildren<MdRadio>(ChildContent, static child => child,
            () => _prerenderPass.TrySetResult(), directOnly: true));
    }

    private System.Text.Json.JsonElement PresentationAttributes() =>
        RadioPreviewSession.Object(json => RadioPreviewSession.WriteAttributes(json, AdditionalAttributes))
            .GetProperty("attributes");

    /// <inheritdoc />
    protected override void OnAfterRender(bool firstRender)
    {
        if (firstRender) IdentityAllocator.Rendered(_identity);
    }

    /// <inheritdoc />
    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (_disposed || !IsServer || Services.GetService<AwcLibraryModule>() is not { } library) return;
        _collector.Session ??= new RadioPreviewSession("MdRadioGroup", Diagnostics, work => InvokeAsync(work), SelectionChangedAsync);
        var session = _collector.Session;
        ReceiveBinding();
        if (_peer is { } current) await current.InvokeVoidAsync("present", PresentationAttributes());
        await PublishAsync();
        if (!firstRender && !_retryAttach) return;
        var retry = _retryAttach;
        _retryAttach = false;
        var module = await library.GetAsync();
        if (_disposed) return;
        var peer = await module.InvokeAsync<IJSObjectReference>("createRadioGroup", _element);
        if (_disposed)
        {
            await ReleaseAsync(peer);
            return;
        }

        _peer = peer;
        await peer.InvokeVoidAsync("present", PresentationAttributes());
        if (await session.ConnectAsync(peer, Id, library.EnvironmentName, _attachId) == ControlConnectResult.Duplicate
            && !retry && !_disposed)
        {
            await ReleaseAsync(peer);
            _peer = null;
            _identity = IdentityAllocator.ReplaceRejected(_identity);
            _retryAttach = true;
            StateHasChanged();
        }
    }

    /// <summary>Sets the current selection and updates the bound value when it changes.</summary>
    /// <remarks>Supersedes pending commands without changing the native reset default or marking the field modified.</remarks>
    public Task ResetAsync(string? value) => InvokeAsync(async () =>
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        ValidateKey(value);
        if (_collector.Session is not { } session) throw new InvalidOperationException("Reset requires an interactive MdRadioGroup.");
        _resetOverride = true;
        _resetParameter = Value;
        _resetValue = value;
        Value = value;
        await session.ResetAsync(value, PublishAsync, ValueChanged.InvokeAsync);
    });

    private Task PublishAsync() => !_disposed && _collector.Session is { } session
        ? session.PublishAsync(Name, _collector.DeclaredChildren) : Task.CompletedTask;

    private void ReceiveBinding()
    {
        if (_disposed || _collector.Session is not { } session) return;
        var field = ValueExpression is null ? (FieldIdentifier?)null : FieldIdentifier.Create(ValueExpression);
        var binding = (Form, field);
        var rebound = _binding is { } previous && !previous.Equals(binding);
        if (rebound) _resetOverride = false;
        _binding = binding;
        session.ReceiveParameter(_resetOverride ? _resetValue : Value, rebound);
    }

    private async Task SelectionChangedAsync(string? key)
    {
        var binding = _binding;
        Func<string?, Task> deliver = ValueChanged.InvokeAsync;
        var callback = deliver(key);
        if (binding is { Context: { } form, Field: { } field }) form.NotifyFieldChanged(field);
        await callback;
    }

    private void RegistrationsChanged()
    {
        _prerenderContent?.Invalidate();
        if (_disposed || _collector.Session is null || _publishQueued) return;
        _publishQueued = true;
        _ = InvokeAsync(async () =>
        {
            await Task.Yield();
            _publishQueued = false;
            try { await PublishAsync(); }
            catch (Exception exception) { await DispatchExceptionAsync(exception); }
        });
    }

    private static void ValidateKey(string? key)
    {
        if (key is not null && (string.IsNullOrWhiteSpace(key) || !ProtocolValidator.IsWellFormed(key)))
            throw new ArgumentException("A selected key must be null or a well-formed nonempty string.", nameof(key));
    }

    /// <inheritdoc />
    public async ValueTask DisposeAsync()
    {
        if (_disposed) return;
        _disposed = true;
        if (_identity is not null) IdentityAllocator.Release(_identity);
        try
        {
            if (_collector.Session is { } session) await session.DisposeAsync();
        }
        finally
        {
            if (_peer is { } peer) await ReleaseAsync(peer);
        }
    }

    private static async Task ReleaseAsync(IJSObjectReference peer)
    {
        try
        {
            try { await peer.InvokeVoidAsync("close"); }
            finally { await peer.DisposeAsync(); }
        }
        catch (JSDisconnectedException)
        {
            // The browser has already released its reference.
        }
    }
}
