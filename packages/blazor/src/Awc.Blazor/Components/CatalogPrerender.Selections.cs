using Awc.Blazor.Internal.Components;
using Awc.Blazor.Prerendering;

namespace Awc.Blazor.Components;

public sealed partial class MdAccordion
{
    private TaskCompletionSource? _catalogRegistrationPass;
    internal override Task PreparePrerenderAsync()
    {
        if (ChildContent is null) return Task.CompletedTask;
        _catalogRegistrationPass = new(TaskCreationOptions.RunContinuationsAsynchronously);
        return _catalogRegistrationPass.Task;
    }

    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        var parameters = ReadParameters();
        return CatalogPrerender.Create("md-accordion", BuildPresentation(parameters),
            SelectionConverter.Instance.Write(parameters.Value),
            [.. CollectItems().Select(child => child.ToSnapshotChild())]);
    }
}

public sealed partial class MdStepper
{
    private TaskCompletionSource? _catalogRegistrationPass;
    internal override Task PreparePrerenderAsync()
    {
        if (ChildContent is null) return Task.CompletedTask;
        _catalogRegistrationPass = new(TaskCreationOptions.RunContinuationsAsynchronously);
        return _catalogRegistrationPass.Task;
    }

    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        var parameters = ReadParameters();
        return CatalogPrerender.Create("md-stepper", BuildPresentation(parameters),
            StepKeyConverter.Instance.Write(parameters.Value),
            [.. CollectSteps().Select(child => child.ToSnapshotChild())]);
    }
}

public sealed partial class MdSegmentedButtonSet
{
    private TaskCompletionSource? _catalogRegistrationPass;
    internal override Task PreparePrerenderAsync()
    {
        if (ChildContent is null) return Task.CompletedTask;
        _catalogRegistrationPass = new(TaskCreationOptions.RunContinuationsAsynchronously);
        return _catalogRegistrationPass.Task;
    }

    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        var parameters = ReadParameters();
        return CatalogPrerender.Create("md-segmented-button-set", BuildPresentation(parameters),
            SelectionConverter.Instance.Write(parameters.Value),
            [.. CollectSegments().Select(child => child.ToSnapshotChild())]);
    }
}

public sealed partial class MdMultiSelect
{
    private TaskCompletionSource? _catalogRegistrationPass;
    internal override Task PreparePrerenderAsync()
    {
        if (ChildContent is null) return Task.CompletedTask;
        _catalogRegistrationPass = new(TaskCreationOptions.RunContinuationsAsynchronously);
        return _catalogRegistrationPass.Task;
    }

    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        var parameters = ReadParameters();
        var options = CollectOptions();
        var validation = GetSelectionValidationMessage(parameters.Value, options, Disabled, Required);
        return CatalogPrerender.Create("md-multi-select", BuildPresentation(parameters, validation),
            SelectionConverter.Instance.Write(parameters.Value),
            [.. options.Select(child => child.ToSnapshotChild())]);
    }
}
