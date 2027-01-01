using System.Diagnostics.CodeAnalysis;
using System.Diagnostics.Metrics;
using System.Text;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Protocol;
using Microsoft.JSInterop;

namespace Awc.Blazor.Internal.Interop;

internal enum ControlConnectResult { Connected, Duplicate, Disposed }

/// <summary>
/// The .NET end of one control's channel over JS interop (AD-6, AD-22). Messages cross as JSON
/// strings from <see cref="ProtocolCodec"/>. A large Edit can carry the same JSON as a UTF-8
/// <see cref="IJSStreamReference"/> to avoid a single oversized interop message.
/// </summary>
/// <remarks>
/// <para>
/// Each connect creates a connection id (a GUID in "N" format) that every module call carries, so
/// the script delivers this channel's messages and disconnect only while it is the control's
/// current connection; a replacement channel for the same control is never fed or closed by this
/// one.
/// </para>
/// <para>
/// The channel owns the control's <c>stateVersion</c>: <c>connected</c> is 1, and every later
/// message, whether sent or returned as a reply, gets the next value in creation order. Input from
/// the script is untrusted (Server mode): anything outside the catalog, or an Edit for another
/// control, is dropped. The first drop is reported as <c>ProtocolMessageRejected</c> naming the
/// failing member; later ones are counted and reported once, as <c>ProtocolMessagesSuppressed</c>,
/// when the channel is disposed. Every call runs on the renderer's dispatcher, so the channel takes
/// no locks.
/// </para>
/// </remarks>
internal sealed class JsControlChannel : IControlChannel, IAsyncDisposable
{
    internal const string ConnectIdentifier = "connect";
    internal const string ReceiveIdentifier = "receive";
    internal const string DisconnectIdentifier = "disconnect";

    /// <summary>
    /// The last <c>connect</c> argument, from <c>runtimes</c> in <c>interop.json</c>: <c>"webAssembly"</c>
    /// when .NET runs in the browser, otherwise <c>"server"</c>. The script keeps one delivery queue per
    /// runtime key (Story 1.15).
    /// </summary>
    internal static string RuntimeKey => RuntimeKeyFor(OperatingSystem.IsBrowser());

    internal static string RuntimeKeyFor(bool isBrowser) => isBrowser ? "webAssembly" : "server";

    private static readonly TimeSpan ProductInteropCeiling = TimeSpan.FromSeconds(10);
    private const int MaxEditStreamBytes = 256 * 1024;
    private static readonly UTF8Encoding StrictUtf8 = new(encoderShouldEmitUTF8Identifier: false, throwOnInvalidBytes: true);
    private static readonly Meter InteropMeter = new("Awc.Blazor.Interop");
    private static int _activeProductReferences;

    static JsControlChannel() => InteropMeter.CreateObservableGauge(
        "awc.blazor.interop.references.active", () => Volatile.Read(ref _activeProductReferences),
        unit: "{reference}", description: "Active managed references held by interactive AWC control channels.");

    private readonly IJSObjectReference _module;
    private readonly string _controlId;
    private readonly IControlChannelHandler _handler;
    private readonly IAwcDiagnostics _diagnostics;
    private DotNetObjectReference<JsControlChannel>? _reference;
    private string? _connectionId;
    private Task? _productConnecting;
    private CancellationTokenSource? _editStreamRead;
    private CancellationTokenSource? _detachedEditStreamRead;
    private ((long Generation, long Revision, long Sequence) Coordinates, bool Streamed)? _latestAcceptedEdit;
    private bool _isProduct;
    private long _stateVersion;
    private bool _disposed;
    private bool _rejectionReported;
    private int _suppressedRejections;

