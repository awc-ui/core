using System.Text.Json.Serialization;
using Awc.Blazor.Internal.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>A registration-only action declared directly inside MdFabMenu.</remarks>
public sealed partial class MdFabMenuItem : IDisposable
{
    private readonly string _instance = Guid.NewGuid().ToString("N");
    private OrderedChildCollector<FabMenuItemRegistration>? _collector;

    [CascadingParameter] private OrderedChildCollector<FabMenuItemRegistration>.RenderPass? CollectionPass { get; set; }

    /// <summary>A unique key within the menu that remains the same across reorder.</summary>
    [Parameter, EditorRequired] public string Key { get; set; } = "";

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (CollectionPass is not { } pass)
            throw new InvalidOperationException("MdFabMenuItem must be declared directly in an MdFabMenu.");
        if (!ReferenceEquals(_collector, pass.Collector))
        {
            Dispose();
            _collector = pass.Collector;
        }

        if (string.IsNullOrWhiteSpace(Label))
            throw new InvalidOperationException("MdFabMenuItem requires a Label.");
        if (Density is < -4 or > 0) throw new ArgumentOutOfRangeException(nameof(Density));

        pass.Register(this, new(Key, new(_instance, Label, Icon ?? "", Density, Disabled, SoftDisabled), OnMdClick));
    }

    /// <inheritdoc />
    public void Dispose()
    {
        var collector = _collector;
        _collector = null;
        collector?.Unregister(this);
    }
}

internal sealed record FabMenuItemRegistration(string Key, FabMenuItemProjection Projection, EventCallback OnClick);
internal sealed record FabMenuItemProjection(string Instance, string Label, string Icon, int Density, bool Disabled, bool SoftDisabled);

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(FabMenuItemProjection))]
internal sealed partial class FabMenuItemJsonContext : JsonSerializerContext;
