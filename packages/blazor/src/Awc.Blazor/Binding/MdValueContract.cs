using Awc.Blazor.Internal.Binding;

namespace Awc.Blazor.Binding;

/// <summary>Holds the committed value and the asynchronous acceptance policy for one attached control.</summary>
/// <remarks>The acceptance delegate may run concurrently for successive edits. Only the current edit
/// may commit. Cancellation is advisory. A timed-out edit may have performed external work.</remarks>
public sealed class MdValueContract<TValue>
{
    private readonly object _gate = new();
    private readonly ContractValueBinding<TValue> _binding;
    private Attachment? _owner;

    /// <summary>Initializes a contract with its initial value and acceptance delegate.</summary>
    public MdValueContract(TValue value, Func<TValue, CancellationToken, Task<MdEditResult<TValue>>> acceptAsync)
    {
        ArgumentNullException.ThrowIfNull(acceptAsync);
        _binding = new(value);
        AcceptAsync = acceptAsync;
    }

    /// <summary>The most recently committed or reset value.</summary>
    public TValue Value
    {
        get { lock (_gate) return _binding.Value; }
    }

    /// <summary>The authoritative model revision. An accepted edit keeps its base revision.</summary>
    public long Revision
    {
        get { lock (_gate) return _binding.Revision; }
    }

    /// <summary>The delegate the attached control invokes for a newly admitted edit.</summary>
    public Func<TValue, CancellationToken, Task<MdEditResult<TValue>>> AcceptAsync { get; }

    /// <summary>Observes outcomes of admitted edit attempts. Reconciliation does not notify again.</summary>
    /// <remarks>Notifications may occur outside the renderer's synchronization context.</remarks>
    public event Action<MdEditOutcome<TValue>>? Outcome;

    /// <summary>Replaces the committed value and advances the revision, including when the value is equal.</summary>
    public void Reset(TValue value)
    {
        Attachment? owner;
        ContractEditAttempt<TValue>? displaced;
        ValueContractSnapshot<TValue> snapshot;
        lock (_gate)
        {
            displaced = _binding.Reset(value);
            owner = _owner;
            snapshot = Snapshot();
        }

        if (owner is null)
        {
            return;
        }

        if (displaced is null)
        {
            NotifyReset(owner, snapshot);
            return;
        }

        var outcome = new ContractEditOutcome<TValue>(displaced.Edit, new(ContractEditKind.Superseded));
        Complete(owner, displaced, outcome, cancel: true);
        NotifyReset(owner, snapshot);
        NotifyOutcome(owner, Project(outcome));
    }

    // The renderer adapter owns the per-control generation across contract replacement.
    // It supplies the application-configured abandonment budget and marshals notifications
    // to its dispatcher, checking the generation and revision again before sending them.
    internal Attachment Attach(
        string ownerName, long generation, TimeSpan abandonmentCeiling, TimeProvider? timeProvider = null,
        Action<ValueContractSnapshot<TValue>>? onReset = null, Action<Exception>? reportFault = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerName);
        ArgumentOutOfRangeException.ThrowIfNegative(generation);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(generation, ContractValueBinding<TValue>.MaxCounter);
        ArgumentOutOfRangeException.ThrowIfLessThan(abandonmentCeiling, TimeSpan.FromMilliseconds(1));
        ArgumentOutOfRangeException.ThrowIfGreaterThan(abandonmentCeiling, TimeSpan.FromMilliseconds(int.MaxValue));

