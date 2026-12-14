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
        return CatalogPrerender.Create("awc-number-field", BuildPresentation(parameters), Converter.Write(parameters.Value));
    }
}

public sealed partial class MdSlider<TValue>
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        var parameters = ReadParameters();
        return CatalogPrerender.Create("awc-slider", BuildPresentation(parameters), Converter.Write(parameters.Value));
    }
}

public sealed partial class MdRating<TValue>
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        var parameters = ReadParameters();
        return CatalogPrerender.Create("awc-rating", BuildPresentation(parameters), Converter.Write(parameters.Value));
    }
}

public sealed partial class MdColorPicker
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        var parameters = ReadParameters();
        return CatalogPrerender.Create("awc-color-picker", BuildPresentation(parameters), Converter.Write(parameters.Value));
    }
}

public sealed partial class MdDatePicker
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        var parameters = ReadParameters();
        return CatalogPrerender.Create("awc-date-picker", BuildPresentation(parameters), Converter.Write(parameters.Value));
    }
}

public sealed partial class MdTimePicker
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        var parameters = ReadParameters();
        return CatalogPrerender.Create("awc-time-picker", BuildPresentation(parameters), Converter.Write(parameters.Value));
    }
}

public sealed partial class MdOtpField
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        var parameters = ReadParameters();
        return CatalogPrerender.Create("awc-otp-field", BuildPresentation(parameters), MdValueConverter<string>.Instance.Write(parameters.Value));
    }
}

public sealed partial class MdSwitch
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        var parameters = ReadParameters();
        return CatalogPrerender.Create("awc-switch", BuildPresentation(parameters), SelectedConverter.Instance.Write(parameters.Value));
    }
}

public sealed partial class MdSearch
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        var parameters = ReadParameters();
        return CatalogPrerender.Create("awc-search", BuildPresentation(parameters), MdValueConverter<string>.Instance.Write(parameters.Value));
    }
}

public sealed partial class MdAutocomplete
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        var parameters = ReadParameters();
        return CatalogPrerender.Create("awc-autocomplete", BuildPresentation(parameters), MdValueConverter<string>.Instance.Write(parameters.Value),
            children: [.. CollectOptions().Select(option => new ChildEntry(option.Key, option.Data.WriteSnapshotData()))]);
    }
}

public sealed partial class MdTransferList
{
    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        var parameters = ReadParameters();
        return CatalogPrerender.Create("awc-transfer-list", BuildPresentation(parameters), SelectionConverter.Instance.Write(parameters.Value));
    }
}
