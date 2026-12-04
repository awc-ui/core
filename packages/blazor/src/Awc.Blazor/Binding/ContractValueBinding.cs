namespace Awc.Blazor.Internal.Binding;

internal enum ContractEditKind
{
    Accepted,
    Rejected,
    Superseded,
    Retryable,
    Cancelled,
    Disposed,
}

internal readonly record struct ContractEditResult<TValue>(
    ContractEditKind Kind, bool HasValue = false, TValue? Value = default, string? Message = null);

internal sealed record ContractEditOutcome<TValue>(Edit<TValue> Edit, ContractEditResult<TValue> Result);

// Dispatch, cancellation callbacks and clocks belong to the caller. This state decides
// which edit may start or commit and retains only the latest sequence for reconciliation.
internal sealed class ContractValueBinding<TValue>(TValue value)
{
    internal const long MaxCounter = 9_007_199_254_740_991L;
    private long _highestSequence;
    private ContractEditAttempt<TValue>? _active;
    private ContractEditOutcome<TValue>? _latest;
    private bool _retryPermitted;

    public TValue Value { get; private set; } = value;

    public long Revision { get; private set; }

    public long Generation { get; private set; }

    public ContractEditAttempt<TValue>? Bind(long generation)
    {
        Generation = generation;
        _highestSequence = 0;
        return ClearAcceptance();
    }

    public ContractEditAttempt<TValue>? Reset(TValue value)
    {
        if (Revision == MaxCounter)
        {
            throw new InvalidOperationException("The value contract's revision counter is exhausted.");
        }

        Revision++;
        Value = value;
        return ClearAcceptance();
    }

    public ContractEditAttempt<TValue>? Detach() => ClearAcceptance();

    public ContractAdmission<TValue> Admit(Edit<TValue> edit, bool retry, CancellationToken cancellationToken)
    {
        if (edit.BindingGeneration != Generation || edit.BaseRevision != Revision
            || edit.Sequence <= 0 || edit.Sequence > MaxCounter || edit.Sequence < _highestSequence)
        {
            return Stale(edit);
        }

        if (edit.Sequence == _highestSequence)
        {
            if (_active is { } inFlight)
            {
                return new(Observe: inFlight);
            }

            if (_latest is not { } latest)
            {
                return Stale(edit);
            }

            if (!retry || !_retryPermitted)
            {
                return new(Immediate: latest);
            }

            // A retry can only resume the exact draft previously admitted at these coordinates.
            edit = latest.Edit;
        }
        else if (retry)
        {
            return Stale(edit);
        }

        var displaced = _active;
        var attempt = new ContractEditAttempt<TValue>(edit, cancellationToken);
        _active = attempt;
        _highestSequence = edit.Sequence;
        _latest = null;
        _retryPermitted = false;
        return new(Start: attempt, Displaced: displaced);
    }

    public bool IsCurrent(ContractEditAttempt<TValue> attempt) =>
        ReferenceEquals(attempt, _active) && attempt.Edit.BindingGeneration == Generation
        && attempt.Edit.BaseRevision == Revision && attempt.Edit.Sequence == _highestSequence;

    public ContractEditOutcome<TValue>? Finish(
        ContractEditAttempt<TValue> attempt, ContractEditResult<TValue> result, bool retryPermitted)
    {
        if (!IsCurrent(attempt))
        {
            return null;
        }

        if (result.Kind == ContractEditKind.Accepted)
        {
            var accepted = result.HasValue ? result.Value! : attempt.Edit.Value;
            Value = accepted;
            result = new(ContractEditKind.Accepted, true, accepted);
        }

        var outcome = new ContractEditOutcome<TValue>(attempt.Edit, result);
        _active = null;
        _latest = outcome;
        _retryPermitted = retryPermitted;
        return outcome;
    }

    private ContractEditAttempt<TValue>? ClearAcceptance()
    {
        var attempt = _active;
        _active = null;
        _latest = null;
        _retryPermitted = false;
        return attempt;
    }

    private static ContractAdmission<TValue> Stale(Edit<TValue> edit) =>
        // No attempt was admitted. Return the reconciliation result only to the caller.
        new(Immediate: new(edit, new(ContractEditKind.Superseded)));
}

internal readonly record struct ContractAdmission<TValue>(
    ContractEditAttempt<TValue>? Start = null,
    ContractEditAttempt<TValue>? Displaced = null,
    ContractEditAttempt<TValue>? Observe = null,
    ContractEditOutcome<TValue>? Immediate = null);

internal sealed class ContractEditAttempt<TValue>
{
    public ContractEditAttempt(Edit<TValue> edit, CancellationToken cancellationToken)
    {
        Edit = edit;
        CallerCancellation = cancellationToken;
        Token = Cancellation.Token;
        StopToken = StopWaiting.Token;
    }

    public Edit<TValue> Edit { get; }

    public CancellationToken CallerCancellation { get; }

    public CancellationTokenSource Cancellation { get; } = new();

    public CancellationToken Token { get; }

    public CancellationTokenSource StopWaiting { get; } = new();

    public CancellationToken StopToken { get; }

    public TaskCompletionSource<ContractEditOutcome<TValue>> Completion { get; } =
        new(TaskCreationOptions.RunContinuationsAsynchronously);
}
