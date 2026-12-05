using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.JSInterop;

namespace Awc.Blazor.Internal.Interop;

/// <summary>Correlates method calls with one control connection on the renderer dispatcher.</summary>
internal sealed class ControlMethodExchange(string componentName)
{
    internal static JsonElement Arguments(string? message)
    {
        if (message is not null && !ProtocolValidator.IsWellFormed(message))
        {
            throw new ArgumentException("The method argument must be well-formed UTF-16.", nameof(message));
        }

        var buffer = new ArrayBufferWriter<byte>();
        using (var writer = new Utf8JsonWriter(buffer))
        {
            writer.WriteStartArray();
            if (message is not null)
            {
                writer.WriteStringValue(message);
            }
            writer.WriteEndArray();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return document.RootElement.Clone();
    }

    private readonly TaskCompletionSource<JsControlChannel?> _methodActivation =
        new(TaskCreationOptions.RunContinuationsAsynchronously);
    private readonly Dictionary<long, TaskCompletionSource<MethodResultMessage>> _methods = [];
    private long _nextMethodCorrelation;
    private Exception? _methodCloseReason;

    internal void Activate(JsControlChannel channel) => _methodActivation.TrySetResult(channel);

    internal async Task<JsControlChannel> GetChannelAsync(CancellationToken cancellationToken)
    {
        var channel = await _methodActivation.Task.WaitAsync(cancellationToken);
        cancellationToken.ThrowIfCancellationRequested();
        return channel ?? throw _methodCloseReason ?? new ObjectDisposedException(componentName);
    }

    internal async Task<JsonElement> CallAsync(JsControlChannel channel, string name, JsonElement args,
        TimeSpan transportGuard, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if (_methodCloseReason is not null || !ReferenceEquals(channel, await GetChannelAsync(cancellationToken)))
        {
            throw _methodCloseReason ?? new ObjectDisposedException(componentName);
        }
        // Correlations are monotonically increasing and scoped to this channel's callback.
        var id = ++_nextMethodCorrelation;
        var waiter = new TaskCompletionSource<MethodResultMessage>(TaskCreationOptions.RunContinuationsAsynchronously);
        _methods.Add(id, waiter);
        try
        {
            _ = SendMethodAsync(channel, new MethodCallMessage(id, name, args), waiter);
            // The browser owns readiness. This later guard covers a missing interop result.
            var reply = await waiter.Task.WaitAsync(transportGuard, cancellationToken);
            return reply.Status switch
            {
                MethodResultStatus.Ok => reply.Result,
                MethodResultStatus.NotReady => throw new AwcMethodNotReadyException(name),
                _ => throw new JSException($"Core could not invoke '{name}'."),
            };
        }
        finally
        {
            _methods.Remove(id);
            // A caller can leave while the interop send is still settling.
            waiter.TrySetCanceled();
            _ = waiter.Task.Exception;
        }
    }

    private static async Task SendMethodAsync(JsControlChannel channel, MethodCallMessage request,
        TaskCompletionSource<MethodResultMessage> waiter)
    {
        try
        {
            await channel.SendAsync(request);
        }
        catch (Exception error)
        {
            waiter.TrySetException(error);
        }
    }

    internal void Receive(MethodResultMessage result)
    {
        if (_methods.Remove(result.CorrelationId, out var waiter))
        {
            waiter.TrySetResult(result);
        }
    }

    internal void Close(Exception? reason = null)
    {
        _methodCloseReason ??= reason ?? new ObjectDisposedException(componentName);
        _methodActivation.TrySetResult(null);
        foreach (var waiter in _methods.Values)
        {
            waiter.TrySetException(_methodCloseReason);
        }

        _methods.Clear();
    }
}
