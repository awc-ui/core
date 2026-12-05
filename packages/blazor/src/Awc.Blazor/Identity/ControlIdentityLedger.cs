namespace Awc.Blazor.Internal.Identity;

internal enum ControlIdentityVerdict { Fresh, Restored, Flagged }
internal sealed class ControlIdentity(IdentityKey key, Guid id, int ordinal, bool interactive)
{
    internal IdentityKey Key { get; } = key;
    internal string CanonicalKey => Key.CanonicalKey;
    internal Guid Id { get; } = id;
    internal int Ordinal { get; set; } = ordinal;
    internal bool Interactive { get; } = interactive;
    internal string? RestoreHint { get; set; }
    internal bool IsUniqueInWindow { get; set; } = true;
    internal bool AllowsDraftRecovery { get; init; } = true;
    internal int? EntryIndex { get; set; }
    internal TaskCompletionSource<ControlIdentityVerdict> Completion { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
    internal Task<ControlIdentityVerdict> Verdict => Completion.Task;
}
internal sealed class IdentityWindow(IdentityMap map)
{
    internal IdentityMap Map { get; } = map;
    internal List<ControlIdentity> Claims { get; } = [];
    internal HashSet<int> Taken { get; } = [];
    internal Dictionary<string, int> Ordinals { get; } = new(StringComparer.Ordinal);
    internal HashSet<string> Flagged { get; } = new(StringComparer.Ordinal);
    internal HashSet<string> Late { get; } = new(StringComparer.Ordinal);
    internal bool Closed { get; set; }
    internal ControlIdentity? ExhaustingClaim { get; set; }
}
internal sealed record IdentitySignal(string Kind, IdentityKey? Key, int First, int Last, int Persisted, int Claimed, int Flagged, string Reason);

// Pure, synchronous ledger. The adapter serializes access and translates signals to diagnostics.
internal sealed class ControlIdentityLedger
{
    internal const int DraftClaimHistoryCapacity = 4096;

    private readonly HashSet<ControlIdentity> _live = [];
    private readonly Dictionary<string, (int Count, int NextOrdinal)> _liveKeys = new(StringComparer.Ordinal);
    private readonly Dictionary<string, (int Count, bool Reported)> _liveIds = new(StringComparer.Ordinal);
    private readonly HashSet<string> _usedDraftClaims = new(StringComparer.Ordinal);
    internal List<IdentitySignal> Signals { get; } = [];
    internal IdentityWindow? Window { get; private set; }
    internal IdentityMap? ClearWindow()
    {
        var closed = Close();
        Window = null;
        return closed;
    }
    internal void Open(IdentityMap map)
    {
        Close(); Window = new(map);
    }
    internal ControlIdentity Claim(IdentityKey key, bool interactive, bool supportsDraftRecovery = false)
    {
        var window = interactive ? Window : null;
        var active = _liveKeys.GetValueOrDefault(key.Digest);
        var draftClaim = interactive && supportsDraftRecovery && key.Source == "id";
        // Only ordinal zero can recover a draft. Once history fills, a new
        // fresh claim cannot prove it is the first owner of that draft key.
        var cannotReissueDraft = draftClaim &&
            (_usedDraftClaims.Count == DraftClaimHistoryCapacity || _usedDraftClaims.Contains(key.Digest));
        var ordinal = Math.Max(active.NextOrdinal, cannotReissueDraft ? 1 : 0);
        int? restored = null; var id = Guid.NewGuid();
        if (window is { Closed: false })
        {
            ordinal = window.Ordinals.GetValueOrDefault(key.Digest);
            window.Ordinals[key.Digest] = ordinal + 1;
            var candidates = window.Map.Entries.Select((e, i) => (e, i)).Where(p => p.e.Key == key.Digest).ToArray();
            if (ordinal < candidates.Length)
            {
                var candidate = candidates[ordinal];
                window.Taken.Add(candidate.i);
                if (!_live.Any(c => c.Id == candidate.e.Id)) { id = candidate.e.Id; restored = candidate.i; }
            }
        }
        var claim = new ControlIdentity(key, id, ordinal, interactive)
        {
            EntryIndex = restored,
            AllowsDraftRecovery = !cannotReissueDraft || restored.HasValue,
        };
        if (interactive && key.IdDigest is { } idDigest)
        {
            var existingId = _liveIds.GetValueOrDefault(idDigest);
            if (existingId.Count > 0 && !existingId.Reported)
            {
                Signals.Add(new("duplicate", key, 0, 0, 0, 0, 0, ""));
            }

            _liveIds[idDigest] = (existingId.Count + 1, existingId.Count > 0);
        }

        if (draftClaim && ordinal == 0 && _usedDraftClaims.Count < DraftClaimHistoryCapacity)
        {
            _usedDraftClaims.Add(key.Digest);
        }

        _liveKeys[key.Digest] = (active.Count + 1, Math.Max(active.NextOrdinal, ordinal + 1));
        _live.Add(claim);
        if (window is { Closed: false })
        {
            window.Claims.Add(claim);
            if (window.ExhaustingClaim is null && window.Taken.Count == window.Map.Entries.Count)
                window.ExhaustingClaim = claim;
            var same = window.Claims.Where(c => c.Key.Digest == key.Digest).ToArray();
            var unique = same.Length == 1 && window.Map.Entries.Count(e => e.Key == key.Digest) <= 1;
            foreach (var c in same) c.IsUniqueInWindow = unique;
        }
        else
        {
            if (window is { Closed: true } && window.Map.Entries.Where((e, i) => e.Key == key.Digest && !window.Taken.Contains(i)).Any())
            {
                if (window.Late.Add(key.Digest)) Signal(window, claim, "late");
                claim.Completion.TrySetResult(ControlIdentityVerdict.Flagged);
            }
            else claim.Completion.TrySetResult(ControlIdentityVerdict.Fresh);
        }
        return claim;
    }
    internal IdentityMap? Rendered(ControlIdentity claim) =>
        Window is { Closed: false } window && ReferenceEquals(window.ExhaustingClaim, claim) ? Close() : null;

