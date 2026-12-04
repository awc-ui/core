namespace Awc.Blazor.Internal.Binding;

/// <summary>
/// One user change to a Draft value, as the AD-6 envelope carries it: the Binding generation and
/// Model revision the Draft was based on, and the Edit sequence within that generation.
/// </summary>
internal sealed record Edit<TValue>(long BindingGeneration, long BaseRevision, long Sequence, TValue Value);
