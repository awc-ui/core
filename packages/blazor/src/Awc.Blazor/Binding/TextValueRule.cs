namespace Awc.Blazor.Internal.Binding;

/// <summary>
/// The FR-20 null and empty rule of <c>MdTextField</c>, as Blazor's built-in text inputs apply it:
/// a <see langword="null"/> model renders as an empty field, and clearing the field commits <c>""</c>.
/// Whitespace is not empty, and nothing is trimmed.
/// </summary>
/// <param name="EmptyCommitsNull">
/// The opt-in: when <see langword="true"/>, an empty Draft commits <see langword="null"/> instead of <c>""</c>.
/// Off by default. The public <c>MdTextField</c> parameter that sets it comes with that component's surface.
/// </param>
internal readonly record struct TextValueRule(bool EmptyCommitsNull)
{
    /// <summary>
    /// The value comparer for a <c>string?</c> text binding: ordinal, with <see langword="null"/> equal to
    /// <c>""</c> because both render as the same empty field. A setter that normalizes one to the other
    /// therefore echoes an acknowledgement, not an app write.
    /// </summary>
    public static IEqualityComparer<string?> ValueComparer { get; } = new NullEqualsEmptyComparer();

    /// <summary>The Draft value shown for <paramref name="model"/>.</summary>
    public string Render(string? model) => model ?? string.Empty;

    /// <summary>The model value committed for <paramref name="draft"/>.</summary>
    public string? Commit(string? draft) => string.IsNullOrEmpty(draft)
        ? (EmptyCommitsNull ? null : string.Empty)
        : draft;

    private sealed class NullEqualsEmptyComparer : IEqualityComparer<string?>
    {
        public bool Equals(string? x, string? y) => string.Equals(x ?? string.Empty, y ?? string.Empty, StringComparison.Ordinal);

        public int GetHashCode(string? obj) => StringComparer.Ordinal.GetHashCode(obj ?? string.Empty);
    }
}
