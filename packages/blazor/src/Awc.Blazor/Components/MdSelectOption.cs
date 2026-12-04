using Awc.Blazor.Internal.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

// The generated partial owns the Core parameters. This part registers their data with the nearest picker.
public sealed partial class MdSelectOption : ComponentBase, IDisposable
{
    private readonly SelectOptionRegistration _registration = new();
    private OrderedChildCollector<MultiSelectOptionData>? _multiCollector;

    /// <summary>
    /// The stable option identity. In MdSelect it defaults to Value, then position.
    /// In MdMultiSelect an explicit Key must equal Value.
    /// </summary>
    [Parameter] public string? Key { get; set; }

    [CascadingParameter] private SelectOptionScope? Scope { get; set; }
    [CascadingParameter] private SelectOptionCollector.RenderPass? CollectionPass { get; set; }
    [CascadingParameter] private MultiSelectOptionCollector.RenderPass? MultiCollectionPass { get; set; }

    internal SelectOptionRegistration Registration => _registration;

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        var option = new SelectOptionData(
            Key, Value ?? "", Label ?? "", Disabled, Icon ?? "", IconColor ?? "", SupportingText ?? "");
        if (ReferenceEquals(Scope, SelectOptionScope.MultiSelect))
        {
            _registration.Dispose();
            var pass = MultiCollectionPass;
            if (!ReferenceEquals(_multiCollector, pass?.Collector))
            {
                _multiCollector?.Unregister(this);
                _multiCollector = pass?.Collector;
            }

            pass?.Register(this, new(option));
        }
        else
        {
            UnregisterMultiSelect();
            _registration.Report(CollectionPass, option);
        }
    }

    /// <inheritdoc />
    public void Dispose()
    {
        _registration.Dispose();
        UnregisterMultiSelect();
    }

    private void UnregisterMultiSelect()
    {
        var collector = _multiCollector;
        _multiCollector = null;
        collector?.Unregister(this);
    }
}
