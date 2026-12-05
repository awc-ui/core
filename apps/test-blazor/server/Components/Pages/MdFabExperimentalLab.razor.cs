using Awc.Blazor.Components;
using Microsoft.AspNetCore.Components;

namespace Awc.Blazor.Prototype.Components.Pages;

public partial class MdFabExperimentalLab
{
    private readonly TaskCompletionSource _releaseCommands = new(TaskCreationOptions.RunContinuationsAsynchronously);
    private bool _showFab = true;
    private bool _disabled;
    private bool _softDisabled;
    private bool _cancelClick;
    private bool? _extended;
    private int _commands;
    private int _completedCommands;

    private RenderFragment RenderFab => builder =>
    {
        // Opt in only at the experimental fixture's typed call site.
#pragma warning disable AWC1110
        builder.OpenComponent<MdFab>(0);
        builder.AddComponentParameter(1, nameof(MdFab.Label), "Create");
        builder.AddComponentParameter(2, nameof(MdFab.Icon), "add");
        builder.AddComponentParameter(3, nameof(MdFab.Disabled), _disabled);
        builder.AddComponentParameter(4, nameof(MdFab.SoftDisabled), _softDisabled);
        builder.AddComponentParameter(5, nameof(MdFab.CancelClick), _cancelClick);
        builder.AddComponentParameter(6, nameof(MdFab.Extended), _extended);
        builder.AddComponentParameter(7, nameof(MdFab.OnMdClick), EventCallback.Factory.Create<MdFabClickEventArgs>(this, HandleMdClick));
#pragma warning restore AWC1110
        builder.AddComponentParameter(8, "class", "lab-fab");
        builder.AddComponentParameter(9, "style", "--lab-fab-marker: 1");
        builder.AddComponentParameter(10, "data-cancel", _cancelClick);
        builder.CloseComponent();
    };

    private async Task HandleMdClick(EventArgs args)
    {
        _commands++;
        await _releaseCommands.Task;
        _completedCommands++;
    }
}