    internal IdentityMap? Close()
    {
        if (Window is not { Closed: false } window) return null;
        window.Closed = true;
        var restored = window.Claims.Where(c => c.EntryIndex.HasValue).ToArray();
        var ranks = restored.Select(c => c.EntryIndex!.Value).Order().Select((entry, rank) => (entry, rank)).ToDictionary(p => p.entry, p => p.rank);
        foreach (var group in window.Claims.GroupBy(c => c.Key.Digest))
        {
            var persisted = window.Map.Entries.Count(e => e.Key == group.Key);
            var count = group.Count();
            if (persisted > 0 && count != persisted) Signal(window, group.First(), "count");
            else if ((persisted > 1 || count > 1) && restored.Select((c, rank) => (c, rank)).Any(p => p.c.Key.Digest == group.Key && ranks[p.c.EntryIndex!.Value] != p.rank))
                Signal(window, group.First(), "position");
        }
        foreach (var c in window.Claims)
            c.Completion.TrySetResult(window.Flagged.Contains(c.Key.Digest) ? ControlIdentityVerdict.Flagged : c.EntryIndex.HasValue ? ControlIdentityVerdict.Restored : ControlIdentityVerdict.Fresh);
        Signals.Add(new("closed", null, 0, 0, window.Map.Entries.Count, window.Claims.Count, window.Flagged.Count, ""));
        window.Claims.Clear();
        window.ExhaustingClaim = null;
        return window.Map;
    }
    private void Signal(IdentityWindow window, ControlIdentity claim, string reason)
    {
        if (reason != "late" && !window.Flagged.Add(claim.Key.Digest)) return;
        var count = window.Ordinals.GetValueOrDefault(claim.Key.Digest);
        Signals.Add(new("unstable", claim.Key, count == 0 ? claim.Ordinal : 0,
            count == 0 ? claim.Ordinal : count - 1, window.Map.Entries.Count(e => e.Key == claim.Key.Digest), count, 0, reason));
    }
    internal ControlIdentity ReplaceRejected(ControlIdentity claim)
    {
        if (!claim.Interactive || !_live.Contains(claim))
            throw new InvalidOperationException("Only a live interactive identity can be replaced.");

        // This is a fresh registration of an existing instance, outside restore-window accounting.
        var replacement = new ControlIdentity(claim.Key, Guid.NewGuid(), claim.Ordinal, interactive: true)
        {
            IsUniqueInWindow = claim.IsUniqueInWindow,
            AllowsDraftRecovery = false,
        };
        replacement.Completion.SetResult(ControlIdentityVerdict.Fresh);
        _live.Remove(claim);
        _live.Add(replacement);
        claim.Completion.TrySetCanceled();
        return replacement;
    }

    internal void Release(ControlIdentity claim)
    {
        if (!_live.Remove(claim))
        {
            return;
        }

        var active = _liveKeys[claim.Key.Digest];
        if (active.Count == 1)
        {
            _liveKeys.Remove(claim.Key.Digest);
        }
        else
        {
            _liveKeys[claim.Key.Digest] = (active.Count - 1, active.NextOrdinal);
        }

        if (claim.Interactive && claim.Key.IdDigest is { } idDigest)
        {
            var activeId = _liveIds[idDigest];
            if (activeId.Count == 1)
            {
                _liveIds.Remove(idDigest);
            }
            else
            {
                _liveIds[idDigest] = (activeId.Count - 1, activeId.Reported);
            }
        }

        claim.Completion.TrySetCanceled();
    }

    internal void Dispose()
    {
        foreach (var claim in _live)
        {
            claim.Completion.TrySetCanceled();
        }

        _live.Clear();
        _liveKeys.Clear();
        _liveIds.Clear();
        _usedDraftClaims.Clear();
        Window = null;
    }
}