    /// <param name="module">The Library script module; shared by every channel, so the channel never disposes it.</param>
    /// <param name="controlId">The Control identity: 32 lowercase hex digits (AD-8).</param>
    /// <param name="handler">Processes incoming messages from the control.</param>
    /// <param name="diagnostics">Reports interop and protocol failures.</param>
    public JsControlChannel(IJSObjectReference module, string controlId, IControlChannelHandler handler, IAwcDiagnostics diagnostics)
    {
        ArgumentNullException.ThrowIfNull(module);
        ArgumentNullException.ThrowIfNull(handler);
        ArgumentNullException.ThrowIfNull(diagnostics);
        if (!ProtocolValidator.IsControlId(controlId))
        {
            throw new ArgumentException("A Control identity is 32 lowercase hex digits.", nameof(controlId));
        }

        _module = module;
        _controlId = controlId;
        _handler = handler;
        _diagnostics = diagnostics;
    }

    /// <summary>
    /// Opens the script end under a new connection id with a <c>connected</c> message, which gets
    /// state version 1. When the interop call fails, the channel is left unconnected and the failure
    /// is rethrown, so a later call can connect again. A no-op once disposed.
    /// </summary>
    /// <exception cref="InvalidOperationException">The channel is already connected.</exception>
    /// <exception cref="ArgumentException"><paramref name="environment"/> is empty or <paramref name="verbosity"/> is undefined.</exception>
    // The five-argument port is the internal delivery peer exercised by the 1.14 fixtures.
    public async ValueTask ConnectAsync(string environment, ScriptVerbosity verbosity) =>
        _ = await ConnectCoreAsync(environment, verbosity, attachId: null);

    /// <summary>Opens the product channel for one interactive Shell locator.</summary>
    public ValueTask<ControlConnectResult> ConnectAsync(string environment, ScriptVerbosity verbosity, string attachId)
    {
        if (!ProtocolValidator.IsControlId(attachId))
        {
            throw new ArgumentException("An interactive Shell locator is 32 lowercase hex digits.", nameof(attachId));
        }

        return ConnectCoreAsync(environment, verbosity, attachId);
    }

