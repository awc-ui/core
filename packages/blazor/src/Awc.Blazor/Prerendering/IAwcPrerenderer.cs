namespace Awc.Blazor.Prerendering;

/// <summary>
/// The prerender port (AD-12). During a non-interactive render (prerendering or static server
/// rendering), each Shell-hosted Md component calls it once and renders the result inside its
/// Shell, <c>awc-shell</c>. Interactive renders never call it, and components pass no
/// cancellation token.
/// </summary>
/// <remarks>
/// <para>
/// <c>AddAwcBlazor()</c> registers a scoped Browser-only default. It performs no I/O, starts no
/// process, and returns a Core first-display placeholder for qualified kinds. A provider replaces that registration.
/// </para>
/// <para>
/// The Library inserts the result's <see cref="AwcPrerenderResult.Html"/> into the page unchanged:
/// it neither parses nor encodes it. Every provider must therefore encode each request value it
/// writes into the HTML, as attribute value or text, and must never write a request value as
/// markup (NFR-6).
/// </para>
/// <para>
/// A custom provider owns its admission, input and output limits, and render deadline.
/// Initialization awaits the provider for the first response. Implementations should return a
/// degraded result promptly when they cannot render within their deadline, including when the
/// caller supplies no cancellation token. For request-driven cancellation, a server provider
/// can link the ASP.NET Core request token to its own budget.
/// </para>
/// <para>
/// A component renders only <see cref="AwcPrerenderResultKind.Host"/> and
/// <see cref="AwcPrerenderResultKind.Placeholder"/> HTML; any other result leaves its Shell empty.
/// The component neither throws nor logs for such a result: the provider reports its own
/// failures (AD-17).
/// </para>
/// <para>
/// A provider that fails should report the failure and return
/// <c>AwcPrerenderResult.Failure(AwcPrerenderResultKind.Internal)</c>. A provider that throws, returns
/// a faulted task, or is cancelled is treated the same way: the component leaves its Shell empty and
/// neither rethrows nor logs, so one failing component never fails the whole response.
/// </para>
/// </remarks>
public interface IAwcPrerenderer
{
    /// <summary>Renders the first HTML of one component.</summary>
    /// <param name="request">The component's Core tag and parameter values when its prerender pass runs.</param>
    /// <param name="cancellationToken">
    /// Cancels the render, for a provider's bounded waits (AD-12). Components pass none.
    /// </param>
    /// <returns>The result, whose HTML is inserted unchanged.</returns>
    ValueTask<AwcPrerenderResult> RenderAsync(AwcPrerenderRequest request, CancellationToken cancellationToken = default);
}
