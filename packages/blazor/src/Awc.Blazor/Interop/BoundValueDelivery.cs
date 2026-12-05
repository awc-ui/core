using Awc.Blazor.Internal.Binding;
using Awc.Blazor.Internal.Protocol;

namespace Awc.Blazor.Internal.Interop;

/// <summary>The reply to an admitted Edit and the unawaited rest of its <c>ValueChanged</c> work.</summary>
/// <param name="Reply"><c>outcome{accepted}</c> when the value was delivered, <c>outcome{superseded}</c> when it was not.</param>
/// <param name="Remainder">The Task the delivery delegate returned; <see cref="Task.CompletedTask"/> when superseded.</param>
internal sealed record EditDelivery(OutcomeMessage Reply, Task Remainder);

/// <summary>The Edit side of a control's bound value, as <see cref="ControlMessageHandler"/> uses it.</summary>
internal interface IBoundValueDelivery
{
    /// <summary>
    /// Offers an Edit to the binding core. Null when its value is not one the control produces; the
    /// core is then untouched. An exception from the delivery delegate propagates, and the value
    /// still counts as delivered.
    /// </summary>
    EditDelivery? Admit(EditMessage edit);
}

/// <summary>
/// Maps the binding core's decisions onto the AD-22 catalog (AD-1, AD-6, AD-7): an Apply is sent as
/// <c>value{apply}</c> with the generation and revision it was issued at, an Acknowledge as
/// <c>value{ackOnly}</c> with its sequence, and Unchanged sends nothing; an admitted Edit is answered
/// <c>outcome{accepted}</c> and a superseded one <c>outcome{superseded}</c>.
/// </summary>
/// <remarks>
/// <para>
/// A regeneration is sent as <c>value{apply}</c>, not as a <c>snapshot</c>, because presentation
/// belongs to Story 1.16. Each <c>value</c> message carries the whole value and is sent through
/// <see cref="IControlChannel.SendAsync"/> as soon as the decision is made, so messages are stamped in
/// decision order: an acknowledgement from a parent render inside <c>ValueChanged</c> precedes the
/// Edit's reply. A failed send's exception propagates to the caller. Nothing is resent, with one
/// exception: when the latest <c>value{apply}</c> failed to send, the core has advanced past what the
/// script knows, so every later Edit would be superseded; that message is sent again before the next
/// acknowledgement or superseded reply (a newer Apply replaces it).
/// </para>
/// <para>Not thread-safe: callers use it on the renderer's dispatcher, as the binding core requires.</para>
/// </remarks>
internal sealed class BoundValueDelivery<TValue> : IBoundValueDelivery
{
    private readonly IControlChannel _channel;
    private readonly WireValueConverter<TValue> _converter;
    private readonly ValueBinding<TValue> _binding;
    private ValueMessage? _resync;
    private long _applies;

    /// <param name="channel">Sends updates to the browser control.</param>
    /// <param name="converter">Reads and writes its wire values.</param>
    /// <param name="key">The initial binding key.</param>
    /// <param name="baseline">The value at the first interactive parameter set; never an app write.</param>
    /// <param name="deliver">Hands a delivered value to the model, normally <c>ValueChanged.InvokeAsync</c> as a method group.</param>
    /// <param name="comparer">The binding core's value comparer; <see cref="EqualityComparer{T}.Default"/> when null.</param>
    /// <param name="generation">The current generation when the control starts ordinary binding.</param>
    public BoundValueDelivery(
        IControlChannel channel,
        WireValueConverter<TValue> converter,
        BindingKey key,
        TValue baseline,
        Func<TValue, Task> deliver,
        IEqualityComparer<TValue>? comparer = null,
        long generation = 0)
    {
        ArgumentNullException.ThrowIfNull(channel);
        ArgumentNullException.ThrowIfNull(converter);
        _channel = channel;
        _converter = converter;
        _binding = new ValueBinding<TValue>(key, baseline, deliver, comparer, generation);
    }

