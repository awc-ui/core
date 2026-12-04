using Awc.Blazor.Prerendering;
using Awc.Blazor.Internal.Identity;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Internal.Components;

/// <summary>
/// The Shell and the prerender pass of both Md bases (AD-4, AD-12). Every render emits exactly the
/// Shell, <c>awc-shell</c>, which carries its Control identity. In a non-interactive render, a component that
/// has a legacy prerender request calls the port once, from its first <c>OnInitializedAsync</c>, and renders
/// a <see cref="AwcPrerenderResultKind.Host"/> or <see cref="AwcPrerenderResultKind.Placeholder"/>
/// result's HTML unchanged as the Shell's only content. An unusable catalog result gets a visible
/// browser-startup placeholder; legacy requests keep their empty-Shell fallback. Neither is thrown
/// nor logged here: the provider reports its own failures (AD-17). A port that throws, faults,
/// or is cancelled counts as an <see cref="AwcPrerenderResultKind.Internal"/> result, so one faulty
/// provider cannot fail the whole response. Interactive renders never call the port.
/// </summary>
internal sealed class ShellPrerender
{
    private bool _initialized;
    private string? _html;
    private string? _tag;
    private AwcCatalogPrerenderRequest? _catalog;
    private Func<AwcPrerenderRequest?>? _createRequest;
    private IAwcPrerenderer? _prerenderer;
    private Task _pending = Task.CompletedTask;
    private long _revision;
    private CatalogPrerenderContent? _content;
    private Func<string>? _catalogLoadingText;

    internal void CatalogChanged() => _content?.Invalidate();

    /// <summary>
    /// Runs the prerender pass once. The request is built before <paramref name="isInteractive"/> is
    /// read, so a component without a request never reads its renderer. A port that completes
    /// synchronously completes the pass synchronously, so the first render already holds its HTML.
    /// </summary>
    public Task InitializeAsync(Func<AwcPrerenderRequest?> createRequest, Func<bool> isInteractive, IAwcPrerenderer prerenderer,
        string? interactiveOnlyTag = null, Func<string>? catalogLoadingText = null)
    {
        if (_initialized)
        {
            return Task.CompletedTask;
        }

        _initialized = true;
        var request = createRequest();
        _catalog = request as AwcCatalogPrerenderRequest;
        _tag = request?.Tag ?? (interactiveOnlyTag is not null && isInteractive() ? interactiveOnlyTag : null);
        if (request is null || isInteractive())
        {
            return Task.CompletedTask;
        }

        if (_catalog is not null)
        {
            _createRequest = createRequest;
            _prerenderer = prerenderer;
            _catalogLoadingText = catalogLoadingText;
        }
        return _pending = RenderAsync(request, prerenderer, ++_revision);
    }

    private Task RefreshCatalogAsync()
    {
        var request = _createRequest?.Invoke() as AwcCatalogPrerenderRequest;
        if (request is null || request.Equals(_catalog)) return _pending;
        _catalog = request;
        return _pending = RenderAsync(request, _prerenderer!, ++_revision);
    }

    private Task RenderAsync(AwcPrerenderRequest request, IAwcPrerenderer prerenderer, long revision)
    {
        ValueTask<AwcPrerenderResult> pending;
        try
        {
            pending = prerenderer.RenderAsync(request);
        }
        catch (Exception)
        {
            Accept(Unusable(), revision);
            return Task.CompletedTask;
        }

        if (pending.IsCompleted)
        {
            Accept(Completed(pending), revision);
            return Task.CompletedTask;
        }

        return AcceptAsync(pending, revision);
    }

    /// <summary>Emits the Shell and, after a usable result, its HTML.</summary>
    public void Render(RenderTreeBuilder builder, ControlIdentity identity, string? interactiveAttachId = null,
        string? draftClaim = null, string? draftIdentity = null, object? nativeClick = null,
        IEnumerable<KeyValuePair<string, object>>? layoutAttributes = null)
    {
        builder.OpenElement(0, "awc-shell");
        builder.AddAttribute(1, "data-awc-id", identity.Id.ToString("N"));
        builder.AddAttribute(2, "data-awc-kind", _tag);
        builder.AddAttribute(3, "data-awc-mode", "shell");
        builder.AddAttribute(4, "data-awc-attach", interactiveAttachId);
        builder.AddAttribute(5, "data-awc-restore", _tag is not null ? identity.RestoreHint : null);
        builder.AddAttribute(6, "data-awc-draft-claim", draftClaim);
        builder.AddAttribute(7, "data-awc-draft-key", draftIdentity);
        builder.AddAttribute(8, "onclick", nativeClick);
        builder.AddMultipleAttributes(9, layoutAttributes);
        if (_createRequest is not null)
        {
            builder.OpenComponent<CatalogPrerenderContent>(10);
            builder.AddComponentParameter(11, nameof(CatalogPrerenderContent.Refresh), (Func<Task>)RefreshCatalogAsync);
            builder.AddComponentParameter(12, nameof(CatalogPrerenderContent.Html), (Func<string?>)(() => _html));
            builder.AddComponentReferenceCapture(13, value => _content = (CatalogPrerenderContent)value);
            builder.CloseComponent();
        }
        else if (_html is not null)
        {
            builder.AddMarkupContent(10, _html);
        }

        builder.CloseElement();
    }

    // A faulted or cancelled port is observed here and counts as Internal.
    private static AwcPrerenderResult? Completed(ValueTask<AwcPrerenderResult> pending)
    {
        try
        {
            return pending.Result;
        }
        catch (Exception)
        {
            return Unusable();
        }
    }

    private async Task AcceptAsync(ValueTask<AwcPrerenderResult> pending, long revision)
    {
        AwcPrerenderResult? result;
        try
        {
            result = await pending;
        }
        catch (Exception)
        {
            result = Unusable();
        }

        Accept(result, revision);
    }

    private static AwcPrerenderResult Unusable() => AwcPrerenderResult.Failure(AwcPrerenderResultKind.Internal);

    private void Accept(AwcPrerenderResult? result, long revision)
    {
        if (revision != _revision) return;
        _html = result is { Kind: AwcPrerenderResultKind.Host or AwcPrerenderResultKind.Placeholder } ? result.Html : _catalog is not null
            ? Awc.Blazor.Internal.Prerendering.BrowserOnlyPrerenderer.CatalogPlaceholder(_catalog.Tag, _catalogLoadingText?.Invoke()) : null;
    }
}
