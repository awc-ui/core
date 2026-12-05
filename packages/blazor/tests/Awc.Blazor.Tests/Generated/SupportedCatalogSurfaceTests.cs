using System.Diagnostics.CodeAnalysis;
using System.Reflection;
using Awc.Blazor.Components;
using Xunit;

namespace Awc.Blazor.Tests.Generated;

public sealed class SupportedCatalogSurfaceTests
{
    // Direct references intentionally compile without Experimental warning suppressions.
    // Keep this independent list exact: adding a component is a reviewed API decision.
    private static readonly Type[] Catalog =
    [
        typeof(MdAccordion), typeof(MdAccordionItem), typeof(MdAppBar), typeof(MdAreaChart),
        typeof(MdAutocomplete), typeof(MdAvatar), typeof(MdBadge), typeof(MdBarChart),
        typeof(MdBottomSheet), typeof(MdBreadcrumbItem), typeof(MdBreadcrumbs), typeof(MdButton),
        typeof(MdButtonGroup), typeof(MdCard), typeof(MdCheckbox), typeof(MdChip),
        typeof(MdColorPicker), typeof(MdDatePicker), typeof(MdDialog), typeof(MdDivider),
        typeof(MdFab), typeof(MdFabMenu), typeof(MdFabMenuItem), typeof(MdHead),
        typeof(MdIconButton), typeof(MdLineChart), typeof(MdList), typeof(MdListItem),
        typeof(MdLoadingIndicator), typeof(MdMenu), typeof(MdMenuItem), typeof(MdMenuItemGroup),
        typeof(MdMeter), typeof(MdMultiSelect), typeof(MdNavigationBar), typeof(MdNavigationRail),
        typeof(MdNavigationRailTab), typeof(MdNavigationTab), typeof(MdNumberField<>), typeof(MdOrganizationChart),
        typeof(MdOtpField), typeof(MdPieChart), typeof(MdProgressIndicator), typeof(MdRadio),
        typeof(MdRadioGroup), typeof(MdRating<>), typeof(MdSearch), typeof(MdSegmentedButton),
        typeof(MdSegmentedButtonSet), typeof(MdSelect<>), typeof(MdSelectOption), typeof(MdSideSheet),
        typeof(MdSkeleton), typeof(MdSlider<>), typeof(MdSnackbar), typeof(MdSparkline),
        typeof(MdSplitButton), typeof(MdStatusDot), typeof(MdStep), typeof(MdStepper),
        typeof(MdSubMenuItem), typeof(MdSwitch), typeof(MdTab), typeof(MdTabPanel),
        typeof(MdTabPanels), typeof(MdTable), typeof(MdTableBody), typeof(MdTableCell),
        typeof(MdTableContainer), typeof(MdTableExpandToggle), typeof(MdTableFoot), typeof(MdTableHead),
        typeof(MdTablePagination), typeof(MdTableRow), typeof(MdTableSortLabel), typeof(MdTableToolbar),
        typeof(MdTabs), typeof(MdTextField), typeof(MdTimePicker), typeof(MdToolbar),
        typeof(MdTooltip), typeof(MdTransferList),
    ];

    [Fact]
    public void TheExactImplementedCatalogCompilesWithoutExperimentalSuppression()
    {
        var exported = NamingCheck.ExportedComponents(typeof(MdTextField).Assembly);
        Assert.Equal(Catalog.OrderBy(type => type.FullName, StringComparer.Ordinal), exported);
    }

    [Fact]
    public void PublicTypesAndTheirDeclaredMembersRequireNoExperimentalSuppression()
    {
        foreach (var type in typeof(MdTextField).Assembly.GetExportedTypes())
        {
            Assert.Null(type.GetCustomAttribute<ExperimentalAttribute>());
            foreach (var member in type.GetMembers(BindingFlags.Public | BindingFlags.Instance | BindingFlags.Static | BindingFlags.DeclaredOnly))
                Assert.Null(member.GetCustomAttribute<ExperimentalAttribute>());
        }
    }
}
