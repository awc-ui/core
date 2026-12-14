using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Prerendering;

namespace Awc.Blazor.Components;

public sealed partial class MdBreadcrumbs
{
    private TaskCompletionSource? _catalogRegistrationPass;
    internal override Task PreparePrerenderAsync()
    {
        if (ChildContent is null || Items is not null) return Task.CompletedTask;
        _catalogRegistrationPass = new(TaskCreationOptions.RunContinuationsAsynchronously);
        return _catalogRegistrationPass.Task;
    }

    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-breadcrumbs", BuildPresentation(), children: CollectItems());
    }
}

public sealed partial class MdList
{
    private TaskCompletionSource? _catalogRegistrationPass;
    internal override Task PreparePrerenderAsync()
    {
        if (ChildContent is null || Items is not null) return Task.CompletedTask;
        _catalogRegistrationPass = new(TaskCreationOptions.RunContinuationsAsynchronously);
        return _catalogRegistrationPass.Task;
    }

    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-list", BuildPresentation(), children: CollectRows());
    }
}

public sealed partial class MdNavigationBar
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
        PrepareCatalogParameters();
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            foreach (var property in BuildPresentation().EnumerateObject()) property.WriteTo(json);
            // Trusted catalog context; never derived from consumer attributes.
            json.WriteStartObject("navigation");
            json.WriteString("currentUri", Navigation.Uri);
            json.WriteString("baseUri", Navigation.BaseUri);
            json.WriteEndObject();
            json.WriteEndObject();
        }
        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return CatalogPrerender.Create("awc-navigation-bar", document.RootElement, children: BuildChildren());
    }
}

public sealed partial class MdNavigationRail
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

        return CatalogPrerender.Create("awc-navigation-rail", BuildPresentation(), children: BuildChildren());
    }
}

public sealed partial class MdFabMenu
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
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-fab-menu", BuildPresentation(), children: BuildChildren());
    }
}

public sealed partial class MdMenu
{
    private TaskCompletionSource? _catalogRegistrationPass;
    internal override async Task PreparePrerenderAsync()
    {
        if (ChildContent is null) return;
        _catalogRegistrationPass = new(TaskCreationOptions.RunContinuationsAsynchronously);
        await _catalogRegistrationPass.Task;
        await Task.WhenAll(_children.DeclaredChildren.Select(child => child.PrerenderReady));
    }

    internal override AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        PrepareCatalogParameters();
        return CatalogPrerender.Create("awc-menu", BuildPresentation(), children: MenuRegistration.Layout(_children.DeclaredChildren));
    }
}
