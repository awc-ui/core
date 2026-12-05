using System.Diagnostics;
using Awc.Blazor.Components;
using Awc.Blazor.Prerendering;
using Microsoft.AspNetCore.Http;

namespace Awc.Blazor.Ssr;

internal sealed record SsrFallback(IAwcPrerenderer Port);

internal sealed class SsrPrerenderer(
    SsrSupervisor supervisor, SsrFallback fallback, IHttpContextAccessor httpContextAccessor) : IAwcPrerenderer
{
    public async ValueTask<AwcPrerenderResult> RenderAsync(
        AwcPrerenderRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var requestAborted = httpContextAccessor.HttpContext?.RequestAborted ?? CancellationToken.None;
        var started = Stopwatch.GetTimestamp();
        SsrReply? reply;
        using (var linked = requestAborted.CanBeCanceled && cancellationToken.CanBeCanceled && requestAborted != cancellationToken
            ? CancellationTokenSource.CreateLinkedTokenSource(requestAborted, cancellationToken)
            : null)
        {
            var renderToken = linked?.Token ?? (requestAborted.CanBeCanceled ? requestAborted : cancellationToken);
            ValueTask<SsrReply>? render = request switch
            {
                AwcCatalogPrerenderRequest catalog => supervisor.RenderAsync(
                    new CatalogProps(catalog.Tag, catalog.Snapshot), renderToken),
                MdTextFieldPrerenderRequest field when Supports(field) => supervisor.RenderAsync(new TextProps(
                    field.Label, field.Value, field.Placeholder, field.Disabled, field.Required, field.SupportingText,
                    field.Variant == MdTextFieldVariant.Outlined ? "outlined" : "filled",
                    field.LeadingIcon, field.TrailingIcon), renderToken),
                MdCheckboxPrerenderRequest checkbox when Supports(checkbox) => supervisor.RenderAsync(new CheckboxProps(
                    checkbox.Value, checkbox.Indeterminate, checkbox.Label ?? "", checkbox.SubmissionValue), renderToken),
                MdSelectPrerenderRequest select when SelectProps.Project(select) is { } props =>
                    supervisor.RenderAsync(props, renderToken),
                MdButtonPrerenderRequest button when Supports(button) => supervisor.RenderAsync(new ButtonProps(
                    button.Text ?? "", button.Variant.ToString().ToLowerInvariant(), button.Size.ToString().ToLowerInvariant(),
                    button.Density, button.FullWidth, button.Disabled), renderToken),
                _ => null,
            };
            reply = render is { } pending ? await pending : null;
        }

        if (reply is { } result)
        {
            supervisor.Record(result.Outcome, started);
            if (result.Outcome == SsrOutcome.Host)
                return AwcPrerenderResult.Host(result.Html!);
        }

        // Request cancellation belongs to the Node exchange. Preserve fallback's existing contract.
        return await fallback.Port.RenderAsync(request, CancellationToken.None);
    }

    // Fields outside the qualified projections retain the Browser-only readout.
    private static bool Supports(MdTextFieldPrerenderRequest field) =>
        field == new MdTextFieldPrerenderRequest
        {
            Label = field.Label,
            Value = field.Value,
            Placeholder = field.Placeholder,
            Disabled = field.Disabled,
            Required = field.Required,
            SupportingText = field.SupportingText,
            Variant = field.Variant,
            LeadingIcon = field.LeadingIcon,
            TrailingIcon = field.TrailingIcon,
        } && field.Variant is MdTextFieldVariant.Filled or MdTextFieldVariant.Outlined;

    private static bool Supports(MdCheckboxPrerenderRequest checkbox) =>
        checkbox == new MdCheckboxPrerenderRequest
        {
            Value = checkbox.Value,
            Indeterminate = checkbox.Indeterminate,
            Label = checkbox.Label,
            SubmissionValue = checkbox.SubmissionValue,
        };

    private static bool Supports(MdButtonPrerenderRequest button) =>
        button.Density is >= -4 and <= 0 && Enum.IsDefined(button.Variant) && Enum.IsDefined(button.Size) &&
        button == new MdButtonPrerenderRequest
        {
            Text = button.Text,
            Variant = button.Variant,
            Size = button.Size,
            Density = button.Density,
            FullWidth = button.FullWidth,
            Disabled = button.Disabled,
        };
}
