namespace Awc.Blazor.Internal.Binding;

/// <summary>Why the core applies an incoming value to the control.</summary>
internal enum ApplyReason
{
    /// <summary>The key changed, so a new Binding generation started at Revision 0.</summary>
    NewGeneration,

    /// <summary>The value is not an acknowledgement (FR-56 rule 2). Revision advanced.</summary>
    AppWrite,

    /// <summary>An Authoritative reset. Revision advanced.</summary>
    Reset,
}

/// <summary>
/// The core's classification of an incoming value (AD-7): <see cref="Unchanged"/>,
/// <see cref="Acknowledge"/>, or <see cref="Apply"/>. The set is closed.
/// </summary>
internal abstract record IncomingDecision
{
    private IncomingDecision()
    {
    }

    /// <summary>The value is one the control already shows. Nothing is sent. There is one instance.</summary>
    public sealed record Unchanged : IncomingDecision
    {
        private Unchanged()
        {
        }

        public static Unchanged Instance { get; } = new();
    }

    /// <summary>The value echoes the Edit with <paramref name="Sequence"/>; it never overwrites the Draft (FR-56 rule 1).</summary>
    public sealed record Acknowledge(long Sequence) : IncomingDecision;

    /// <summary>
    /// The value is written to the control with the <paramref name="Generation"/> and <paramref name="Revision"/>
    /// this decision was issued at, which a later re-entrant call cannot change.
    /// </summary>
    public sealed record Apply(ApplyReason Reason, long Generation, long Revision) : IncomingDecision;
}
