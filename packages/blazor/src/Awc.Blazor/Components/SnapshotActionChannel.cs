using System.Buffers;
using System.Globalization;
using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.JSInterop;

namespace Awc.Blazor.Internal.Components;

/// <summary>Attaches an interactive action shell and publishes its presentation snapshots.</summary>
internal sealed class SnapshotActionChannel(
    MdComponentBase component,
    IServiceProvider services,
    Func<JsonElement> buildPresentation,
    Func<CommandMessage, Task>? dispatchCommand,
    Func<Exception, Task> dispatchException,
    Action requestRender,
    Func<IReadOnlyList<ChildEntry>>? buildChildren = null,
    Func<NotificationMessage, Task>? dispatchNotification = null,
    ControlMethodExchange? methods = null) : IAsyncDisposable
{
    private JsControlChannel? _channel;
    private SnapshotMessage? _published;
    private bool _opening;
    private bool _retryAfterRender;
    private bool _disposed;

    internal static JsonElement CreatePresentation(
        IReadOnlyDictionary<string, object>? additionalAttributes, bool cancelClick, bool? disableEnhancedNavigation,
        Action<Utf8JsonWriter> writeProperties, Action<Utf8JsonWriter> writeSlots)
    {
        var attributes = new SortedDictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        string? cssClass = null;
        string? style = null;
        if (additionalAttributes is not null)
        {
            foreach (var (name, value) in additionalAttributes)
            {
                if (name.StartsWith("on", StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                var attribute = name.ToLowerInvariant();
                var text = value switch
                {
                    string str => str,
                    bool flag when attribute is "hidden" or "inert" or "itemscope" => flag ? "" : null,
                    bool flag => flag ? "true" : "false",
                    IFormattable formatted => formatted.ToString(null, CultureInfo.InvariantCulture),
                    _ => null,
                };
                if (text is null)
                {
                    continue;
                }

                switch (attribute)
                {
                    case "class": cssClass = text; break;
                    case "style": style = text; break;
                    default: attributes[name] = text; break;
                }
            }
        }

        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteString("class", cssClass ?? "");
            json.WriteString("style", style ?? "");
            if (cancelClick || disableEnhancedNavigation is true)
            {
                json.WriteStartObject("button");
                json.WriteBoolean("cancelClick", cancelClick);
                if (disableEnhancedNavigation is { } disabled)
                {
                    json.WriteBoolean("disableEnhancedNavigation", disabled);
                }
                json.WriteEndObject();
            }
            json.WriteStartObject("attributes");
            foreach (var (name, text) in attributes)
            {
                json.WriteString(name, text);
            }
            json.WriteEndObject();
            json.WriteStartObject("properties");
            writeProperties(json);
            json.WriteEndObject();
            writeSlots(json);
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return document.RootElement.Clone();
    }

    public string AttachId { get; } = Guid.NewGuid().ToString("N");

    public async Task AfterRenderAsync(bool firstRender)
    {
        if (_disposed || _opening)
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
        if ((!firstRender && !retry) || services.GetService<AwcLibraryModule>() is not { } library)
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
                // Early JS owns asset failure presentation and recovery.
                return;
            }

            if (_disposed)
            {
                return;
            }

            var handler = new ControlMessageHandler(component.Diagnostics, dispatchException,
                onCommand: dispatchCommand, onNotification: dispatchNotification,
                onMethodResult: methods is null ? null : methods.Receive);
            var channel = new JsControlChannel(module, component.ControlIdentity.Id.ToString("N"), handler, component.Diagnostics);
            _channel = channel;
            try
            {
                var result = await channel.ConnectAsync(library.EnvironmentName, ScriptVerbosity.Warning, AttachId);
                if (_disposed || result == ControlConnectResult.Disposed)
                {
                    return;
                }

                if (result == ControlConnectResult.Duplicate)
                {
                    await CloseAsync();
                    if (!_disposed && !retry)
                    {
                        component.ReplaceRejectedIdentity();
                        _retryAfterRender = true;
                    }

                    return;
                }

                // Flush updates that arrived while connection or the first snapshot was in flight.
                while (!_disposed && await PublishAsync(channel))
                {
                }

                if (!_disposed)
                {
                    methods?.Activate(channel);
                }
            }
            catch when (_disposed)
            {
            }
            catch (Exception error)
            {
                methods?.Close(error);
                await CloseAsync();
                throw;
            }
        }
        finally
        {
            _opening = false;
            if (_retryAfterRender)
            {
                requestRender();
            }
        }
    }

    internal async Task<bool> CallBooleanMethodAsync(string name, string? argument, CancellationToken cancellationToken)
    {
        var result = await CallMethodAsync(name, ControlMethodExchange.Arguments(argument), cancellationToken);
        if (result.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
        {
            throw new JSException($"Core returned an invalid result for {name}.");
        }

        return result.GetBoolean();
    }

    internal async Task CallVoidMethodAsync(string name, JsonElement args, CancellationToken cancellationToken)
    {
        var result = await CallMethodAsync(name, args, cancellationToken);
        if (result.ValueKind != JsonValueKind.Null)
        {
            throw new JSException($"Core returned an invalid result for {name}.");
        }
    }

    private async Task<JsonElement> CallMethodAsync(string name, JsonElement args, CancellationToken cancellationToken)
    {
        if (methods is null)
        {
            throw new InvalidOperationException("The action shell has no method transport.");
        }

        ObjectDisposedException.ThrowIf(_disposed, this);
        var guard = (services.GetService<IOptions<AwcBlazorOptions>>()?.Value.AssetFailureCeiling
            ?? new AwcBlazorOptions().AssetFailureCeiling) + TimeSpan.FromSeconds(5);
        JsControlChannel channel;
        using (var activation = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken))
        {
            activation.CancelAfter(guard);
            try
            {
                channel = await methods.GetChannelAsync(activation.Token);
            }
            catch (OperationCanceledException) when (activation.IsCancellationRequested && !cancellationToken.IsCancellationRequested)
            {
                throw new AwcMethodNotReadyException(name);
            }
        }

        return await methods.CallAsync(channel, name, args, guard, cancellationToken);
    }

    private async ValueTask<bool> PublishAsync(JsControlChannel channel)
    {
        var snapshot = new SnapshotMessage(0, 0, buildPresentation(), buildChildren?.Invoke());
        if (_published is { } published
            && JsonElement.DeepEquals(published.Presentation, snapshot.Presentation)
            && SameChildren(published.Children, snapshot.Children))
        {
            return false;
        }

        _published = snapshot;
        await channel.SendAsync(snapshot);
        return true;
    }

    private static bool SameChildren(IReadOnlyList<ChildEntry>? previous, IReadOnlyList<ChildEntry>? current)
    {
        if (ReferenceEquals(previous, current))
        {
            return true;
        }

        if (previous is null || current is null || previous.Count != current.Count)
        {
            return false;
        }

        for (var index = 0; index < previous.Count; index++)
        {
            var (previousKey, previousData) = previous[index];
            var (currentKey, currentData) = current[index];
            if (previousKey != currentKey || !JsonElement.DeepEquals(previousData, currentData))
            {
                return false;
            }
        }

        return true;
    }

    private async ValueTask CloseAsync()
    {
        var channel = _channel;
        _channel = null;
        if (channel is not null)
        {
            await channel.DisposeAsync();
        }
    }

    public async ValueTask DisposeAsync()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;
        _retryAfterRender = false;
        methods?.Close();
        await CloseAsync();
    }
}
