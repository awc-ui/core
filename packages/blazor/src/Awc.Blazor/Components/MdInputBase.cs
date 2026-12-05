using System.Diagnostics.CodeAnalysis;
using System.Linq.Expressions;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Identity;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Prerendering;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.Extensions.Options;

namespace Awc.Blazor.Components;

/// <summary>
/// The base of every generated Md form component (AD-3). <see cref="InputBase{TValue}"/> supplies
/// <c>Value</c>, <c>ValueChanged</c>, <c>ValueExpression</c>, and <c>AdditionalAttributes</c>.
/// Values reach .NET only through the binding core, never by parsing a string (AD-14).
/// It renders exactly the Shell, <c>awc-shell</c>: in a non-interactive render, with the
/// prerender port's HTML inside it (AD-12).
/// </summary>
/// <remarks>
/// A component with a prerender request, such as <c>MdTextField</c>, reads <c>RendererInfo</c> when
/// it initializes. A bUnit test must therefore call <c>SetRendererInfo</c> before rendering it, or
/// bUnit throws <c>MissingRendererInfoException</c>.
/// </remarks>
/// <typeparam name="TValue">The type of the bound value.</typeparam>
public abstract class MdInputBase<TValue> : InputBase<TValue>
{
    private readonly ImmutableParameterGuard _immutable = new();

    private readonly ShellPrerender _shell = new();
    private readonly IdentityAttributes _identityAttributes = new();

    [Inject]
    internal ControlIdentityAllocator IdentityAllocator { get; set; } = default!;

    internal ControlIdentity ControlIdentity { get; private protected set; } = default!;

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

    // InputBase requires an expression even when an adapter binds by control identity.
    internal virtual Expression<Func<TValue>>? DefaultValueExpression => null;

    internal virtual string? InteractiveOnlyTag => null;

    internal virtual string? InteractiveAttachId => null;

    internal virtual bool SupportsDraftRecovery => false;

    internal virtual string? DraftClaim => null;

    internal virtual string? DraftIdentity => null;

    private Expression<Func<TValue>>? BoundValueExpression =>
        ReferenceEquals(ValueExpression, DefaultValueExpression) ? null : ValueExpression;

    /// <summary>The parameters that cannot change after the first parameter set; emitted by the generated partial.</summary>
    internal virtual IReadOnlyList<string> ImmutableParameters => [];

    /// <summary>Reads an immutable parameter's current value; emitted by the generated partial when it has any.</summary>
    internal virtual object? ImmutableParameterValue(string name) => throw new ArgumentOutOfRangeException(nameof(name), name, null);

    /// <inheritdoc />
    public override Task SetParametersAsync(ParameterView parameters)
    {
        _identityAttributes.Capture(parameters);
        var restore = _immutable.Check(parameters, ImmutableParameters, ImmutableParameterValue, GetType().Name, Diagnostics);
        var fallback = DefaultValueExpression;
        var needsFallback = fallback is not null &&
            (parameters.TryGetValue<Expression<Func<TValue>>>(nameof(ValueExpression), out var expression)
                ? expression is null
                : ValueExpression is null);
        if (restore is null && !needsFallback)
        {
            return base.SetParametersAsync(parameters);
        }

        // Apply the full parameter set, including cascading values, before InputBase runs its checks.
        parameters.SetParameterProperties(this);
        if (restore is not null)
        {
            ParameterView.FromDictionary(restore).SetParameterProperties(this);
        }

        if (needsFallback)
        {
            ValueExpression = fallback;
        }

        return base.SetParametersAsync(ParameterView.Empty);
    }

    // A Shell-hosted parent may need a registration-only render pass before taking its prerender snapshot.
    internal virtual Task PreparePrerenderAsync() => Task.CompletedTask;

    internal virtual RenderFragment? ComponentRegistrations => null;

    /// <inheritdoc />
    protected override async Task OnInitializedAsync()
    {
        var interactive = RendererInfo.IsInteractive;
        ControlIdentity = IdentityAllocator.Claim(IdentityKey.Create(GetType(), _identityAttributes, BoundValueExpression),
            interactive, RendererInfo.Name, AssignedRenderMode, SupportsDraftRecovery);
        if (!interactive)
        {
            await PreparePrerenderAsync();
        }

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

    /// <inheritdoc />
    protected override void Dispose(bool disposing)
    {
        if (disposing && ControlIdentity is not null) IdentityAllocator.Release(ControlIdentity);
        base.Dispose(disposing);
    }


    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        _shell.Render(builder, ControlIdentity, InteractiveAttachId, DraftClaim, DraftIdentity);
        builder.AddContent(9, ComponentRegistrations);
    }

    /// <summary>Not supported: Md form components never parse a value from a string (AD-14).</summary>
    /// <exception cref="NotSupportedException">Always.</exception>
    protected sealed override bool TryParseValueFromString(
        string? value,
        [MaybeNullWhen(false)] out TValue result,
        [NotNullWhen(false)] out string? validationErrorMessage) =>
        throw new NotSupportedException($"{GetType().Name} receives values through its binding, not by parsing a string.");
}
