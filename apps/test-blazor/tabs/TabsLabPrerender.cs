using System.Globalization;
using System.Text;
using System.Text.Encodings.Web;
using Awc.Blazor.Prerendering;

namespace Awc.Blazor.Prototype.Client.TabsLab;

public static class TabsLabPrerender
{
    public static AwcPrerenderResult Render(MdTabsPrerenderRequest tabs)
    {
        var html = new StringBuilder("<md-tabs active-tab-index=\"")
            .Append(tabs.ActiveTabIndex.ToString(CultureInfo.InvariantCulture)).Append("\">");
        foreach (var child in tabs.Children)
        {
            var tab = (MdTabPrerenderRequest)child.Data;
            html.Append("<md-tab data-awc-child-key=\"").Append(HtmlEncoder.Default.Encode(child.Key))
                .Append("\" label=\"").Append(HtmlEncoder.Default.Encode(tab.Label)).Append('"');
            if (tab.Disabled) html.Append(" disabled");
            html.Append("></md-tab>");
        }

        return AwcPrerenderResult.Placeholder(html.Append("</md-tabs>").ToString());
    }
}
