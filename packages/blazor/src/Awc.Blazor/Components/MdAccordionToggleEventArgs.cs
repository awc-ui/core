namespace Awc.Blazor.Components;

/// <summary>A completed user toggle from a browser-owned accordion.</summary>
/// <param name="Key">The stable key of the toggled item.</param>
/// <param name="Expanded">Whether the item is now expanded.</param>
/// <param name="ExpandedKeys">The resulting requested expansion keys.</param>
public sealed record MdAccordionToggleEventArgs(string Key, bool Expanded, IReadOnlyList<string> ExpandedKeys);
