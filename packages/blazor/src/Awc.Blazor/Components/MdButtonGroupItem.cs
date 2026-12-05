namespace Awc.Blazor.Components;

/// <summary>A text or icon button in a button group.</summary>
/// <param name="Value">The nonempty, unique key reported in the group selection.</param>
/// <param name="Label">The nonempty visible label, or accessible name for an icon-only button.</param>
public sealed record MdButtonGroupItem(string Value, string Label)
{
    /// <summary>The optional icon name. Required for icon-only buttons.</summary>
    public string? Icon { get; init; }

    /// <summary>Renders an icon button with <see cref="Label"/> as its accessible name.</summary>
    public bool IconOnly { get; init; }

    /// <summary>Disables the button.</summary>
    public bool Disabled { get; init; }

    /// <summary>Sets the selection when the item is inserted.</summary>
    public bool InitiallySelected { get; init; }
}
