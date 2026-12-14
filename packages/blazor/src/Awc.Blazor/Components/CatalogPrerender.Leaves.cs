using Awc.Blazor.Internal.Components;
using Awc.Blazor.Prerendering;

namespace Awc.Blazor.Components;

// Initial SSR uses the same typed projections as the live action channels.
public sealed partial class MdAvatar
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("awc-avatar", BuildPresentation());
    }
}

public sealed partial class MdBadge
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-badge", BuildPresentation());
    }
}

public sealed partial class MdButtonGroup
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-button-group", BuildPresentation(), children: _children);
    }
}

public sealed partial class MdChip
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("awc-chip", BuildPresentation());
    }
}

public sealed partial class MdDivider
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("awc-divider", BuildPresentation());
    }
}

public sealed partial class MdFab
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("awc-fab", BuildPresentation());
    }
}

public sealed partial class MdIconButton
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("awc-icon-button", BuildPresentation());
    }
}

public sealed partial class MdLoadingIndicator
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-loading-indicator", BuildPresentation());
    }
}

public sealed partial class MdMeter
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-meter", BuildPresentation());
    }
}

public sealed partial class MdProgressIndicator
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-progress-indicator", BuildPresentation());
    }
}

public sealed partial class MdSkeleton
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-skeleton", BuildPresentation());
    }
}

public sealed partial class MdSplitButton
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("awc-split-button", BuildPresentation());
    }
}

public sealed partial class MdStatusDot
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-status-dot", BuildPresentation());
    }
}

public sealed partial class MdCard
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("awc-card", BuildPresentation());
    }
}

public sealed partial class MdAppBar
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-app-bar", BuildPresentation());
    }
}

public sealed partial class MdToolbar
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-toolbar", BuildPresentation(), children: _children);
    }
}

public sealed partial class MdTooltip
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-tooltip", BuildPresentation());
    }
}

public sealed partial class MdDialog
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-dialog", BuildPresentation(), children: PreviewState());
    }
}

public sealed partial class MdBottomSheet
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-bottom-sheet", BuildPresentation(), children: PreviewState());
    }
}

public sealed partial class MdSideSheet
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-side-sheet", BuildPresentation(), children: PreviewState());
    }
}

public sealed partial class MdSnackbar
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-snackbar", BuildPresentation());
    }
}

public sealed partial class MdAreaChart
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("awc-area-chart", BuildPresentation());
    }
}

public sealed partial class MdBarChart
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("awc-bar-chart", BuildPresentation());
    }
}

public sealed partial class MdLineChart
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("awc-line-chart", BuildPresentation());
    }
}

public sealed partial class MdPieChart
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("awc-pie-chart", BuildPresentation());
    }
}

public sealed partial class MdSparkline
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("awc-sparkline", BuildPresentation());
    }
}

public sealed partial class MdOrganizationChart
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("awc-organization-chart", Presentation(), children: SnapshotNodes());
    }
}
