using System.Globalization;
using System.Text;
using System.Text.Encodings.Web;
using Awc.Blazor.Components;
using Awc.Blazor.Prerendering;
using Microsoft.Extensions.Options;

namespace Awc.Blazor.Internal.Prerendering;

/// <summary>
/// The Browser-only default port (AD-12), registered by <c>AddAwcBlazor()</c>. It performs no I/O,
/// starts no process, and completes synchronously. Supported kinds supply Core's light-DOM
/// first-display readout inside the host. Catalog requests carry an explicit loading status while
/// their client runtime starts; this port never depends on Node availability.
/// </summary>
internal sealed partial class BrowserOnlyPrerenderer(IOptions<AwcBlazorOptions>? options = null) : IAwcPrerenderer
{
    public ValueTask<AwcPrerenderResult> RenderAsync(AwcPrerenderRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (request is MdTextFieldPrerenderRequest field)
        {
            return ValueTask.FromResult(AwcPrerenderResult.Placeholder(TextField(field)));
        }

        if (request is MdCheckboxPrerenderRequest checkbox)
        {
            return ValueTask.FromResult(AwcPrerenderResult.Placeholder(Checkbox(checkbox)));
        }

        if (request is MdSelectPrerenderRequest select)
        {
            return ValueTask.FromResult(AwcPrerenderResult.Placeholder(Select(select)));
        }

        if (request is MdButtonPrerenderRequest button)
        {
            return ValueTask.FromResult(AwcPrerenderResult.Placeholder(Button(button)));
        }

        if (request is MdTabsPrerenderRequest tabs)
        {
            return ValueTask.FromResult(AwcPrerenderResult.Placeholder(Tabs(tabs)));
        }

        if (request is AwcCatalogPrerenderRequest catalog)
        {
            return ValueTask.FromResult(IsCoreTag(catalog.Tag)
                ? AwcPrerenderResult.Placeholder(CatalogPlaceholder(catalog.Tag, options?.Value.Strings.Slow))
                : AwcPrerenderResult.Failure(AwcPrerenderResultKind.MalformedInput));
        }

        var tag = request.Tag;
        return ValueTask.FromResult(IsCoreTag(tag)
            ? AwcPrerenderResult.Placeholder($"<{tag}></{tag}>")
            : AwcPrerenderResult.Failure(AwcPrerenderResultKind.MalformedInput));
    }

    // A visible light-DOM status, not a second renderer. The client owns readiness and retry.
    internal static string CatalogPlaceholder(string tag, string? loadingText = null) =>
        $"<{tag} data-awc-catalog-pending=\"\" data-awc-catalog-unrendered=\"\" inert=\"awc-catalog\"></{tag}>" +
        $"<span data-awc-catalog-status=\"\" role=\"status\" aria-live=\"polite\">{Encode(loadingText ?? new AwcUiStrings().Slow)}</span>";

    private static string TextField(MdTextFieldPrerenderRequest field)
    {
        var variant = field.Variant == MdTextFieldVariant.Outlined ? "outlined" : "filled";
        var density = (field.Density is >= -4 and < 0 ? field.Density : 0).ToString(CultureInfo.InvariantCulture);
        var densityMarker = density == "0" ? "" : $" data-awc-placeholder-density=\"{density}\"";
        var value = field.Value ?? "";
        var displayedValue = string.Equals(field.Type, "password", StringComparison.OrdinalIgnoreCase) ? "" : value;
        var displayText = value.Length == 0 ? field.Placeholder : displayedValue;
        var floatingMarker = value.Length != 0 || !string.IsNullOrEmpty(field.Placeholder) || field.AppearFocused
            ? " data-awc-placeholder-floating=\"\"" : "";
        var support = field.Error && !string.IsNullOrEmpty(field.ErrorText) ? field.ErrorText : field.SupportingText;
        var count = field.MaxLength is int maxLength
            ? FormattableString.Invariant($"<span>{displayedValue.Length}/{maxLength}</span>") : "";
        var supportMarkup = !string.IsNullOrEmpty(support) || count.Length != 0 || field.ReserveSupportingSpace
            ? $"<span data-awc-placeholder-support=\"\"><span>{Encode(support)}</span>{count}</span>"
            : "";

        var early = EarlyEditorAttributes(field, value);
        var leading = FieldIcon("leading-icon", field.LeadingIcon);
        var trailing = FieldIcon("trailing-icon", field.TrailingIcon);
        return $"""
            <awc-text-field variant="{variant}" density="{density}" data-awc-browser-pending=""{early}>
              <div slot="awc-browser-placeholder" data-awc-browser-placeholder="awc-text-field"
                   aria-busy="true" data-awc-placeholder-variant="{variant}"{densityMarker}{floatingMarker}>
                <span data-awc-placeholder-label="">{Encode(field.Label)}</span>
                <span data-awc-placeholder-value="">{Encode(displayText)}</span>{supportMarkup}
              </div>{leading}{trailing}
            </awc-text-field>
            """;
    }

    private static string FieldIcon(string slot, string? text) => text is null ? "" :
        $"<span slot=\"{slot}\" data-awc-slot=\"{slot}\" aria-hidden=\"true\" class=\"material-symbols-outlined\">{Encode(text)}</span>";