    [DynamicDependency(DynamicallyAccessedMemberTypes.PublicMethods, typeof(JsControlChannel))]
    private async ValueTask<ControlConnectResult> ConnectCoreAsync(string environment, ScriptVerbosity verbosity, string? attachId)
    {
        if (_disposed)
        {
            return ControlConnectResult.Disposed;
        }

        if (_reference is not null || _productConnecting is not null)
        {
            throw new InvalidOperationException("The control channel is already connected.");
        }

        var json = ProtocolCodec.Serialize(new ConnectedMessage(environment, verbosity) { StateVersion = 1 });
        var reference = DotNetObjectReference.Create(this);
        var connectionId = Guid.NewGuid().ToString("N");
        (_reference, _connectionId, _stateVersion) = (reference, connectionId, 1);
        _latestAcceptedEdit = null;
        _isProduct = attachId is not null;
        if (_isProduct)
        {
            Interlocked.Increment(ref _activeProductReferences);
        }
        var settled = _isProduct ? new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously) : null;
        _productConnecting = settled?.Task;
        try
        {
            if (attachId is null)
            {
                await _module.InvokeVoidAsync(ConnectIdentifier, _controlId, connectionId, reference, json, RuntimeKey);
                return ControlConnectResult.Connected;
            }

            using var deadline = new CancellationTokenSource(ProductInteropCeiling);
            var token = deadline.Token;
            var result = await _module.InvokeAsync<string>(ConnectIdentifier, token, _controlId, connectionId, reference, json, RuntimeKey, attachId)
                .AsTask().WaitAsync(token);
            switch (result)
            {
                case "connected":
                    return _disposed ? ControlConnectResult.Disposed : ControlConnectResult.Connected;
                case "duplicate":
                    ReleaseRejectedConnect(reference);
                    return ControlConnectResult.Duplicate;
                default:
                    throw new JSException("The Library returned an invalid control connect result.");
            }
        }
        catch
        {
            if (_isProduct)
            {
                // The browser could have registered the channel before losing the reply.
                // Stop accepting traffic now, but keep this attempted ID for cleanup.
                _reference = null;
                _stateVersion = 0;
                try
                {
                    await DisconnectProductAsync(connectionId);
                }
                finally
                {
                    _connectionId = null;
                    ReleaseReference(reference);
                }
            }
            else
            {
                ReleaseRejectedConnect(reference);
            }

            throw;
        }
        finally
        {
            if (settled is not null)
            {
                _productConnecting = null;
                settled.SetResult();
            }
        }
    }

    private async ValueTask DisconnectProductAsync(string connectionId)
    {
        using var deadline = new CancellationTokenSource(ProductInteropCeiling);
        var token = deadline.Token;
        try
        {
            await _module.InvokeVoidAsync(DisconnectIdentifier, token, _controlId, connectionId)
                .AsTask().WaitAsync(token);
        }
        catch (Exception exception) when (exception is JSDisconnectedException or JSException or OperationCanceledException or ObjectDisposedException)
        {
            // The browser may be unreachable. No retry can target a different connection.
        }
    }

    private void ReleaseRejectedConnect(DotNetObjectReference<JsControlChannel> reference)
    {
        if (ReferenceEquals(_reference, reference))
        {
            (_reference, _connectionId, _stateVersion) = (null, null, 0);
        }

        ReleaseReference(reference);
    }

    private void ReleaseReference(DotNetObjectReference<JsControlChannel> reference)
    {
        try
        {
            reference.Dispose();
        }
        finally
        {
            if (_isProduct)
            {
                Interlocked.Decrement(ref _activeProductReferences);
            }
        }
    }

    /// <inheritdoc />
    /// <remarks>A no-op once disposed. The message is not resent when the call fails (delivery is Story 1.15's).</remarks>
    /// <exception cref="InvalidOperationException">The channel is not connected.</exception>
    /// <exception cref="ArgumentException">The message breaks a catalog invariant, or it is a <see cref="ConnectedMessage"/>, which is sent during connection setup.</exception>
    /// <exception cref="JSException">The script threw.</exception>
    /// <exception cref="JSDisconnectedException">The circuit is gone.</exception>
    /// <exception cref="TaskCanceledException">The call timed out.</exception>
    /// <exception cref="ObjectDisposedException">The script module or the JS runtime is disposed.</exception>
    public async ValueTask SendAsync(ToScriptMessage message)
    {
        ArgumentNullException.ThrowIfNull(message);
        if (_disposed)
        {
            return;
        }

        if (_reference is null)
        {
            throw new InvalidOperationException("Connect the control channel before sending.");
        }

        object payload = _isProduct ? Stamp(message, ProtocolCodec.SerializeInteropPayload) : Stamp(message);
        try
        {
            await _module.InvokeVoidAsync(ReceiveIdentifier, _controlId, _connectionId, payload);
        }
        catch (Exception exception) when (_disposed &&
            exception is JSDisconnectedException or JSException or OperationCanceledException or ObjectDisposedException)
        {
            // The disconnect owns cleanup now. A late transport failure cannot reach the removed control.
        }
    }

    /// <summary>
    /// Called by the script with one script-to-.NET message. Returns the handler's reply as JSON, or
    /// null when there is none, the message or the reply was dropped, or the channel is disposed.
    /// Never throws for script input; an exception from the handler propagates.
    /// </summary>
    [JSInvokable("Receive")]
    public async Task<string?> ReceiveAsync(string json)
    {
        var reference = _reference;
        if (_disposed || reference is null)
        {
            return null;
        }

        if (!ProtocolCodec.TryParseToDotNet(json, out var message, out var problem))
        {
            Reject(problem.Member);
            return null;
        }

        if (message is EditMessage edit && !string.Equals(edit.ControlId, _controlId, StringComparison.Ordinal))
        {
            Reject("edit.controlId");
            return null;
        }

        return await HandleMessageAsync(message, reference);
    }

    /// <summary>Receives one UTF-8 Edit. A failed transfer faults the invocation for reconciliation.</summary>
    [JSInvokable("ReceiveEditStream")]
    public async Task<string?> ReceiveEditStreamAsync(IJSStreamReference streamReference, bool retryIntent)
    {
        ArgumentNullException.ThrowIfNull(streamReference);
        var reference = _reference;
        if (_disposed || reference is null || _editStreamRead is not null)
        {
            await streamReference.DisposeAsync();
            throw new InvalidOperationException("The control channel cannot accept an Edit stream.");
        }

        var deadline = new CancellationTokenSource(ProductInteropCeiling);
        var token = deadline.Token;
        _editStreamRead = deadline;
        var read = ReadEditStreamAsync(streamReference, deadline);
        string json;
        try
        {
            // Bound the invocation even if the runtime is still opening or releasing the JS stream.
            json = await read.WaitAsync(token);
            token.ThrowIfCancellationRequested();
        }
        catch (OperationCanceledException) when (token.IsCancellationRequested)
        {
            // Permit a replacement while one canceled attempt cleans up. If it also stalls,
            // retain its slot until it unwinds or the control binds a new channel.
            if (ReferenceEquals(_editStreamRead, deadline) && _detachedEditStreamRead is null)
            {
                _detachedEditStreamRead = deadline;
                _editStreamRead = null;
            }

            _ = ObserveEditStreamCleanupAsync(read);
            throw;
        }

        if (_disposed || !ReferenceEquals(_reference, reference))
        {
            throw new InvalidOperationException("The control channel closed during an Edit stream.");
        }

        if (!ProtocolCodec.TryParseToDotNet(json, out var message, out var problem))
        {
            throw RejectEditStream(problem.Member);
        }

        if (message is not EditMessage edit)
        {
            throw RejectEditStream("type");
        }

        if (!string.Equals(edit.ControlId, _controlId, StringComparison.Ordinal))
        {
            throw RejectEditStream("edit.controlId");
        }

        if (edit.Intent is not null)
        {
            throw RejectEditStream("edit.intent");
        }

        return await HandleMessageAsync(retryIntent ? edit with { Intent = "retry" } : edit, reference, streamedEdit: true);
    }

    private async Task<string> ReadEditStreamAsync(IJSStreamReference streamReference, CancellationTokenSource deadline)
    {
        try
        {
            await using var ownedReference = streamReference;
            var length = ownedReference.Length;
            if (length is <= 0 or > MaxEditStreamBytes)
            {
                throw RejectEditStream("edit.stream");
            }

            var token = deadline.Token;
            await using var stream = await ownedReference.OpenReadStreamAsync(MaxEditStreamBytes, token);
            token.ThrowIfCancellationRequested();
            var bytes = new byte[(int)length];
            await stream.ReadExactlyAsync(bytes, token);
            if (await stream.ReadAsync(new byte[1], token) != 0)
            {
                throw RejectEditStream("edit.stream");
            }

            try
            {
                return StrictUtf8.GetString(bytes);
            }
            catch (DecoderFallbackException)
            {
                throw RejectEditStream("edit.stream");
            }
        }
        finally
        {
            if (ReferenceEquals(_editStreamRead, deadline))
            {
                _editStreamRead = null;
            }
            else if (ReferenceEquals(_detachedEditStreamRead, deadline))
            {
                _detachedEditStreamRead = null;
            }

            deadline.Dispose();
        }
    }

    private static async Task ObserveEditStreamCleanupAsync(Task read) =>
        await read.ConfigureAwait(ConfigureAwaitOptions.SuppressThrowing);

    private InvalidDataException RejectEditStream(string member)
    {
        Reject(member);
        return new InvalidDataException("The control channel rejected the Edit stream.");
    }

    private async Task<string?> HandleMessageAsync(
        ToDotNetMessage message, DotNetObjectReference<JsControlChannel> reference, bool streamedEdit = false)
    {
        var edit = message as EditMessage;
        (long Generation, long Revision, long Sequence)? coordinates = edit is null
            ? null
            : (edit.BindingGeneration, edit.BaseRevision, edit.Sequence);
        if (coordinates is { } duplicate && _latestAcceptedEdit is { } receipt && receipt.Coordinates == duplicate &&
            (edit!.Intent == "retry" || (streamedEdit && receipt.Streamed)))
        {
            // A receipt confirms a past ordinary acceptance without publishing a value or invoking the application again.
            return Stamp(new OutcomeMessage(duplicate.Sequence, OutcomeKind.Accepted));
        }

        var reply = await _handler.HandleAsync(message);
        if (reply is null || _disposed || !ReferenceEquals(_reference, reference))
        {
            return null;
        }

        try
        {
            var json = Stamp(reply);
            // An ordinary acceptance is a bare reply. The contract path admits separately and sends
            // its terminal outcome out of band, with both edit coordinates.
            if (coordinates is { } accepted && edit!.Intent is null &&
                reply is OutcomeMessage { Kind: OutcomeKind.Accepted, BindingGeneration: null, BaseRevision: null } outcome &&
                outcome.Sequence == accepted.Sequence &&
                (_latestAcceptedEdit is not { } previous || accepted.CompareTo(previous.Coordinates) > 0))
            {
                _latestAcceptedEdit = (accepted, streamedEdit);
            }

            return json;
        }
        catch (ProtocolViolationException exception)
        {
            Reject(exception.Problem.Member);
            return null;
        }
    }

    /// <summary>
    /// Tells the script to drop this connection, once, and releases the .NET reference. A failure of
    /// that last call (the circuit, runtime, or module is gone, or the call timed out) is swallowed.
    /// </summary>
    public async ValueTask DisposeAsync()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;
        try
        {
            _editStreamRead?.Cancel();
        }
        catch (ObjectDisposedException)
        {
            // The read finished on another thread and released its deadline; nothing is left to cancel.
        }

        if (_suppressedRejections > 0)
        {
            try
            {
                _diagnostics.ProtocolMessagesSuppressed(_suppressedRejections);
            }
            catch (Exception)
            {
                // A failing logging provider must leave the channel free to disconnect.
            }
        }

        // A product connect can still register while its reply is in flight. It must
        // settle or reach its deadline before we disconnect a successful attempt.
        if (_productConnecting is { } opening)
        {
            await opening;
        }

        var (reference, connectionId) = (_reference, _connectionId);
        (_reference, _connectionId) = (null, null);
        if (reference is null)
        {
            return;
        }

        try
        {
            if (_isProduct)
            {
                await DisconnectProductAsync(connectionId!);
            }
            else
            {
                await _module.InvokeVoidAsync(DisconnectIdentifier, _controlId, connectionId);
            }
        }
        catch (Exception exception) when (exception is JSDisconnectedException or JSException or OperationCanceledException or ObjectDisposedException)
        {
            // The script end is gone or unreachable; there is nothing left to release there.
        }
        finally
        {
            ReleaseReference(reference);
        }
    }

    private string Stamp(ToScriptMessage message) => Stamp(message, ProtocolCodec.Serialize);

    // Serializes the message with the next state version; the counter advances only when it is valid.
    private T Stamp<T>(ToScriptMessage message, Func<ToScriptMessage, T> serialize)
    {
        if (message is ConnectedMessage)
        {
            throw new ProtocolViolationException(new("type", "connected is sent only by ConnectAsync"));
        }

        var stamped = message with { StateVersion = _stateVersion + 1 };
        var payload = serialize(stamped);
        _stateVersion = stamped.StateVersion;
        return payload;
    }

    // One report per channel; the rest are counted, so an untrusted client cannot drive log volume.
    private void Reject(string member)
    {
        if (_rejectionReported)
        {
            if (_suppressedRejections < int.MaxValue)
            {
                _suppressedRejections++;
            }

            return;
        }

        _rejectionReported = true;
        _diagnostics.ProtocolMessageRejected(member);
    }
}
