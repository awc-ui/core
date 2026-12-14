namespace Awc.Blazor.Prerendering;

/// <summary>
/// What the prerender port receives for one component (AD-12): the Core tag, the component's
/// parameter values, and its registration-only children. The Library generates one sealed record
/// per component kind, for example <c>MdTextFieldPrerenderRequest</c>, whose members equal the
/// component's bound value, parameters, and slot parameters.
/// </summary>
/// <remarks>
/// <see cref="ToString"/> names only the type and the tag, so a request that reaches a log never
/// carries a member value (NFR-6). Two requests are equal when their types, children (element by
/// element, in order), and members are equal.
/// </remarks>
public abstract record AwcPrerenderRequest
{
    private readonly IReadOnlyList<AwcPrerenderChild> _children = [];

    private protected AwcPrerenderRequest()
    {
    }

    /// <summary>The Core element's tag, for example <c>awc-text-field</c>.</summary>
    public abstract string Tag { get; }

    /// <summary>
    /// The component's registration-only children in order, each with its child key (AD-4).
    /// Empty for a component without registration-only children.
    /// </summary>
    /// <exception cref="ArgumentNullException">Set to <see langword="null"/>.</exception>
    public IReadOnlyList<AwcPrerenderChild> Children
    {
        get => _children;
        init
        {
            ArgumentNullException.ThrowIfNull(value);
            _children = value;
        }
    }

    /// <summary>Compares the type and the children element by element, then (in a derived record) its members.</summary>
    /// <param name="other">The request to compare with.</param>
    /// <returns><see langword="true"/> when both requests are equal.</returns>
    public virtual bool Equals(AwcPrerenderRequest? other) =>
        ReferenceEquals(this, other) ||
        (other is not null && EqualityContract == other.EqualityContract && _children.SequenceEqual(other._children));

    /// <summary>A hash of the type and the children, consistent with <see cref="Equals(AwcPrerenderRequest?)"/>.</summary>
    /// <returns>The hash code.</returns>
    public override int GetHashCode()
    {
        var hash = new HashCode();
        hash.Add(EqualityContract);
        foreach (var child in _children)
        {
            hash.Add(child);
        }

        return hash.ToHashCode();
    }

    /// <summary>Names the type and the tag only, never a member value (NFR-6).</summary>
    /// <returns>For example <c>MdTextFieldPrerenderRequest { Tag = awc-text-field }</c>.</returns>
    public sealed override string ToString() => $"{GetType().Name} {{ Tag = {Tag} }}";
}

/// <summary>One registration-only child of a prerender request (AD-4).</summary>
/// <remarks>
/// <see cref="ToString"/> names the type and <see cref="Data"/> only, never <see cref="Key"/>, which can
/// be a child's value (NFR-6).
/// </remarks>
/// <param name="Key">The child key, unique among its parent's children.</param>
/// <param name="Data">The child's own request.</param>
/// <exception cref="ArgumentNullException"><paramref name="Key"/> or <paramref name="Data"/> is <see langword="null"/>.</exception>
public sealed record AwcPrerenderChild(string Key, AwcPrerenderRequest Data)
{
    private readonly string _key = Key ?? throw new ArgumentNullException(nameof(Key));

    private readonly AwcPrerenderRequest _data = Data ?? throw new ArgumentNullException(nameof(Data));

    /// <summary>The child key, unique among its parent's children.</summary>
    /// <exception cref="ArgumentNullException">Set to <see langword="null"/>.</exception>
    public string Key
    {
        get => _key;
        init => _key = value ?? throw new ArgumentNullException(nameof(value));
    }

    /// <summary>The child's own request.</summary>
    /// <exception cref="ArgumentNullException">Set to <see langword="null"/>.</exception>
    public AwcPrerenderRequest Data
    {
        get => _data;
        init => _data = value ?? throw new ArgumentNullException(nameof(value));
    }

    /// <summary>Names the type and the child's request only, never the key (NFR-6).</summary>
    /// <returns>For example <c>AwcPrerenderChild { Data = MdTabPrerenderRequest { Tag = awc-tab } }</c>.</returns>
    public override string ToString() => $"{nameof(AwcPrerenderChild)} {{ Data = {Data} }}";
}
