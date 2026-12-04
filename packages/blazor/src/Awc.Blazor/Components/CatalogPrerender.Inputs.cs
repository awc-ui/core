using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Prerendering;

namespace Awc.Blazor.Components;

// Values use the same converters and presentation builders as the live bindings.
public sealed partial class MdNumberField<TValue>
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        var parameters = ReadParameters();
        return CatalogPrerender.Create("md-number-field", BuildPresentation(parameters), Converter.Write(parameters.Value));
    }
}

public sealed partial class MdSlider<TValue>
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        var parameters = ReadParameters();
        return CatalogPrerender.Create("md-slider", BuildPresentation(parameters), Converter.Write(parameters.Value));
    }
}

public sealed partial class MdRating<TValue>
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        var parameters = ReadParameters();
        return CatalogPrerender.Create("md-rating", BuildPresentation(parameters), Converter.Write(parameters.Value));
    }
}

public sealed partial class MdColorPicker
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        var parameters = ReadParameters();
        return CatalogPrerender.Create("md-color-picker", BuildPresentation(parameters), Converter.Write(parameters.Value));
    }
}

public sealed partial class MdDatePicker
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        var parameters = ReadParameters();
        return CatalogPrerender.Create("md-date-picker", BuildPresentation(parameters), Converter.Write(parameters.Value));
    }
}

public sealed partial class MdTimePicker
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        var parameters = ReadParameters();
        return CatalogPrerender.Create("md-time-picker", BuildPresentation(parameters), Converter.Write(parameters.Value));
    }
}

public sealed partial class MdOtpField
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        var parameters = ReadParameters();
        return CatalogPrerender.Create("md-otp-field", BuildPresentation(parameters), MdValueConverter<string>.Instance.Write(parameters.Value));
    }
}

public sealed partial class MdSwitch
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        var parameters = ReadParameters();
        return CatalogPrerender.Create("md-switch", BuildPresentation(parameters), SelectedConverter.Instance.Write(parameters.Value));
    }
}

public sealed partial class MdSearch
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        var parameters = ReadParameters();
        return CatalogPrerender.Create("md-search", BuildPresentation(parameters), MdValueConverter<string>.Instance.Write(parameters.Value));
    }
}

public sealed partial class MdAutocomplete
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        var parameters = ReadParameters();
        return CatalogPrerender.Create("md-autocomplete", BuildPresentation(parameters), MdValueConverter<string>.Instance.Write(parameters.Value),
            children: [.. CollectOptions().Select(option => new ChildEntry(option.Key, option.Data.WriteSnapshotData()))]);
    }
}

public sealed partial class MdTransferList
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        var parameters = ReadParameters();
        return CatalogPrerender.Create("md-transfer-list", BuildPresentation(parameters), SelectionConverter.Instance.Write(parameters.Value));
    }
}
