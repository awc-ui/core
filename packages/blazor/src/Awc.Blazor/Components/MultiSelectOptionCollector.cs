using Awc.Blazor.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;

namespace Awc.Blazor.Internal.Components;

internal sealed record MultiSelectOptionData(SelectOptionData Option)
{
    internal ChildEntry ToSnapshotChild() => new(Option.Value, Option.WriteSnapshotData());
}

/// <summary>Collects the options of one MultiSelect using Value as the wire key.</summary>
internal sealed class MultiSelectOptionCollector(Action? collectionChanged = null)
    : OrderedChildCollector<MultiSelectOptionData>(collectionChanged)
{
    internal RenderFragment RenderOptions(RenderFragment? childContent, Action? passCompleted = null) =>
        SelectOptionScope.MultiSelect.Wrap(RenderChildren<MdSelectOption>(childContent, static option => option, passCompleted));
}
