using System.Globalization;
using System.Text;
using Awc.Blazor.Components;
using Awc.Blazor.Prerendering;

namespace Awc.Blazor.Internal.Prerendering;

internal sealed partial class BrowserOnlyPrerenderer
{
    #pragma warning disable AWC1147 // Project the experimental tab appearance.
    private static string Tabs(MdTabsPrerenderRequest tabs)
    {
        var children = tabs.Children.Where(child => child.Data is MdTabPrerenderRequest).ToArray();
        var selected = -1;
        for (var offset = 0; offset < children.Length; offset++)
        {
            var index = (Math.Clamp(tabs.Value, 0, children.Length - 1) + offset) % children.Length;
            if (((MdTabPrerenderRequest)children[index].Data).Disabled) continue;
            selected = index;
            break;
        }

        var html = new StringBuilder("<awc-tabs active-tab-index=\"").Append(selected.ToString(CultureInfo.InvariantCulture))
            .Append("\" variant=\"").Append(MdTabs.ToCoreLiteral(tabs.Variant)).Append("\" divider=\"")
            .Append(MdTabs.ToCoreLiteral(tabs.Divider)).Append("\" aria-label=\"").Append(Encode(tabs.AriaLabel))
            .Append("\" tab-width=\"").Append(Encode(tabs.TabWidth)).Append("\" width=\"").Append(Encode(tabs.Width)).Append("\">");
        foreach (var child in children)
        {
            var tab = (MdTabPrerenderRequest)child.Data;
            html.Append("<awc-tab data-awc-child-key=\"").Append(Encode(child.Key)).Append("\" label=\"")
                .Append(Encode(tab.Label)).Append("\" icon=\"").Append(Encode(tab.Icon)).Append("\" density=\"")
                .Append(tab.Density.ToString(CultureInfo.InvariantCulture)).Append('"');
            if (tab.Disabled) html.Append(" disabled");
            if (tab.InlineIcon) html.Append(" inline-icon");
            html.Append("></awc-tab>");
        }
        html.Append("</awc-tabs><div data-awc-tab-panels=\"\">");
        // Keep the text readable while the bridge loads. The bridge adds the linked
        // tabpanel semantics when Core's tab IDs and selected index are ready.
        for (var index = 0; index < children.Length; index++)
        {
            var tab = (MdTabPrerenderRequest)children[index].Data;
            html.Append("<div data-awc-child-key=\"").Append(Encode(children[index].Key)).Append('"');
            if (index != selected) html.Append(" hidden inert");
            html.Append('>').Append(Encode(tab.PanelText)).Append("</div>");
        }
        return html.Append("</div>").ToString();
    }
    #pragma warning restore AWC1147
}
