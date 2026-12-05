namespace Awc.Blazor.Internal.Binding;

/// <summary>Which admission check superseded an Edit. The checks run in this order.</summary>
internal enum SupersededReason
{
    /// <summary>The Edit's Binding generation is not the current one.</summary>
    Generation,

    /// <summary>The Edit's base revision is not the current Model revision.</summary>
    Revision,

    /// <summary>The Edit's sequence is not above the highest sequence delivered in its generation.</summary>
    Sequence,
}

/// <summary>The result of offering an Edit to the core: <see cref="Delivered"/> or <see cref="Superseded"/>. The set is closed.</summary>
internal abstract record EditAdmission
{
    private EditAdmission()
    {
    }

    /// <summary>
    /// The value went to the delivery delegate, which ran once. <paramref name="Remainder"/> is the Task
    /// that delegate returned (the <c>ValueChanged</c> task, <c>:after</c> work included). The core never
    /// awaits or observes it, so a fault in it is the caller's to surface.
    /// </summary>
    public sealed record Delivered(Task Remainder) : EditAdmission;

    /// <summary>The Edit was rejected before any callback ran, and the core's state is unchanged.</summary>
    public sealed record Superseded(SupersededReason Reason) : EditAdmission;
}
