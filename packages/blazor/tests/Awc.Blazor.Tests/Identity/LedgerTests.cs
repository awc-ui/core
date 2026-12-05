using Awc.Blazor.Internal.Identity;
using Xunit;
namespace Awc.Blazor.Tests.Identity;

public sealed class LedgerTests
{
    private static IdentityKey Key(string name, string source = "memberPath") => new(IdentityKey.DigestOf(name), "MdTextField", "Tests.Model", source, source == "memberPath" ? name : "-", source == "id" ? IdentityKey.DigestOf(name) : null);
    private static IdentityMap Map(params IdentityKey[] keys) => new(keys.Select(k => new IdentityEntry(k.Digest, Guid.NewGuid())).ToArray());
    [Fact] public async Task UniqueKeysRestoreAndCloseOnRendered()
    {
        var keys = new[] { Key("id", "id"), Key("name", "name"), Key("a.Text"), Key("b.Text"), Key("type", "type") };
        var ledger = new ControlIdentityLedger(); var map = Map(keys); ledger.Open(map);
        var claims = keys.Select(k => ledger.Claim(k, true)).ToArray();
        Assert.All(claims, c => Assert.False(c.Verdict.IsCompleted));
        ledger.Rendered(claims[^1]);
        Assert.Equal(map.Entries.Select(e => e.Id), claims.Select(c => c.Id));
        foreach (var c in claims) Assert.Equal(ControlIdentityVerdict.Restored, await c.Verdict);
        var closed = Assert.Single(ledger.Signals); Assert.Equal((5, 5, 0), (closed.Persisted, closed.Claimed, closed.Flagged));
    }
    [Fact] public void EarlierRenderAcknowledgementCannotCloseTheExhaustingClaimsWindow()
    {
        var key = Key("item.Text");
        var ledger = new ControlIdentityLedger();
        ledger.Open(Map(key, key));
        var earlierBatch = ledger.Claim(key, true);
        var exhaustingBatch = ledger.Claim(key, true);
        ledger.Rendered(earlierBatch); // Server acknowledges a previously sent render batch.
        Assert.False(ledger.Window!.Closed);
        Assert.False(exhaustingBatch.Verdict.IsCompleted);
        Assert.Empty(ledger.Signals);
        var extra = ledger.Claim(key, true);
        ledger.Rendered(extra);
        Assert.False(ledger.Window.Closed);
        ledger.Rendered(exhaustingBatch);
        Assert.True(ledger.Window.Closed);
        Assert.Equal("count", Assert.Single(ledger.Signals, s => s.Kind == "unstable").Reason);
        ledger.Rendered(exhaustingBatch);
        Assert.Single(ledger.Signals, s => s.Kind == "closed");
    }
    [Fact] public void DisposedExhaustingClaimStillAllowsCeilingClosure()
    {
        var key = Key("a");
        var ledger = new ControlIdentityLedger();
        ledger.Open(Map(key));
        var claim = ledger.Claim(key, true);
        ledger.Release(claim);
        Assert.False(ledger.Window!.Closed);
        ledger.Close();
        Assert.True(ledger.Window.Closed);
        Assert.True(claim.Verdict.IsCanceled);
    }
    [Fact] public void TwentySharedClaimsRestorePositionally()
    {
        var key = Key("item.Text"); var map = Map(Enumerable.Repeat(key, 20).ToArray());
        var ledger = new ControlIdentityLedger(); ledger.Open(map);
        var claims = Enumerable.Range(0,20).Select(_ => ledger.Claim(key,true)).ToArray(); ledger.Rendered(claims[^1]);
        Assert.Equal(map.Entries.Select(e => e.Id), claims.Select(c => c.Id)); Assert.All(claims, c => Assert.False(c.IsUniqueInWindow));
        Assert.DoesNotContain(ledger.Signals, s => s.Kind == "unstable");
    }
    [Fact] public async Task ReorderedSharedKeyKeepsSwappedIdentitiesAndFlagsPosition()
    {
        var shared = Key("type", "type"); var unique = Key("unique"); var map = Map(shared, unique, shared);
        var ledger = new ControlIdentityLedger(); ledger.Open(map);
        ledger.Claim(unique,true); var a=ledger.Claim(shared,true); var b=ledger.Claim(shared,true); ledger.Rendered(b);
        Assert.Equal(map.Entries[0].Id, a.Id); Assert.Equal(map.Entries[2].Id, b.Id);
        Assert.Equal(ControlIdentityVerdict.Flagged, await a.Verdict);
        Assert.Equal("position", Assert.Single(ledger.Signals,s=>s.Kind=="unstable").Reason);
    }
    [Theory] [InlineData(true)] [InlineData(false)] public void ExtrasDoNotShiftRestoredRanks(bool sharedExtra)
    {
        var a=Key("item.Text");var b=Key("b");var ledger=new ControlIdentityLedger();ledger.Open(Map(a,b,a));
        if(!sharedExtra) ledger.Claim(Key("fresh"),true);
        ledger.Claim(a,true);ledger.Claim(b,true);var last=ledger.Claim(a,true);
        if(sharedExtra) { var extra=ledger.Claim(a,true); Assert.Null(extra.EntryIndex); }
        ledger.Rendered(last);
        Assert.Equal(sharedExtra ? new[]{"count"} : [],ledger.Signals.Where(s=>s.Kind=="unstable").Select(s=>s.Reason));
    }
    [Fact] public void RemovalIgnoresUnclaimedUniqueAndReportsClaimedShared()
    {
        var a=Key("item.Text");var ledger=new ControlIdentityLedger();ledger.Open(Map(a,a,Key("unique")));
        ledger.Claim(a,true);ledger.Close();Assert.Equal("count",Assert.Single(ledger.Signals,s=>s.Kind=="unstable").Reason);
    }
    [Fact] public async Task LateOrphanIsFreshAndReportsOnce()
    {
        var a=Key("a");var map=Map(a);var ledger=new ControlIdentityLedger();ledger.Open(map);ledger.Close();
        var late=ledger.Claim(a,true);ledger.Claim(a,true);
        Assert.NotEqual(map.Entries[0].Id,late.Id);Assert.Equal(ControlIdentityVerdict.Flagged,await late.Verdict);
        Assert.Equal("late",Assert.Single(ledger.Signals,s=>s.Kind=="unstable").Reason);
    }
    [Fact] public async Task NoStateIsFreshWithoutWindow()
    {
        var ledger=new ControlIdentityLedger();var c=ledger.Claim(Key("a"),true);
        Assert.Equal(ControlIdentityVerdict.Fresh,await c.Verdict);Assert.Null(ledger.Window);Assert.Empty(ledger.Signals);
        Assert.Null(IdentityMap.Decode("{\"v\":2,\"keys\":[],\"entries\":[]}"u8.ToArray()));
    }
    [Fact] public async Task NewDeliveryClosesOldWindowAndResetsOrdinals()
    {
        var key=Key("item.Text");var ledger=new ControlIdentityLedger();ledger.Open(Map(key,key));var old=ledger.Claim(key,true);
        ledger.Open(Map(key));Assert.Equal(ControlIdentityVerdict.Flagged,await old.Verdict);
        var next=ledger.Claim(key,true);Assert.Equal(0,next.Ordinal);ledger.Rendered(next);
        Assert.Equal(2,ledger.Signals.Count(s=>s.Kind=="closed"));
    }
    [Fact] public void LiveOwnerRefusesIdentityWithoutWarning()
    {
        var key=Key("a");var map=Map(key);var ledger=new ControlIdentityLedger();ledger.Open(map);var owner=ledger.Claim(key,true);ledger.Rendered(owner);
        ledger.Open(map);var next=ledger.Claim(key,true);ledger.Rendered(next);
        Assert.NotEqual(owner.Id,next.Id);Assert.Null(next.EntryIndex);Assert.DoesNotContain(ledger.Signals,s=>s.Kind=="unstable");
        ledger.Release(owner);ledger.Open(map);Assert.Equal(owner.Id,ledger.Claim(key,true).Id);
    }
    [Fact] public void DuplicateIdsAreOnlyLiveInteractiveAndReportedOnceAcrossTypes()
    {
        var key=Key("private-id","id");var ledger=new ControlIdentityLedger();ledger.Claim(key,false);var a=ledger.Claim(key,true);
        Assert.Empty(ledger.Signals);ledger.Claim(key with { Component="Other",Digest=IdentityKey.DigestOf("Other") },true);ledger.Claim(key,true);
        Assert.Single(ledger.Signals);Assert.Equal("duplicate",ledger.Signals[0].Kind);ledger.Release(a);
    }
    [Fact]
    public void ReleasedFreshControlsLeaveNoHistoricalOrdinal()
    {
        var ledger = new ControlIdentityLedger();
        var keys = Enumerable.Range(0, 256).Select(index => Key($"row-{index}", "name")).ToArray();
        foreach (var key in keys)
        {
            ledger.Release(ledger.Claim(key, true));
        }

        foreach (var key in keys)
        {
            var claim = ledger.Claim(key, true);
            Assert.Equal(0, claim.Ordinal);
            ledger.Release(claim);
        }
    }

