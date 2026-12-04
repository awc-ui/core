namespace Awc.Blazor.Internal.Binding;

/// <summary>
/// The binding core's state machine for one bound pair <c>X</c>/<c>XChanged</c> (AD-1, AD-6, AD-7,
/// FR-56 rules 1–3). It admits or supersedes Edits by Binding generation, Model revision, and Edit
/// sequence, and classifies each incoming value as unchanged, an acknowledgement, or an app write.
/// It is the only invoker of the delivery delegate and never awaits the Task the delegate returns.
/// </summary>
/// <remarks>
/// Not thread-safe: callers use it on the renderer's dispatcher. Re-entrant calls from inside the
/// delivery delegate are supported; the delivered value is recorded before the delegate runs.
/// </remarks>
internal sealed class ValueBinding<TValue>
{
    // Values delivered since the last Apply, in sequence order. FindInWindow defines the window.
    private readonly List<Delivery> _deliveries = [];
    private readonly IEqualityComparer<TValue> _comparer;
    private BindingKey _key;
    private Func<TValue, Task> _deliver;
    private TValue _lastReceived;
    private long _highestSequence;

    /// <summary>
    /// Starts Binding generation 0 at Revision 0 with <paramref name="baseline"/>, the value at the first
    /// interactive parameter set. The baseline is never an app write.
    /// </summary>
    /// <param name="key">The identity of the bound field or parameter.</param>
    /// <param name="baseline">The first interactive model value.</param>
    /// <param name="deliver">Assigns the admitted edit and returns its asynchronous remainder.</param>
    /// <param name="comparer">
    /// Compares every incoming value with delivered and received ones; <see cref="EqualityComparer{T}.Default"/>
    /// when <see langword="null"/>. A <c>string?</c> text binding passes <see cref="TextValueRule.ValueComparer"/>.
    /// </param>
    /// <param name="generation">The generation supplied when a control switches from a contract to ordinary binding.</param>
    public ValueBinding(BindingKey key, TValue baseline, Func<TValue, Task> deliver, IEqualityComparer<TValue>? comparer = null, long generation = 0)
    {
        ArgumentNullException.ThrowIfNull(key);
        ArgumentNullException.ThrowIfNull(deliver);
        _key = key;
        _deliver = deliver;
        _lastReceived = baseline;
        Generation = generation;
        _comparer = comparer ?? EqualityComparer<TValue>.Default;
    }

    /// <summary>The Binding generation: 0 at activation, plus one per key change. A number is never reused.</summary>
    public long Generation { get; private set; }

    /// <summary>The Model revision: 0 in each generation, plus one per <see cref="ApplyReason.AppWrite"/> or <see cref="ApplyReason.Reset"/>.</summary>
    public long Revision { get; private set; }

    /// <summary>The most recent value committed by the app or acknowledged by its renderer.</summary>
    public TValue Committed => _lastReceived;

    /// <summary>The number of deliveries kept for the acknowledgement window. For tests.</summary>
    internal int DeliveryCount => _deliveries.Count;

    /// <summary>
    /// Classifies a parameter set's value and records <paramref name="deliver"/> as the delegate later
    /// Edits go to. In order: a key change is <see cref="ApplyReason.NewGeneration"/>; a value equal to a
    /// window entry acknowledges the newest such Edit, or is unchanged if that Edit was already
    /// acknowledged; a value equal to the last value the core delivered or the last value it received
    /// is unchanged; anything else is an <see cref="ApplyReason.AppWrite"/>, which advances
    /// <see cref="Revision"/>. Values are compared with the constructor's comparer.
    /// </summary>
    /// <remarks>
    /// A parent that re-renders with the value it passed before is not writing: <c>ComponentBase</c>
    /// re-renders the parent after the synchronous part of a <c>ValueChanged</c> handler, so an async
    /// setter that has not assigned yet still passes the previous value, and that render is unchanged.
    /// Only the first acknowledgement of an Edit makes its value the last received one, so an app that
    /// reverts to an already-acknowledged value is applied once the window no longer holds it.
    /// </remarks>
    public IncomingDecision Receive(BindingKey key, TValue value, Func<TValue, Task> deliver)
    {
        ArgumentNullException.ThrowIfNull(key);
        ArgumentNullException.ThrowIfNull(deliver);
        _deliver = deliver;

        if (!key.Equals(_key))
        {
            _key = key;
            Generation++;
            Revision = 0;
            _highestSequence = 0;
            ApplyValue(value);
            return new IncomingDecision.Apply(ApplyReason.NewGeneration, Generation, Revision);
        }

        if (FindInWindow(value) is { } match)
        {
            if (match.Acknowledged) return IncomingDecision.Unchanged.Instance;
            match.Acknowledged = true;
            _lastReceived = value;
            return new IncomingDecision.Acknowledge(match.Sequence);
        }

        // The last value delivered since the last Apply is always a window entry, matched above.
        if (_comparer.Equals(value, _lastReceived)) return IncomingDecision.Unchanged.Instance;

        Revision++;
        ApplyValue(value);
        return new IncomingDecision.Apply(ApplyReason.AppWrite, Generation, Revision);
    }