    /// <summary>The core's Binding generation.</summary>
    public long Generation => _binding.Generation;

    /// <summary>The core's Model revision.</summary>
    public long Revision => _binding.Revision;

    /// <summary>
    /// Classifies a parameter set's value and sends <c>value{apply}</c> for an Apply or
    /// <c>value{ackOnly}</c> for an Acknowledge; nothing for Unchanged.
    /// </summary>
    public ValueTask ReceiveAsync(BindingKey key, TValue value, Func<TValue, Task> deliver) =>
        Send(_binding.Receive(key, value, deliver), value);

    /// <summary>An Authoritative reset: always sends <c>value{apply}</c> at the advanced revision.</summary>
    public ValueTask ResetAsync(TValue value) => Send(_binding.Reset(value), value);

    /// <summary>Repairs a browser-owned draft without admitting an Edit or changing the model revision.</summary>
    public ValueMessage ReconcileCommitted() =>
        new(Generation, Revision, _converter.Write(_binding.Committed), ValueDirective.Apply);

    /// <inheritdoc />
    public EditDelivery? Admit(EditMessage edit)
    {
        ArgumentNullException.ThrowIfNull(edit);
        return _converter.TryRead(edit.Value, out var value) ? Admit(edit, value) : null;
    }

    /// <summary>Offers an Edit whose value the control has already validated and decoded.</summary>
    internal EditDelivery Admit(EditMessage edit, TValue value) =>
        _binding.Admit(new Edit<TValue>(edit.BindingGeneration, edit.BaseRevision, edit.Sequence, value)) switch
        {
            EditAdmission.Delivered delivered => new EditDelivery(new OutcomeMessage(edit.Sequence, OutcomeKind.Accepted), delivered.Remainder),
            EditAdmission.Superseded => new EditDelivery(
                new OutcomeMessage(edit.Sequence, OutcomeKind.Superseded),
                _resync is { } resync ? SendApply(resync).AsTask() : Task.CompletedTask),
            var other => throw new InvalidOperationException("Unknown admission " + other.GetType().Name),
        };

    // Sends at once, so the channel stamps messages in decision order. An Acknowledge carries no
    // counters; Receive does not run the delegate, so the core's are still those of the decision.
    private ValueTask Send(IncomingDecision decision, TValue value)
    {
        switch (decision)
        {
            case IncomingDecision.Apply apply:
                return SendApply(new ValueMessage(apply.Generation, apply.Revision, _converter.Write(value), ValueDirective.Apply));
            case IncomingDecision.Acknowledge acknowledge:
                // Arguments run in order: a pending resync is stamped before the acknowledgement.
                return BothAsync(
                    _resync is { } pending ? SendApply(pending) : ValueTask.CompletedTask,
                    SendNow(new ValueMessage(_binding.Generation, _binding.Revision, _converter.Write(value), ValueDirective.AckOnly, acknowledge.Sequence)));
            default:
                return ValueTask.CompletedTask;
        }
    }

    // A value{apply} that is still the latest when its send fails is kept for the next resync.
    private ValueTask SendApply(ValueMessage message)
    {
        var serial = ++_applies;
        _resync = null;
        return TrackAsync(SendNow(message), message, serial);
    }

    private async ValueTask TrackAsync(ValueTask sent, ValueMessage message, long serial)
    {
        try
        {
            await sent;
        }
        catch
        {
            if (serial == _applies)
            {
                _resync = message;
            }

            throw;
        }
    }

    // Calls SendAsync now, so the message is stamped now, even when the channel throws synchronously.
    private ValueTask SendNow(ValueMessage message)
    {
        try
        {
            return _channel.SendAsync(message);
        }
        catch (Exception exception)
        {
            return ValueTask.FromException(exception);
        }
    }

    private static async ValueTask BothAsync(ValueTask first, ValueTask second)
    {
        try
        {
            await first;
        }
        finally
        {
            await second;
        }
    }
}