        lock (_gate)
        {
            if (_owner is { } existing)
            {
                throw new ValueContractOwnershipException(existing.Name, ownerName);
            }

            _binding.Bind(generation);
            return _owner = new(this, ownerName, abandonmentCeiling,
                timeProvider ?? TimeProvider.System, onReset, reportFault);
        }
    }

    internal ValueContractSnapshot<TValue> ReadBaseline()
    {
        lock (_gate)
        {
            return Snapshot();
        }
    }

    private ValueContractSnapshot<TValue> Snapshot() => new(_binding.Generation, _binding.Revision, _binding.Value);

    private ValueContractSnapshot<TValue> Read(Attachment owner)
    {
        lock (_gate)
        {
            ObjectDisposedException.ThrowIf(!ReferenceEquals(owner, _owner), owner);
            return Snapshot();
        }
    }

    private void Rebind(Attachment owner, long generation)
    {
        ContractEditAttempt<TValue>? displaced;
        lock (_gate)
        {
            ObjectDisposedException.ThrowIf(!ReferenceEquals(owner, _owner), owner);
            ArgumentOutOfRangeException.ThrowIfLessThanOrEqual(generation, _binding.Generation);
            ArgumentOutOfRangeException.ThrowIfGreaterThan(generation, ContractValueBinding<TValue>.MaxCounter);
            displaced = _binding.Bind(generation);
        }

        Supersede(owner, displaced);
    }

    private void Detach(Attachment owner, ContractEditKind outcome)
    {
        ContractEditAttempt<TValue>? displaced;
        lock (_gate)
        {
            if (!ReferenceEquals(owner, _owner))
            {
                return;
            }

            _owner = null;
            displaced = _binding.Detach();
        }

        if (displaced is not null)
        {
            Settle(owner, displaced, new(displaced.Edit, new(outcome)), cancel: true);
        }
    }

    private Task<MdEditOutcome<TValue>> DeliverAsync(Attachment owner, Edit<TValue> edit, bool retry, CancellationToken token)
    {
        ArgumentNullException.ThrowIfNull(edit);
        ContractAdmission<TValue> admission;
        lock (_gate)
        {
            if (!ReferenceEquals(owner, _owner))
            {
                return Task.FromResult(Project(new(edit, new(ContractEditKind.Disposed))));
            }

            admission = _binding.Admit(edit, retry, token);
        }

        if (admission.Immediate is { } immediate)
        {
            return Task.FromResult(Project(immediate));
        }

        var attempt = (admission.Start ?? admission.Observe)!;
        if (admission.Start is not null)
        {
            Supersede(owner, admission.Displaced);
            _ = EvaluateAsync(owner, attempt);
        }

        return ObserveAsync(attempt.Completion.Task);
    }

    private async Task EvaluateAsync(Attachment owner, ContractEditAttempt<TValue> attempt)
    {
        lock (_gate)
        {
            if (!_binding.IsCurrent(attempt))
            {
                return;
            }
        }

        if (attempt.CallerCancellation.IsCancellationRequested || attempt.Token.IsCancellationRequested)
        {
            Finish(owner, attempt, new(ContractEditKind.Cancelled), retryPermitted: true, cancel: true);
            return;
        }

        var started = owner.TimeProvider.GetTimestamp();
        Task<MdEditResult<TValue>> acceptance;
        try
        {
            acceptance = AcceptAsync(attempt.Edit.Value, attempt.Token)
                ?? throw new InvalidOperationException("The value contract's acceptance delegate returned no task.");
        }
        catch (OperationCanceledException)
        {
            Finish(owner, attempt, new(ContractEditKind.Cancelled), retryPermitted: true);
            return;
        }
        catch (Exception exception)
        {
            Finish(owner, attempt, new(ContractEditKind.Cancelled), retryPermitted: true, fault: exception);
            return;
        }

        try
        {
            var remaining = owner.AbandonmentCeiling - owner.TimeProvider.GetElapsedTime(started);
            if (remaining <= TimeSpan.Zero)
            {
                throw new TimeoutException("The edit acceptance exceeded its abandonment ceiling.");
            }

            // Keep the library wait separate from cancellation callbacks registered by the delegate.
            using var wait = CancellationTokenSource.CreateLinkedTokenSource(attempt.StopToken, attempt.CallerCancellation);
            var result = await acceptance.WaitAsync(remaining, owner.TimeProvider, wait.Token).ConfigureAwait(false);
            if (result?.Decision is not { } decision
                || decision.Kind is not (ContractEditKind.Accepted or ContractEditKind.Rejected or ContractEditKind.Retryable))
            {
                throw new InvalidOperationException("The value contract's acceptance delegate returned an invalid decision.");
            }

            Finish(owner, attempt, decision, retryPermitted: decision.Kind == ContractEditKind.Retryable);
        }
        catch (TimeoutException exception) when (!ReferenceEquals(exception, acceptance.Exception?.InnerException))
        {
            ObserveLateFault(acceptance);
            Finish(owner, attempt, new(ContractEditKind.Cancelled), retryPermitted: false, cancel: true, fault: exception);
        }
        catch (OperationCanceledException)
        {
            ObserveLateFault(acceptance);
            // A settled cancellation can be reconciled. Interrupting our wait alone
            // does not establish that the consumer's operation stopped.
            Finish(owner, attempt, new(ContractEditKind.Cancelled), retryPermitted: acceptance.IsCanceled, cancel: true);
        }
        catch (Exception exception)
        {
            Finish(owner, attempt, new(ContractEditKind.Cancelled), retryPermitted: true, fault: exception);
        }
    }

    private void Finish(
        Attachment owner, ContractEditAttempt<TValue> attempt, ContractEditResult<TValue> result,
        bool retryPermitted, bool cancel = false, Exception? fault = null)
    {
        ContractEditOutcome<TValue>? outcome;
        lock (_gate)
        {
            if (result.Kind != ContractEditKind.Cancelled && attempt.CallerCancellation.IsCancellationRequested)
            {
                result = new(ContractEditKind.Cancelled);
                retryPermitted = false;
                cancel = true;
            }

            outcome = _binding.Finish(attempt, result, retryPermitted);
        }

        if (outcome is not null)
        {
            Settle(owner, attempt, outcome, cancel);
            if (fault is not null)
            {
                Report(owner, fault);
            }
        }
    }

    private void Supersede(Attachment owner, ContractEditAttempt<TValue>? attempt)
    {
        if (attempt is not null)
        {
            Settle(owner, attempt, new(attempt.Edit, new(ContractEditKind.Superseded)), cancel: true);
        }
    }

    private void Settle(
        Attachment owner, ContractEditAttempt<TValue> attempt, ContractEditOutcome<TValue> outcome, bool cancel)
    {
        Complete(owner, attempt, outcome, cancel);
        NotifyOutcome(owner, Project(outcome));
    }

    private static void Complete(
        Attachment owner, ContractEditAttempt<TValue> attempt, ContractEditOutcome<TValue> outcome, bool cancel)
    {
        if (cancel)
        {
            _ = CancelAsync(owner, attempt.Cancellation);
            attempt.StopWaiting.Cancel();
        }
        else
        {
            attempt.Cancellation.Dispose();
        }

        attempt.StopWaiting.Dispose();
        attempt.Completion.SetResult(outcome);
    }

    private static async Task CancelAsync(Attachment owner, CancellationTokenSource cancellation)
    {
        using (cancellation)
        {
            try
            {
                await cancellation.CancelAsync().ConfigureAwait(false);
            }
            catch (Exception exception)
            {
                Report(owner, exception);
            }
        }
    }

    private void NotifyOutcome(Attachment owner, MdEditOutcome<TValue> outcome)
    {
        if (Outcome is not { } observers)
        {
            return;
        }

        foreach (Action<MdEditOutcome<TValue>> observer in observers.GetInvocationList())
        {
            try
            {
                observer(outcome);
            }
            catch (Exception exception)
            {
                Report(owner, exception);
            }
        }
    }

    private void NotifyReset(Attachment owner, ValueContractSnapshot<TValue> snapshot)
    {
        lock (_gate)
        {
            if (!ReferenceEquals(owner, _owner) || snapshot.BindingGeneration != _binding.Generation
                || snapshot.Revision != _binding.Revision)
            {
                return;
            }

            snapshot = Snapshot();
        }

        try
        {
            owner.OnReset?.Invoke(snapshot);
        }
        catch (Exception exception)
        {
            Report(owner, exception);
        }
    }

    private static void Report(Attachment owner, Exception exception)
    {
        try
        {
            owner.ReportFault?.Invoke(exception);
        }
        catch (Exception)
        {
            // An observer or its reporter cannot alter a settled value or outcome.
        }
    }

    private static void ObserveLateFault(Task acceptance) =>
        _ = acceptance.ContinueWith(static task => _ = task.Exception, CancellationToken.None,
            TaskContinuationOptions.OnlyOnFaulted | TaskContinuationOptions.ExecuteSynchronously, TaskScheduler.Default);

    private static async Task<MdEditOutcome<TValue>> ObserveAsync(Task<ContractEditOutcome<TValue>> outcome) =>
        Project(await outcome.ConfigureAwait(false));

    private static MdEditOutcome<TValue> Project(ContractEditOutcome<TValue> outcome) =>
        new(outcome.Edit.BindingGeneration, outcome.Edit.BaseRevision, outcome.Edit.Sequence, new(outcome.Result));

    internal sealed class Attachment(
        MdValueContract<TValue> contract, string name, TimeSpan abandonmentCeiling,
        TimeProvider timeProvider, Action<ValueContractSnapshot<TValue>>? onReset, Action<Exception>? reportFault) : IDisposable
    {
        internal string Name { get; } = name;
        internal TimeSpan AbandonmentCeiling { get; } = abandonmentCeiling;
        internal TimeProvider TimeProvider { get; } = timeProvider;
        internal Action<ValueContractSnapshot<TValue>>? OnReset { get; } = onReset;
        internal Action<Exception>? ReportFault { get; } = reportFault;

        internal ValueContractSnapshot<TValue> Read() => contract.Read(this);

        internal void Rebind(long generation) => contract.Rebind(this, generation);

        internal Task<MdEditOutcome<TValue>> DeliverAsync(Edit<TValue> edit, CancellationToken token = default) =>
            contract.DeliverAsync(this, edit, retry: false, token);

        // The later retry adapter must reconcile that this exact sequence did not apply before
        // invoking this path. A routine transport redelivery always uses DeliverAsync.
        internal Task<MdEditOutcome<TValue>> RetryAfterReconciliationAsync(Edit<TValue> edit, CancellationToken token = default) =>
            contract.DeliverAsync(this, edit, retry: true, token);

        internal void Supersede() => contract.Detach(this, ContractEditKind.Superseded);

        public void Dispose() => contract.Detach(this, ContractEditKind.Disposed);
    }
}

internal readonly record struct ValueContractSnapshot<TValue>(long BindingGeneration, long Revision, TValue Value);

internal sealed class ValueContractOwnershipException(string currentOwner, string requestedOwner) :
    InvalidOperationException($"The value contract is already attached to {currentOwner}; it cannot also attach to {requestedOwner}.")
{
    internal string CurrentOwner { get; } = currentOwner;
    internal string RequestedOwner { get; } = requestedOwner;
}
