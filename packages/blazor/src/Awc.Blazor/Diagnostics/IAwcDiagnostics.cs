namespace Awc.Blazor.Internal.Diagnostics;

/// <summary>
/// The single port through which the Library reports misuse or failure. Arguments are
/// identifiers (component, parameter, member, tag, version) or counts, never field values.
/// </summary>
internal interface IAwcDiagnostics
{
    /// <summary>
    /// Reports <paramref name="descriptor"/>. Each argument must match its declared kind:
    /// an <see cref="int"/> for the count kind, a non-null <see cref="string"/> for every other kind.
    /// </summary>
    /// <exception cref="ArgumentException">
    /// The argument count does not match the descriptor, or an argument does not match its declared kind.
    /// Both are programmer errors and are thrown even when the category is filtered out.
    /// </exception>
    void Report(AwcDiagnosticDescriptor descriptor, params object[] args);
}
