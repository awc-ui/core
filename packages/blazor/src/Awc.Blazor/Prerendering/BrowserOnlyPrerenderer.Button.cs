using System.Globalization;
using Awc.Blazor.Components;
using Awc.Blazor.Prerendering;

namespace Awc.Blazor.Internal.Prerendering;

internal sealed partial class BrowserOnlyPrerenderer
{
    private static string Button(MdButtonPrerenderRequest button)
    {
        const string iconSpace = "<span data-awc-placeholder-icon=\"\" aria-hidden=\"true\"></span>";
        var density = Math.Clamp(button.Density, -4, 0).ToString(CultureInfo.InvariantCulture);
        var size = MdButton.ToCoreLiteral(button.Size);
        var variant = MdButton.ToCoreLiteral(button.Variant);
        var fullWidth = button.FullWidth ? " full-width" : "";
        var leading = string.IsNullOrEmpty(button.Icon) ? "" : iconSpace;
        var trailing = string.IsNullOrEmpty(button.TrailingIcon) ? "" : iconSpace;
        return $"""
            <awc-button size="{size}" variant="{variant}" density="{density}"{fullWidth} data-awc-browser-pending="">
              <span slot="awc-browser-placeholder" data-awc-browser-placeholder="awc-button" aria-busy="true">{leading}<span>{Encode(button.Text)}</span>{trailing}</span>
            </awc-button>
            """;
    }
}