    [Fact]
    public void ARejectedIdentityKeepsItsOrdinalWhileAnotherClaimIsLive()
    {
        var ledger = new ControlIdentityLedger();
        var key = Key("private-id", "id");
        var first = ledger.Claim(key, true, supportsDraftRecovery: true);
        var replacement = ledger.ReplaceRejected(first);
        var second = ledger.Claim(key, true, supportsDraftRecovery: true);
        Assert.Equal(0, replacement.Ordinal);
        Assert.Equal(1, second.Ordinal);

        ledger.Release(first);
        ledger.Release(second);
        var third = ledger.Claim(key, true, supportsDraftRecovery: true);
        Assert.Equal(2, third.Ordinal);
        Assert.Single(ledger.Signals, signal => signal.Kind == "duplicate");

        ledger.Release(replacement);
        ledger.Release(third);
        var next = ledger.Claim(key, true, supportsDraftRecovery: true);
        Assert.Equal(1, next.Ordinal);
        ledger.Claim(key, true, supportsDraftRecovery: true);
        Assert.Equal(2, ledger.Signals.Count(signal => signal.Kind == "duplicate"));
    }

    [Fact]
    public void ExhaustedDraftClaimHistoryCannotRecycleZeroOutsideARestoreWindow()
    {
        var ledger = new ControlIdentityLedger();
        for (var index = 0; index < ControlIdentityLedger.DraftClaimHistoryCapacity; index++)
        {
            var claim = ledger.Claim(Key($"row-{index}", "id"), true, supportsDraftRecovery: true);
            Assert.Equal(0, claim.Ordinal);
            ledger.Release(claim);
        }

        var key = Key("new-field", "id");
        var fresh = ledger.Claim(key, true, supportsDraftRecovery: true);
        Assert.Equal(1, fresh.Ordinal);
        ledger.Release(fresh);

        var map = Map(key);
        ledger.Open(map);
        var restored = ledger.Claim(key, true, supportsDraftRecovery: true);
        Assert.Equal(0, restored.Ordinal);
        Assert.Equal(map.Entries[0].Id, restored.Id);
        Assert.True(restored.AllowsDraftRecovery);
    }

