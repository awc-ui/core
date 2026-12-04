using System.Buffers;
using System.Globalization;
using System.Text.Json;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;

namespace Awc.Blazor.Components;

public sealed partial class MdButton : IAsyncDisposable
{
    private JsControlChannel? _channel;
    private JsonElement _published;
    private string? _attachId;
    private object? _nativeClick;
    private bool _opening;
    private bool _retryAfterRender;
    private bool _disposed;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>
    /// Runs for each admitted button command, after earlier bound edits have reached the model.
    /// Use <see cref="OnMdClick"/> to receive the command's typed detail.
    /// </summary>
    /// <remarks>
    /// Core excludes hard-disabled buttons from pointer hit testing. Native Razor
    /// <c>@onclick</c> observes a DOM click that bubbles to the Shell, including a
    /// programmatically dispatched click, even if Core suppresses the command.
    /// Razor treats both attribute names as identical on the same tag. To use both
    /// callbacks, pass the native handler as <c>onclick</c> in <see cref="AdditionalAttributes"/>.
    /// </remarks>
    [Parameter] public EventCallback OnClick { get; set; }

    /// <summary>Vetoes button commands and their default action synchronously in the browser.</summary>
    [Parameter] public bool CancelClick { get; set; }

    /// <summary>Leaves eligible links with native anchor navigation instead of enhanced navigation.</summary>
    [Parameter] public bool DisableEnhancedNavigation { get; set; }

    /// <inheritdoc />
    public override Task SetParametersAsync(ParameterView parameters)
    {
        _nativeClick = null;
        foreach (var parameter in parameters)
        {
            // Razor passes @onclick as "onclick". Blazor's parameter binder is
            // case-insensitive, so capture it before it can overwrite OnClick.
            if (!parameter.Cascading && parameter.Name == "onclick")
            {
                _nativeClick = NativeClickHandler(parameter.Value);
                var regular = new Dictionary<string, object?>(StringComparer.Ordinal);
                foreach (var item in parameters)
                {
                    if (item.Name != "onclick")
                    {
                        regular.Add(item.Name, item.Value);
                    }
                }

                return base.SetParametersAsync(ParameterView.FromDictionary(regular));
            }
        }

        return base.SetParametersAsync(parameters);
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        var attachId = ControlIdentity.Interactive ? _attachId ??= Guid.NewGuid().ToString("N") : null;
        var click = _nativeClick;
        if (click is null && AdditionalAttributes is { } attributes)
        {
            foreach (var (name, value) in attributes)
            {
                if (string.Equals(name, "onclick", StringComparison.OrdinalIgnoreCase) && NativeClickHandler(value) is { } handler)
                {
                    click = handler;
                    break;
                }
            }
        }

        RenderShell(builder, attachId, click);
    }

    private static object? NativeClickHandler(object? value) =>
        value is EventCallback or EventCallback<MouseEventArgs> or MulticastDelegate ? value : null;

    /// <inheritdoc />
    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (_disposed || _opening || !RendererInfo.IsInteractive)
        {
            return;
        }

        if (_channel is { } open)
        {
            await PublishAsync(open);
            return;
        }

        var retry = _retryAfterRender;
        _retryAfterRender = false;
        if ((!firstRender && !retry) || Services.GetService<AwcLibraryModule>() is not { } library)
        {
            return;
        }

