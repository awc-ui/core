using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>Interactive Server.</remarks>
public sealed partial class MdBarChart : IAsyncDisposable
{
    private static readonly JsonElement NoMethodArgs = ChartActionBinding.NoMethodArgs;
    private ChartActionBinding? _binding;
    private bool _disposed;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (!RendererInfo.IsInteractive)
        {
            RenderShell(builder, layoutAttributes: ChartActionBinding.Layout(Height));
            return;
        }

        if (RendererInfo is not { IsInteractive: true, Name: "Server" }) return;

        _binding ??= new(this, Services, BuildPresentation, DispatchCommand, DispatchExceptionAsync, StateHasChanged);
        RenderShell(builder, _binding.AttachId, layoutAttributes: ChartActionBinding.Layout(Height));
    }

    /// <inheritdoc />
    protected override Task OnAfterRenderAsync(bool firstRender) =>
        _binding?.AfterRenderAsync(firstRender) ?? Task.CompletedTask;

    private JsonElement BuildPresentation() =>
        SnapshotActionChannel.CreatePresentation(AdditionalAttributes, false, null,
            WritePresentationProperties, WritePresentationSlots);

    private Task DispatchCommand(CommandMessage message) => InvokeAsync(() =>
    {
        if (_disposed) return Task.CompletedTask;
        if (message.Name == "mdBarClick" && ChartActionBinding.ReadIndex(message.Payload, "dataIndex", out var index) &&
            ChartActionBinding.ReadPoint(message.Payload, out var series, out var value))
            return OnMdBarClick.InvokeAsync(new() { DataIndex = index, SeriesIndex = series, Value = value });
        if (message.Name == "mdZoom" && ChartActionBinding.ReadZoom(message.Payload, out var start, out var end, out var reset))
            return OnMdZoom.InvokeAsync(new() { StartIndex = start, EndIndex = end, Reset = reset });
        return Task.CompletedTask;
    });

    private Task CallVoidMethodAsync(string name, JsonElement args, CancellationToken cancellationToken) =>
        InvokeAsync(() =>
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            var binding = _binding ?? throw new InvalidOperationException("The chart is not interactive.");
            return binding.CallAsync(name, args, cancellationToken);
        });

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);

    /// <inheritdoc />
    public ValueTask DisposeAsync()
    {
        if (_disposed) return ValueTask.CompletedTask;
        _disposed = true;
        Dispose();
        return _binding?.DisposeAsync() ?? ValueTask.CompletedTask;
    }
}
