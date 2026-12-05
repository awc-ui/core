using Awc.Blazor.Components;
using Microsoft.AspNetCore.Components;

namespace Awc.Blazor.Prototype.Components.Pages;

public partial class MdIconButtonExperimentalLab
{
    private bool _showButton = true;
    private bool _disabled;
    private bool _softDisabled;
    private bool _cancelClick;
    private bool _withHref;
    private bool _disableEnhancedNavigation;
    private bool _mirrorSelection;
    private bool _selected;
    private bool? _eventSelected;
    private int _commands;

    private RenderFragment RenderIconButton => builder =>
    {
        // Opt in only at the experimental fixture's typed call site.
#pragma warning disable AWC1111
        builder.OpenComponent<MdIconButton>(0);
        builder.AddComponentParameter(1, nameof(MdIconButton.Icon), "bookmark_border");
        builder.AddComponentParameter(2, nameof(MdIconButton.SelectedIcon), "bookmark");
        builder.AddComponentParameter(3, nameof(MdIconButton.Toggle), true);
        builder.AddComponentParameter(4, nameof(MdIconButton.Selected), _selected);
        builder.AddComponentParameter(5, nameof(MdIconButton.Disabled), _disabled);
        builder.AddComponentParameter(6, nameof(MdIconButton.SoftDisabled), _softDisabled);
        builder.AddComponentParameter(7, nameof(MdIconButton.CancelClick), _cancelClick);
        builder.AddComponentParameter(8, nameof(MdIconButton.Href), _withHref ? "/md-icon-button-experimental/next" : "");
        builder.AddComponentParameter(9, nameof(MdIconButton.DisableEnhancedNavigation), _disableEnhancedNavigation);
        builder.AddComponentParameter(10, nameof(MdIconButton.OnMdClick),
            EventCallback.Factory.Create<MdIconButtonClickEventArgs>(this, HandleMdClick));
#pragma warning restore AWC1111
        builder.AddComponentParameter(11, "aria-label", "Bookmark");
        builder.AddComponentParameter(12, "class", "lab-icon-button");
        builder.AddComponentParameter(13, "style", "--lab-icon-button-marker: 1");
        builder.AddComponentParameter(14, "data-cancel", _cancelClick);
        builder.AddComponentParameter(15, "data-disable-enhanced-navigation", _disableEnhancedNavigation);
        builder.AddComponentParameter(16, "data-assigned-selected", _mirrorSelection ? SelectionText(_selected) : "off");
        builder.CloseComponent();
    };

    private void EnableSelectionMirror()
    {
        _selected = _eventSelected ?? false;
        _mirrorSelection = true;
    }

    private void HandleMdClick(MdIconButtonClickEventArgs args)
    {
        _commands++;
        _eventSelected = args.Selected;
        if (_mirrorSelection)
        {
            _selected = args.Selected;
        }
    }

    private static string SelectionText(bool? selected) => selected switch
    {
        true => "true",
        false => "false",
        null => "none",
    };
}
