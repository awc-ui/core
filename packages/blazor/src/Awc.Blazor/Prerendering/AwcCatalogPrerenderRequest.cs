using System.Text.Json;

namespace Awc.Blazor.Prerendering;

/// <summary>The implemented catalog's initial presentation, bound value, and ordered children.</summary>
/// <remarks>The snapshot owns its JSON lifetime and omits operation identity and snapshot revision counters.</remarks>
public sealed record AwcCatalogPrerenderRequest : AwcPrerenderRequest
{
    internal AwcCatalogPrerenderRequest(string tag, JsonElement snapshot)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(tag);
        if (snapshot.ValueKind != JsonValueKind.Object)
            throw new ArgumentException("A catalog snapshot must be an object.", nameof(snapshot));
        Tag = tag;
        Snapshot = snapshot.Clone();
    }

    /// <inheritdoc />
    public override string Tag { get; }

    /// <summary>The initial presentation, value, and ordered children, in the existing wire format.</summary>
    public JsonElement Snapshot { get; }

    /// <summary>Compares the tag and JSON structurally, without depending on a document's lifetime.</summary>
    public bool Equals(AwcCatalogPrerenderRequest? other) =>
        ReferenceEquals(this, other) || other is not null && base.Equals(other) &&
        StringComparer.Ordinal.Equals(Tag, other.Tag) && JsonElement.DeepEquals(Snapshot, other.Snapshot);

    /// <inheritdoc />
    public override int GetHashCode() => HashCode.Combine(base.GetHashCode(), Tag);
}
