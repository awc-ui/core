using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Identity;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Prerendering;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.Extensions.Options;

namespace Awc.Blazor.Components;

/// <summary>
/// The base of every generated Md component that is not a form input (AD-3). The generated
/// partial declares its parameters and its single <c>CaptureUnmatchedValues</c> parameter.
/// It renders exactly the Shell, <c>awc-shell</c>: in a non-interactive render, with the
/// prerender port's HTML inside it (AD-12).
/// </summary>
/// <remarks>
/// A component with a prerender request reads <c>RendererInfo</c> when it initializes. A bUnit test
/// must therefore call <c>SetRendererInfo</c> before rendering it, or bUnit throws
/// <c>MissingRendererInfoException</c>.
/// </remarks>
public abstract class MdComponentBase : ComponentBase, IDisposable
{
    private readonly ImmutableParameterGuard _immutable = new();

    private readonly ShellPrerender _shell = new();
    private readonly IdentityAttributes _identityAttributes = new();
    private IReadOnlyDictionary<string, object>? _capturedAttributeSplat;

    [Inject]
    internal ControlIdentityAllocator IdentityAllocator { get; set; } = default!;

    internal ControlIdentity ControlIdentity { get; private set; } = default!;

    [Inject]
    internal IAwcDiagnostics Diagnostics { get; set; } = default!;

    [Inject]
    internal IAwcPrerenderer Prerenderer { get; set; } = default!;

    [Inject]
    private IOptions<AwcBlazorOptions> PrerenderOptions { get; set; } = default!;

    /// <summary>The prerender request from the current parameters; emitted by the generated partial. Null skips the prerender pass.</summary>
    internal virtual AwcPrerenderRequest? CreatePrerenderRequest() => null;

    // Extended wrappers project their authoritative wire snapshot without changing baseline requests.
    internal virtual AwcCatalogPrerenderRequest? CreateCatalogPrerenderRequest() => null;

    internal void CatalogChanged() => _shell.CatalogChanged();

    /// <summary>The parameters that cannot change after the first parameter set; emitted by the generated partial.</summary>
    internal virtual IReadOnlyList<string> ImmutableParameters => [];

    /// <summary>Reads an immutable parameter's current value; emitted by the generated partial when it has any.</summary>
    internal virtual object? ImmutableParameterValue(string name) => throw new ArgumentOutOfRangeException(nameof(name), name, null);

    /// <inheritdoc />
    public override Task SetParametersAsync(ParameterView parameters)
    {
        _identityAttributes.Capture(parameters);
        var restore = _immutable.Check(parameters, ImmutableParameters, ImmutableParameterValue, GetType().Name, Diagnostics);

        var splat = this as IAttributeSplatSnapshot;
        if (restore is null && splat is null)
        {
            return base.SetParametersAsync(parameters);
        }

        // Apply the original view, including cascading values, before running the lifecycle.
        var previousAttributes = splat?.AdditionalAttributes;
        parameters.SetParameterProperties(this);
        if (splat is not null)
        {
            ReconcileAttributeSplat(parameters, splat, previousAttributes);
        }
        if (restore is not null)
        {
            ParameterView.FromDictionary(restore).SetParameterProperties(this);
        }
        return base.SetParametersAsync(ParameterView.Empty);
    }

    private void ReconcileAttributeSplat(ParameterView parameters, IAttributeSplatSnapshot splat,
        IReadOnlyDictionary<string, object>? previous)
    {
        var current = splat.AdditionalAttributes;
        if (current is null)
        {
            _capturedAttributeSplat = null;
            return;
        }

        var hasDirect = false;
        var hasCascading = false;
        foreach (var parameter in parameters)
        {
            if (parameter.Cascading)
            {
                hasCascading = true;
                continue;
            }

            hasDirect = true;
            if (parameter.Name.Equals(nameof(IAttributeSplatSnapshot.AdditionalAttributes), StringComparison.OrdinalIgnoreCase))
            {
                _capturedAttributeSplat = null;
                return;
            }
        }

        if (!ReferenceEquals(current, previous))
        {
            _capturedAttributeSplat = current;
        }
        else if (ReferenceEquals(current, _capturedAttributeSplat) && (hasDirect || !hasCascading))
        {
            // Blazor leaves the capture property alone when the last splatted entry disappears.
            splat.AdditionalAttributes = null;
            _capturedAttributeSplat = null;
        }
    }

    internal virtual string? InteractiveOnlyTag => null;

    internal virtual Task PreparePrerenderAsync() => Task.CompletedTask;

    /// <inheritdoc />
    protected override async Task OnInitializedAsync()
    {
        var interactive = RendererInfo.IsInteractive;
        ControlIdentity = IdentityAllocator.Claim(IdentityKey.Create(GetType(), _identityAttributes, null),
            interactive, RendererInfo.Name, AssignedRenderMode);
        if (!interactive) await PreparePrerenderAsync();
        await _shell.InitializeAsync(
            () => !interactive ? CreateCatalogPrerenderRequest() ?? CreatePrerenderRequest() : CreatePrerenderRequest(),
            () => interactive, Prerenderer, InteractiveOnlyTag, () => PrerenderOptions.Value.Strings.Slow);
    }

    /// <inheritdoc />
    protected override void OnAfterRender(bool firstRender)
    {
        if (firstRender) IdentityAllocator.Rendered(ControlIdentity);
        base.OnAfterRender(firstRender);
    }

    /// <summary>Releases this control's live identity and cancels a pending verdict.</summary>
    public void Dispose()
    {
        if (ControlIdentity is not null) IdentityAllocator.Release(ControlIdentity);
        GC.SuppressFinalize(this);
    }


    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder) => RenderShell(builder);

    internal void RenderShell(RenderTreeBuilder builder, string? attachId = null, object? nativeClick = null,
        IEnumerable<KeyValuePair<string, object>>? layoutAttributes = null) =>
        _shell.Render(builder, ControlIdentity, attachId, nativeClick: nativeClick, layoutAttributes: layoutAttributes);

    internal void ReplaceRejectedIdentity() => ControlIdentity = IdentityAllocator.ReplaceRejected(ControlIdentity);
}

// Opt in for wrappers whose captured Razor attributes are a presentation snapshot.
internal interface IAttributeSplatSnapshot
{
    IReadOnlyDictionary<string, object>? AdditionalAttributes { get; set; }
}
