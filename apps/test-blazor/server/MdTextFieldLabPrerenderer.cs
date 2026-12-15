using Awc.Blazor.Components;
using Awc.Blazor.Prerendering;
using Awc.Blazor.Prototype.Client.TabsLab;

namespace Awc.Blazor.Prototype;

internal sealed class MdTextFieldLabPrerenderer(
    [FromKeyedServices(MdTextFieldLabPrerenderer.BrowserOnlyKey)] IAwcPrerenderer browserOnly,
    [FromKeyedServices(MdTextFieldLabPrerenderer.SsrKey)] IAwcPrerenderer ssr,
    IHttpContextAccessor contextAccessor) : IAwcPrerenderer
{
    internal const string BrowserOnlyKey = "awc-blazor-lab-browser-only";
    internal const string SsrKey = "awc-blazor-lab-ssr";

    public async ValueTask<AwcPrerenderResult> RenderAsync(
        AwcPrerenderRequest request, CancellationToken cancellationToken = default)
    {
        if (request is Awc.Blazor.Prototype.Client.TabsLab.MdTabsPrerenderRequest tabs) return TabsLabPrerender.Render(tabs);

        var context = contextAccessor.HttpContext;
        if (context?.Request.Path.StartsWithSegments("/catalog-prerender") == true)
        {
            return await ssr.RenderAsync(request, cancellationToken);
        }

        if (request is MdSelectPrerenderRequest &&
            context?.Request.Path.StartsWithSegments("/awc-select") == true &&
            string.Equals(context.Request.Query["fixture"], "fr57", StringComparison.Ordinal) &&
            string.Equals(context.Request.Query["provider"], "ssr", StringComparison.Ordinal))
        {
            using var requestCancellation = CancellationTokenSource.CreateLinkedTokenSource(
                cancellationToken, context.RequestAborted);
            return await ssr.RenderAsync(request, requestCancellation.Token);
        }

        if (request is MdTextFieldPrerenderRequest field &&
            context?.Request.Path.StartsWithSegments("/md-text-field-binding") == true &&
            !string.Equals(context.Request.Query["provider"], "browser", StringComparison.Ordinal))
        {
            using var requestCancellation = CancellationTokenSource.CreateLinkedTokenSource(
                cancellationToken, context.RequestAborted);
            // The binding fixture enables clearing for interactive tests. Its static snapshot
            // has always deferred the clear affordance to activation, and SSR supports that snapshot.
            if (field.Clearable != MdTextFieldClearable.Internal)
                return await ssr.RenderAsync(field, requestCancellation.Token);

            var result = await ssr.RenderAsync(field with { Clearable = null }, requestCancellation.Token);
            if (result.Kind == AwcPrerenderResultKind.Host) return result;

            // Keep the original Browser-only snapshot when the worker cannot render.
            return await browserOnly.RenderAsync(field, CancellationToken.None);
        }

        return await browserOnly.RenderAsync(request, cancellationToken);
    }
}