    /// <summary>
    /// Offers an Edit. It is superseded, before any callback runs and with the state unchanged, when its
    /// generation is not <see cref="Generation"/>, its base revision is not <see cref="Revision"/>, or its
    /// sequence is not above the highest delivered in the generation, checked in that order. Otherwise the
    /// value is recorded as delivered and handed synchronously to the latest delegate this generation
    /// received, whose Task comes back unawaited (FR-56 rule 3).
    /// </summary>
    /// <remarks>
    /// The sequence is consumed before the delegate runs, so an Edit is never delivered twice: if the
    /// delegate throws, the exception propagates and the value still counts as delivered.
    /// </remarks>
    /// <exception cref="InvalidOperationException">The delegate returned a null Task (a programmer error).</exception>
    public EditAdmission Admit(Edit<TValue> edit)
    {
        ArgumentNullException.ThrowIfNull(edit);
        if (edit.BindingGeneration != Generation) return new EditAdmission.Superseded(SupersededReason.Generation);
        if (edit.BaseRevision != Revision) return new EditAdmission.Superseded(SupersededReason.Revision);
        if (edit.Sequence <= _highestSequence) return new EditAdmission.Superseded(SupersededReason.Sequence);

        _highestSequence = edit.Sequence;
        var delivery = new Delivery(edit.Sequence, edit.Value);
        _deliveries.Add(delivery);

        Task? remainder = null;
        try
        {
            remainder = _deliver(edit.Value);
        }
        finally
        {
            // A delegate that threw is settled: it has no remainder left to run.
            delivery.Settle(remainder);
            Prune();
        }

        return remainder is null
            ? throw new InvalidOperationException("The delivery delegate returned a null Task.")
            : new EditAdmission.Delivered(remainder);
    }

    /// <summary>
    /// An Authoritative reset: always advances <see cref="Revision"/>, even for the current value or a
    /// delivered one, so every Edit based on an earlier revision is superseded. Never invokes the delegate.
    /// </summary>
    public IncomingDecision Reset(TValue value)
    {
        Revision++;
        ApplyValue(value);
        return new IncomingDecision.Apply(ApplyReason.Reset, Generation, Revision);
    }

    // Every Apply writes the value to the control, so earlier deliveries can no longer be acknowledged.
    private void ApplyValue(TValue value)
    {
        _deliveries.Clear();
        _lastReceived = value;
    }

    // With nothing pending the window is the latest delivered value alone, so older deliveries are
    // dropped; this keeps the bookkeeping to the pending run plus one entry.
    private void Prune()
    {
        if (_deliveries.Count <= 1) return;
        foreach (var delivery in _deliveries)
        {
            if (delivery.IsPending) return;
        }

        _deliveries.RemoveRange(0, _deliveries.Count - 1);
    }

    // The acknowledgement window: since the last Apply, the latest delivered value plus every value
    // delivered for an Edit at or before the newest still-pending Edit. Returns the newest match.
    private Delivery? FindInWindow(TValue value)
    {
        Prune();
        var newestPending = _deliveries.Count - 1;
        while (newestPending >= 0 && !_deliveries[newestPending].IsPending) newestPending--;

        for (var index = _deliveries.Count - 1; index >= 0; index--)
        {
            var inWindow = index == _deliveries.Count - 1 || index <= newestPending;
            if (inWindow && _comparer.Equals(value, _deliveries[index].Value)) return _deliveries[index];
        }

        return null;
    }

    private sealed class Delivery(long sequence, TValue value)
    {
        private bool _delivering = true;
        private Task? _remainder;

        public long Sequence { get; } = sequence;

        public TValue Value { get; } = value;

        public bool Acknowledged { get; set; }

        // Pending while the delegate runs, then until the Task it returned has completed.
        // IsCompleted never observes a fault.
        public bool IsPending => _delivering || _remainder is { IsCompleted: false };

        public void Settle(Task? remainder)
        {
            _delivering = false;
            _remainder = remainder;
        }
    }
}