        _opening = true;
        try
        {
            IJSObjectReference module;
            try
            {
                module = await library.GetAsync();
            }
            catch (Exception error) when (error is JSException or JSDisconnectedException or TaskCanceledException)
            {
                // Early JS owns the asset failure presentation and reload action.
                return;
            }

            if (_disposed)
            {
                return;
            }

            var handler = new ControlMessageHandler(Diagnostics, DispatchExceptionAsync,
                onCommand: DispatchCommand, onNotification: DispatchNotification);
            var channel = new JsControlChannel(module, ControlIdentity.Id.ToString("N"), handler, Diagnostics);
            _channel = channel;
            try
            {
                var result = await channel.ConnectAsync(library.EnvironmentName, ScriptVerbosity.Warning, _attachId!);
                if (_disposed || result == ControlConnectResult.Disposed)
                {
                    return;
                }

                if (result == ControlConnectResult.Duplicate)
                {
                    await CloseAsync();
                    if (!_disposed && !retry)
                    {
                        ReplaceRejectedIdentity();
                        _retryAfterRender = true;
                    }

                    return;
                }

                // Parameter updates can arrive while connect or a snapshot is in flight.
                // Publish the latest presentation until there is no unsent state.
                while (!_disposed && await PublishAsync(channel))
                {
                }
            }
            catch when (_disposed)
            {
            }
            catch
            {
                await CloseAsync();
                throw;
            }
        }
        finally
        {
            _opening = false;
            if (_retryAfterRender)
            {
                StateHasChanged();
            }
        }
    }

    private async ValueTask<bool> PublishAsync(JsControlChannel channel)
    {
        var presentation = BuildPresentation();
        if (_published.ValueKind != JsonValueKind.Undefined && JsonElement.DeepEquals(_published, presentation))
        {
            return false;
        }

        _published = presentation;
        await channel.SendAsync(new SnapshotMessage(0, 0, presentation));
        return true;
    }

    private JsonElement BuildPresentation()
    {
        var attributes = new SortedDictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        string? cssClass = null;
        string? style = null;
        if (AdditionalAttributes is not null)
        {
            foreach (var (name, value) in AdditionalAttributes)
            {
                if (name.StartsWith("on", StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                var text = value switch
                {
                    string str => str,
                    bool flag => flag ? "true" : "false",
                    IFormattable formatted => formatted.ToString(null, CultureInfo.InvariantCulture),
                    _ => null,
                };
                if (text is null)
                {
                    continue;
                }

                switch (name.ToLowerInvariant())
                {
                    case "class": cssClass = text; break;
                    case "style": style = text; break;
                    default: attributes[name] = text; break;
                }
            }
        }

        if (DisableEnhancedNavigation)
        {
            attributes["data-enhance-nav"] = "false";
        }

        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteString("class", cssClass ?? "");
            json.WriteString("style", style ?? "");
            json.WriteStartObject("button");
            json.WriteBoolean("cancelClick", CancelClick);
            json.WriteBoolean("disableEnhancedNavigation", DisableEnhancedNavigation);
            json.WriteEndObject();
            json.WriteStartObject("attributes");
            foreach (var (name, text) in attributes)
            {
                json.WriteString(name, text);
            }
            json.WriteEndObject();
            json.WriteStartObject("properties");
            WritePresentationProperties(json);
            json.WriteEndObject();
            WritePresentationSlots(json);
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return document.RootElement.Clone();
    }

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);

    private Task DispatchCommand(CommandMessage message)
    {
        var detail = Member(message.Payload, "detail");
        if (message.Name != "mdClick" || message.ChildKey is not null
            || ReadString(detail, "value") is not { } value || ReadBoolean(detail, "toggle") is not { } toggle
            || ReadBoolean(detail, "selected") is not { } selected || ReadString(detail, "href") is not { } href
            || ReadString(detail, "target") is not { } target)
        {
            return Task.CompletedTask;
        }

        // The browser decided admission from the snapshot at activation time.
        // A new Disabled, Loading or CancelClick value cannot veto a queued command.
        var args = new MdButtonClickEventArgs { Value = value, Toggle = toggle, Selected = selected, Href = href, Target = target };
        return Task.WhenAll(InvokeTypedAsync(args), InvokeConvenienceAsync());

        async Task InvokeTypedAsync(MdButtonClickEventArgs detail) => await OnMdClick.InvokeAsync(detail);
        async Task InvokeConvenienceAsync() => await OnClick.InvokeAsync();
    }

    private Task DispatchNotification(NotificationMessage message)
    {
        var detail = Member(message.Payload, "detail");
        return message.Name == "mdChange" && message.ChildKey is null
            && ReadBoolean(detail, "selected") is { } selected && ReadString(detail, "value") is { } value
            ? OnMdChange.InvokeAsync(new MdButtonChangeEventArgs { Selected = selected, Value = value })
            : Task.CompletedTask;
    }

    private static JsonElement Member(JsonElement data, string name) =>
        data.ValueKind == JsonValueKind.Object && data.TryGetProperty(name, out var value) ? value : default;

    private static string? ReadString(JsonElement data, string name) =>
        Member(data, name) is { ValueKind: JsonValueKind.String } value ? value.GetString() : null;

    private static bool? ReadBoolean(JsonElement data, string name) => Member(data, name).ValueKind switch
    {
        JsonValueKind.True => true,
        JsonValueKind.False => false,
        _ => null,
    };

    private async ValueTask CloseAsync()
    {
        var channel = _channel;
        _channel = null;
        if (channel is not null)
        {
            await channel.DisposeAsync();
        }
    }

    /// <inheritdoc />
    public async ValueTask DisposeAsync()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;
        _retryAfterRender = false;
        Dispose();
        await CloseAsync();
    }
}