    private static string Checkbox(MdCheckboxPrerenderRequest checkbox)
    {
        var density = (checkbox.Density is >= -4 and < 0 ? checkbox.Density : 0).ToString(CultureInfo.InvariantCulture);
        var (mark, state) = checkbox.Indeterminate ? ("mixed", "Mixed")
            : checkbox.Value ? ("checked", "Checked") : ("unchecked", "Unchecked");
        var support = checkbox.Error && !string.IsNullOrEmpty(checkbox.ErrorText)
            ? checkbox.ErrorText : checkbox.SupportingText;
        var supportMarkup = string.IsNullOrEmpty(support)
            ? "" : $"<span data-awc-placeholder-support=\"\">{Encode(support)}</span>";
        var label = string.IsNullOrEmpty(checkbox.Label)
            ? "" : $"<label data-awc-checkbox-label=\"\">{Encode(checkbox.Label)}</label>";
        return $"""
            <awc-checkbox density="{density}" data-awc-browser-pending="">
              <span slot="awc-browser-placeholder" data-awc-browser-placeholder="awc-checkbox" aria-busy="true">
                <span data-awc-placeholder-mark="{mark}" role="img" aria-label="{state}"></span>{supportMarkup}
              </span>
            </awc-checkbox>{label}
            """;
    }

    private static string Select(MdSelectPrerenderRequest select)
    {
        var variant = select.Variant == MdSelectVariant.Filled ? "filled" : "outlined";
        var density = (select.Density is >= -4 and < 0 ? select.Density : 0).ToString(CultureInfo.InvariantCulture);
        var densityMarker = density == "0" ? "" : $" data-awc-placeholder-density=\"{density}\"";
        var fullWidth = select.FullWidth ? " full-width" : "";
        var label = select.Value.Length > 0
            ? select.Children.Select(child => child.Data).OfType<MdSelectOptionPrerenderRequest>()
                .FirstOrDefault(option => option.Value == select.Value)?.Label.Trim()
            : null;
        var display = string.IsNullOrEmpty(label) ? select.Placeholder : label;
        var floating = string.IsNullOrEmpty(display) ? "" : " data-awc-placeholder-floating=\"\"";
        var support = select.Error && !string.IsNullOrEmpty(select.ErrorText) ? select.ErrorText : select.SupportingText;
        var supportMarkup = !string.IsNullOrEmpty(support) || select.ReserveSupportingSpace
            ? $"<span data-awc-placeholder-support=\"\"><span>{Encode(support)}</span></span>"
            : "";
        var options = new StringBuilder();
        foreach (var child in select.Children)
        {
            if (child.Data is not MdSelectOptionPrerenderRequest option)
            {
                continue;
            }

            options.Append("<awc-select-option");
            AppendOptionAttribute("data-awc-child-key", child.Key);
            AppendOptionAttribute("value", option.Value);
            AppendOptionAttribute("label", option.Label);
            AppendOptionAttribute("icon", option.Icon);
            AppendOptionAttribute("icon-color", option.IconColor);
            AppendOptionAttribute("supporting-text", option.SupportingText);
            if (option.Disabled) options.Append(" disabled=\"\"");
            options.Append("></awc-select-option>");
        }

        return $"""
            <awc-select variant="{variant}" density="{density}" data-awc-browser-pending=""{fullWidth}>
              <span slot="awc-browser-placeholder" data-awc-browser-placeholder="awc-select"
                    aria-busy="true" data-awc-placeholder-variant="{variant}"{densityMarker}{floating}>
                <span data-awc-placeholder-label="">{Encode(select.Label)}</span>
                <span data-awc-placeholder-value="">{Encode(display)}</span>{supportMarkup}
              </span>{options}
            </awc-select>
            """;

        void AppendOptionAttribute(string name, string? value)
        {
            if (!string.IsNullOrEmpty(value))
            {
                options.Append(' ').Append(name).Append("=\"").Append(Encode(value)).Append('"');
            }
        }
    }

    private static string EarlyEditorAttributes(MdTextFieldPrerenderRequest field, string value)
    {
        // Only the supported simple native editor opens before a complete
        // interactive snapshot. Other variants retain the non-editable readout.
        if (!string.Equals(field.Type, "text", StringComparison.OrdinalIgnoreCase) || field.Multiline is not null ||
            field.Disabled || field.ReadOnly || !string.IsNullOrEmpty(field.Restrict) ||
            field.Clearable == MdTextFieldClearable.External || field.SpeechToText is not null)
        {
            return "";
        }

        var attributes = new StringBuilder(" data-awc-browser-early=\"\"");
        AppendText("label", field.Label);
        AppendText("value", value);
        AppendText("placeholder", field.Placeholder);
        AppendText("supporting-text", field.SupportingText);
        AppendText("error-text", field.ErrorText);
        AppendText("autocomplete", field.Autocomplete);
        AppendText("inputmode", field.InputMode);
        AppendText("pattern", field.Pattern);
        AppendText("max-length", field.MaxLength?.ToString(CultureInfo.InvariantCulture));
        AppendText("min-length", field.MinLength?.ToString(CultureInfo.InvariantCulture));
        if (field.Required) attributes.Append(" required");
        if (field.Error) attributes.Append(" error");
        if (field.ReserveSupportingSpace) attributes.Append(" reserve-supporting-space");
        if (field.AppearFocused) attributes.Append(" appear-focused");
        if (field.Clearable == MdTextFieldClearable.Internal) attributes.Append(" clearable=\"internal\"");
        return attributes.ToString();

        void AppendText(string attribute, string? text)
        {
            if (!string.IsNullOrEmpty(text)) attributes.Append(' ').Append(attribute).Append("=\"").Append(Encode(text)).Append('"');
        }
    }

    private static string Encode(string? value) => HtmlEncoder.Default.Encode(value ?? "");

    // Generated requests carry a Core tag; anything else is never written as markup.
    private static bool IsCoreTag(string? tag)
    {
        if (string.IsNullOrEmpty(tag) || tag[0] is < 'a' or > 'z' || !tag.Contains('-'))
        {
            return false;
        }

        foreach (var character in tag)
        {
            if (character is not ((>= 'a' and <= 'z') or (>= '0' and <= '9') or '-'))
            {
                return false;
            }
        }

        return true;
    }
}
