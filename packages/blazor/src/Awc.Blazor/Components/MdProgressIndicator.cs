using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>
/// Support is limited to Interactive Server rendering.
/// Set <see cref="Complete"/> on a mounted determinate indicator to request Core's completion
/// animation. Completion is terminal. Change the Razor key to start another operation.
/// </remarks>
public sealed partial class MdProgressIndicator : IAsyncDisposable
{
    private SnapshotActionChannel? _adapter;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <inheritdoc />
    protected override void OnParametersSet() => PrepareCatalogParameters();

    private void PrepareCatalogParameters()
    {
        Label = string.IsNullOrWhiteSpace(Label) ? "Progress" : Label.Trim();
        if (Density is < -4 or > 0)
        {
            throw new ArgumentOutOfRangeException(nameof(Density), Density, "Density must be between -4 and 0.");
        }

        ValidateNumber(Value, nameof(Value), true, "Value must be finite.");
        ValidateNumber(Max, nameof(Max), Max > 0, "Max must be finite and positive.");
        ValidateNumber(Thickness, nameof(Thickness), Thickness > 0, "Thickness must be finite and positive.");
        ValidateNumber(Size, nameof(Size), Size >= 0, "Size must be finite and nonnegative.");
        ValidateNumber(WaveAmplitude, nameof(WaveAmplitude), WaveAmplitude >= 0, "WaveAmplitude must be finite and nonnegative.");
        ValidateNumber(WaveLength, nameof(WaveLength), WaveLength >= 0, "WaveLength must be finite and nonnegative.");
        ValidateNumber(WaveSpeed, nameof(WaveSpeed), WaveSpeed >= 0, "WaveSpeed must be finite and nonnegative.");
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (ControlIdentity.Interactive)
        {
            _adapter ??= new SnapshotActionChannel(this, Services, BuildPresentation, DispatchCommand,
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

    private Task DispatchCommand(CommandMessage message) =>
        message.Name == "mdComplete" && message.ChildKey is null &&
        message.Payload.ValueKind == JsonValueKind.Object &&
        message.Payload.TryGetProperty("detail", out var detail) && detail.ValueKind == JsonValueKind.Object &&
        !detail.EnumerateObject().MoveNext()
            ? OnComplete.InvokeAsync()
            : Task.CompletedTask;

    private static void ValidateNumber(double value, string name, bool inRange, string message)
    {
        if (!double.IsFinite(value) || !inRange)
        {
            throw new ArgumentOutOfRangeException(name, value, message);
        }
    }

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);
}
