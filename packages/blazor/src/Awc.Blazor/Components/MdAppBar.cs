using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <remarks>Interactive Server support without prerendering.</remarks>
public sealed partial class MdAppBar : IAsyncDisposable
{
    private SnapshotActionChannel? _adapter;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <inheritdoc />
    protected override Task OnInitializedAsync()
    {
        if (RendererInfo.IsInteractive && RendererInfo.Name != "Server")
        {
            throw new InvalidOperationException("MdAppBar requires Interactive Server.");
        }

        return base.OnInitializedAsync();
    }

    /// <inheritdoc />
    protected override void OnParametersSet() => PrepareCatalogParameters();

    private void PrepareCatalogParameters()
    {
        if (Density is < -4 or > 0)
        {
            throw new ArgumentOutOfRangeException(nameof(Density), Density, "Density must be between -4 and 0.");
        }

        if (!string.IsNullOrWhiteSpace(LeadingIcon) && string.IsNullOrWhiteSpace(LeadingIconLabel))
        {
            throw new ArgumentException("LeadingIconLabel is required when a leading icon is supplied.", nameof(LeadingIconLabel));
        }

        Headline ??= "";
        Subtitle ??= "";
        LeadingIcon = string.IsNullOrWhiteSpace(LeadingIcon) ? "" : LeadingIcon;
        LeadingIconLabel ??= "";
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (ControlIdentity.Interactive)
        {
            _adapter ??= new SnapshotActionChannel(this, Services, BuildPresentation, DispatchCommand,
                DispatchExceptionAsync, StateHasChanged);
        }

        IReadOnlyList<KeyValuePair<string, object>>? layout = null;
        if (_adapter is not null || !RendererInfo.IsInteractive)
        {
            layout =
            [
                new("data-awc-app-bar-layout", ToCoreLiteral(Variant)),
                new("data-awc-app-bar-headline", Headline.Length > 0),
                new("data-awc-app-bar-subtitle", Subtitle.Length > 0),
                new("density", Density),
            ];
        }

        RenderShell(builder, _adapter?.AttachId, layoutAttributes: layout);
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

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);

    private Task DispatchCommand(CommandMessage message) =>
        message.Name == "mdLeadingClick" && message.ChildKey is null
            ? OnMdLeadingClick.InvokeAsync(new())
            : Task.CompletedTask;
}
