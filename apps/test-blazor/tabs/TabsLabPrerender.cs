using System.Globalization;
using System.Text;
using System.Text.Encodings.Web;
using Awc.Blazor.Prerendering;

namespace Awc.Blazor.Prototype.Client.TabsLab;

public static class TabsLabPrerender
{
    public static AwcPrerenderResult Render(MdTabsPrerenderRequest tabs)
    {
        var html = new StringBuilder("<awc-tabs active-tab-index=\"")
            .Append(tabs.ActiveTabIndex.ToString(CultureInfo.InvariantCulture)).Append("\">");
        foreach (var child in tabs.Children)
        {
            var tab = (MdTabPrerenderRequest)child.Data;
            html.Append("<awc-tab data-awc-child-key=\"").Append(HtmlEncoder.Default.Encode(child.Key))
                .Append("\" label=\"").Append(HtmlEncoder.Default.Encode(tab.Label)).Append('"');
            if (tab.Disabled) html.Append(" disabled");
            html.Append("></awc-tab>");
        }

        return AwcPrerenderResult.Placeholder(html.Append("</awc-tabs>").ToString());
    }
}
