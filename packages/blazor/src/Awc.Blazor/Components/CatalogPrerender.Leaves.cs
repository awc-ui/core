using Awc.Blazor.Internal.Components;
using Awc.Blazor.Prerendering;

namespace Awc.Blazor.Components;

// Initial SSR uses the same typed projections as the live action channels.
public sealed partial class MdAvatar
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("md-avatar", BuildPresentation());
    }
}

public sealed partial class MdBadge
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("md-badge", BuildPresentation());
    }
}

public sealed partial class MdButtonGroup
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("md-button-group", BuildPresentation(), children: _children);
    }
}

public sealed partial class MdChip
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("md-chip", BuildPresentation());
    }
}

public sealed partial class MdDivider
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("md-divider", BuildPresentation());
    }
}

public sealed partial class MdFab
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("md-fab", BuildPresentation());
    }
}

public sealed partial class MdIconButton
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("md-icon-button", BuildPresentation());
    }
}

public sealed partial class MdLoadingIndicator
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("md-loading-indicator", BuildPresentation());
    }
}

public sealed partial class MdMeter
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("md-meter", BuildPresentation());
    }
}

public sealed partial class MdProgressIndicator
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("md-progress-indicator", BuildPresentation());
    }
}

public sealed partial class MdSkeleton
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("md-skeleton", BuildPresentation());
    }
}

public sealed partial class MdSplitButton
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("md-split-button", BuildPresentation());
    }
}

public sealed partial class MdStatusDot
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("md-status-dot", BuildPresentation());
    }
}

public sealed partial class MdCard
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("md-card", BuildPresentation());
    }
}

public sealed partial class MdAppBar
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("md-app-bar", BuildPresentation());
    }
}

public sealed partial class MdToolbar
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("md-toolbar", BuildPresentation(), children: _children);
    }
}

public sealed partial class MdTooltip
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("md-tooltip", BuildPresentation());
    }
}

public sealed partial class MdDialog
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("md-dialog", BuildPresentation(), children: PreviewState());
    }
}

public sealed partial class MdBottomSheet
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("md-bottom-sheet", BuildPresentation(), children: PreviewState());
    }
}

public sealed partial class MdSideSheet
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("md-side-sheet", BuildPresentation(), children: PreviewState());
    }
}

public sealed partial class MdSnackbar
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("md-snackbar", BuildPresentation());
    }
}

public sealed partial class MdAreaChart
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("md-area-chart", BuildPresentation());
    }
}

public sealed partial class MdBarChart
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("md-bar-chart", BuildPresentation());
    }
}

public sealed partial class MdLineChart
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("md-line-chart", BuildPresentation());
    }
}

public sealed partial class MdPieChart
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("md-pie-chart", BuildPresentation());
    }
}

public sealed partial class MdSparkline
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("md-sparkline", BuildPresentation());
    }
}

public sealed partial class MdOrganizationChart
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        return CatalogPrerender.Create("md-organization-chart", Presentation(), children: SnapshotNodes());
    }
}
