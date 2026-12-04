using Awc.Blazor.Internal.Binding;

namespace Awc.Blazor.Binding;

/// <summary>The result of processing an edit through the reset and acceptance contract.</summary>
public enum MdEditOutcomeKind
{
    /// <summary>The current edit committed.</summary>
    Accepted,

    /// <summary>Validation rejected the edit and left the committed value unchanged.</summary>
    Rejected,

    /// <summary>A newer edit, revision, or binding generation made the edit stale.</summary>
    Superseded,

    /// <summary>The acceptance delegate reported that the edit may be retried.</summary>
    Retryable,

    /// <summary>Acceptance terminated or was abandoned without a local commit.</summary>
    Cancelled,

    /// <summary>The control released its attachment before the edit could commit.</summary>
    Disposed,
}

/// <summary>A delegate decision or the result published to an outcome observer.</summary>
public sealed class MdEditResult<TValue>
{
    internal MdEditResult(ContractEditResult<TValue> result) => Decision = result;

    internal ContractEditResult<TValue> Decision { get; }

    /// <summary>The decision or settled outcome.</summary>
    public MdEditOutcomeKind Kind => Decision.Kind switch
    {
        ContractEditKind.Accepted => MdEditOutcomeKind.Accepted,
        ContractEditKind.Rejected => MdEditOutcomeKind.Rejected,
        ContractEditKind.Superseded => MdEditOutcomeKind.Superseded,
        ContractEditKind.Retryable => MdEditOutcomeKind.Retryable,
        ContractEditKind.Cancelled => MdEditOutcomeKind.Cancelled,
        ContractEditKind.Disposed => MdEditOutcomeKind.Disposed,
        _ => throw new InvalidOperationException("Unrecognized edit outcome."),
    };

    /// <summary>Whether an explicit value is present, including an explicit null.</summary>
    public bool HasValue => Decision.HasValue;

    /// <summary>The explicit value when <see cref="HasValue"/> is true.</summary>
    public TValue? Value => Decision.Value;

    /// <summary>The validation message for a rejected edit.</summary>
    public string? Message => Decision.Message;

    /// <summary>Accepts the submitted draft unchanged.</summary>
    public static MdEditResult<TValue> Accept() => new(new(ContractEditKind.Accepted));

    /// <summary>Accepts the draft with the specified committed value.</summary>
    public static MdEditResult<TValue> Accept(TValue value) => new(new(ContractEditKind.Accepted, true, value));

    /// <summary>Rejects the draft with a validation message.</summary>
    public static MdEditResult<TValue> Reject(string message)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(message);
        return new(new(ContractEditKind.Rejected, Message: message));
    }

    /// <summary>Allows an explicit retry of an edit that did not commit.</summary>
    public static MdEditResult<TValue> Retryable() => new(new(ContractEditKind.Retryable));
}

/// <summary>An edit's outcome and its original admission coordinates.</summary>
/// <param name="BindingGeneration">The binding generation at edit creation.</param>
/// <param name="BaseRevision">The model revision the draft was based on.</param>
/// <param name="Sequence">The edit sequence within that generation.</param>
/// <param name="Result">The outcome. An accepted result includes the committed value.</param>
public sealed record MdEditOutcome<TValue>(
    long BindingGeneration, long BaseRevision, long Sequence, MdEditResult<TValue> Result);
