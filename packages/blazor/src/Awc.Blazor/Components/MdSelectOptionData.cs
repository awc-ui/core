using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;

namespace Awc.Blazor.Components;

/// <summary>One item in the ordered option list of a Select.</summary>
/// <param name="Value">The model value represented by this option.</param>
public sealed record MdSelectOptionData<TValue>(TValue Value)
{
    /// <summary>The stable option identity. Defaults to the Core value, then the item's position.</summary>
    public string? Key { get; init; }

    /// <summary>The text displayed for this option.</summary>
    public string Label { get; init; } = "";

    /// <summary>Whether this option is unavailable for selection.</summary>
    public bool Disabled { get; init; }

    /// <summary>The leading Material Symbols glyph.</summary>
    public string Icon { get; init; } = "";

    /// <summary>The CSS color of the leading icon.</summary>
    public string IconColor { get; init; } = "";

    /// <summary>The secondary text displayed for this option.</summary>
    public string SupportingText { get; init; } = "";

    internal SelectOptionData ToCoreOption() =>
        new(Key, MdValueConverter<TValue>.Format(Value), Label ?? "", Disabled, Icon ?? "", IconColor ?? "", SupportingText ?? "");
}