    [Fact]
    public void RejectedRestoredSiblingKeepsItsDraftIneligibility()
    {
        var key = Key("private-id", "id");
        var ledger = new ControlIdentityLedger();
        ledger.Open(Map(key, key));
        var first = ledger.Claim(key, true, supportsDraftRecovery: true);
        var second = ledger.Claim(key, true, supportsDraftRecovery: true);
        ledger.Rendered(second);
        Assert.False(first.IsUniqueInWindow);

        var replacement = ledger.ReplaceRejected(first);
        Assert.Equal(first.Ordinal, replacement.Ordinal);
        Assert.False(replacement.IsUniqueInWindow);
        Assert.False(replacement.AllowsDraftRecovery);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void FreshZeroInAnOpenWindowCannotRecoverAUsedDraft(bool matchingGuidIsAlreadyLive)
    {
        var ledger = new ControlIdentityLedger();
        var key = Key("draft-field", "id");
        var previous = ledger.Claim(key, true, supportsDraftRecovery: true);
        if (matchingGuidIsAlreadyLive)
        {
            ledger.Open(new IdentityMap([new(key.Digest, previous.Id)]));
        }
        else
        {
            ledger.Release(previous);
            ledger.Open(Map(Key("unrelated")));
        }

        var fresh = ledger.Claim(key, true, supportsDraftRecovery: true);
        Assert.Equal(0, fresh.Ordinal);
        Assert.NotEqual(previous.Id, fresh.Id);
        Assert.Null(fresh.EntryIndex);
        Assert.False(fresh.AllowsDraftRecovery);
    }

    [Fact]
    public void RejectedFirstOwnerCannotRecoverWhenAnotherClaimMakesTheKeyAmbiguous()
    {
        var ledger = new ControlIdentityLedger();
        var key = Key("draft-field", "id");
        ledger.Open(Map(key, Key("pending")));
        var first = ledger.Claim(key, true, supportsDraftRecovery: true);
        Assert.True(first.IsUniqueInWindow);

        var replacement = ledger.ReplaceRejected(first);
        ledger.Claim(key, true, supportsDraftRecovery: true);
        Assert.False(first.IsUniqueInWindow);
        Assert.False(replacement.AllowsDraftRecovery);
    }

    [Fact]
    public void UnrelatedControlChurnDoesNotConsumeTextFieldDraftHistory()
    {
        var ledger = new ControlIdentityLedger();
        for (var index = 0; index < ControlIdentityLedger.DraftClaimHistoryCapacity; index++)
        {
            var key = Key($"action-{index}", "id") with { Component = "MdButton" };
            ledger.Release(ledger.Claim(key, true));
        }

        var claim = ledger.Claim(Key("draft-field", "id"), true, supportsDraftRecovery: true);
        Assert.Equal(0, claim.Ordinal);
        Assert.True(claim.AllowsDraftRecovery);
    }

    [Fact]
    public void ClosedWindowReleasesClaimObjectsAndKeepsLateDiagnosticCounts()
    {
        var ledger = new ControlIdentityLedger();
        var key = Key("shared", "id");
        ledger.Open(Map(key, key, key));
        var first = ledger.Claim(key, true, supportsDraftRecovery: true);
        var second = ledger.Claim(key, true, supportsDraftRecovery: true);
        ledger.Release(first);
        ledger.Close();
        ledger.Release(second);

        Assert.Empty(ledger.Window!.Claims);
        Assert.Null(ledger.Window.ExhaustingClaim);
        Assert.True(first.Verdict.IsCanceled);
        ledger.Claim(key, true, supportsDraftRecovery: true);
        var late = Assert.Single(ledger.Signals, signal => signal.Reason == "late");
        Assert.Equal((0, 1, 3, 2), (late.First, late.Last, late.Persisted, late.Claimed));
    }

    [Fact] public void DisposeCancelsPendingVerdictWithoutClosing()
    {
        var key=Key("a");var ledger=new ControlIdentityLedger();ledger.Open(Map(key,key));var c=ledger.Claim(key,true);ledger.Dispose();
        Assert.True(c.Verdict.IsCanceled);Assert.Empty(ledger.Signals);
    }
    [Fact] public void MapRoundTripsAndMeetsByteBound()
    {
        var map=Map(Enumerable.Repeat(Key("item.Text"),200).Concat(new[]{Key("a"),Key("b"),Key("c")}).ToArray());
        var bytes=map.Encode();Assert.True(bytes.Length<=42*203+19*4+30);Assert.Equal(map.Entries,IdentityMap.Decode(bytes)!.Entries);
        Assert.DoesNotContain("item.Text",System.Text.Encoding.UTF8.GetString(bytes));
        Assert.Null(IdentityMap.Decode("{\"v\":1,\"keys\":[],\"entries\":[[0,\"0123456789abcdef0123456789abcdef\"]]}"u8.ToArray()));
    }
}
