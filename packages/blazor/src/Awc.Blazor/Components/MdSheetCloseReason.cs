namespace Awc.Blazor.Components;

/// <summary>The native action that requested a sheet close.</summary>
public enum MdSheetCloseReason
{
    /// <summary>The Escape key while a modal sheet is open.</summary>
    Escape,
    /// <summary>A click on the scrim.</summary>
    Scrim,
    /// <summary>The built-in close button.</summary>
    CloseButton,
    /// <summary>A completed BottomSheet drag past its dismiss threshold.</summary>
    Drag,
}
