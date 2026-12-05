using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>Support is limited to Interactive Server rendering.</remarks>
public sealed partial class MdMeter : IAsyncDisposable
{
    private SnapshotActionChannel? _adapter;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <inheritdoc />
    protected override void OnParametersSet() => PrepareCatalogParameters();

    private void PrepareCatalogParameters()
    {
        if (string.IsNullOrWhiteSpace(Label))
        {
            Label = "Meter";
        }

        if (Density is < -4 or > 0)
        {
            throw new ArgumentOutOfRangeException(nameof(Density), Density, "Density must be between -4 and 0.");
        }

        ValidateFinite(Value, nameof(Value));
        ValidateFinite(Min, nameof(Min));
        ValidateFinite(Max, nameof(Max));
        ValidateFinite(Size, nameof(Size));
        ValidateFinite(Thickness, nameof(Thickness));
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (ControlIdentity.Interactive)
        {
            _adapter ??= new SnapshotActionChannel(this, Services, BuildPresentation, null,
                DispatchExceptionAsync, StateHasChanged);
        }

        RenderShell(builder, _adapter?.AttachId);
    }

    /// <inheritdoc />
    protected override Task OnAfterRenderAsync(bool firstRender) =>
        _adapter?.AfterRenderAsync(firstRender) ?? Task.CompletedTask;

    /// <inheritdoc />
    public ValueTask DisposeAsync()
    {
        Dispose();
        return _adapter?.DisposeAsync() ?? ValueTask.CompletedTask;
    }

    private JsonElement BuildPresentation() =>
        SnapshotActionChannel.CreatePresentation(AdditionalAttributes, false, null,
            WritePresentationProperties, WritePresentationSlots);

    private static void ValidateFinite(double value, string name)
    {
        if (!double.IsFinite(value))
        {
            throw new ArgumentOutOfRangeException(name, value, "Value must be finite.");
        }
    }

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);
}
