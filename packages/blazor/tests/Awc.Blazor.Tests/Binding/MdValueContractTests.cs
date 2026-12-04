using Awc.Blazor.Binding;
using Awc.Blazor.Internal.Binding;
using Xunit;

namespace Awc.Blazor.Tests.Binding;

public sealed class MdValueContractTests
{
    private static readonly TimeSpan Ceiling = TimeSpan.FromSeconds(30);
    private static readonly TimeSpan TestTimeout = TimeSpan.FromSeconds(5);

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task AcceptedEditCommitsAndReconcilesWithoutExecutingTwice(bool normalizeToNull)
    {
        var calls = 0;
        var contract = new MdValueContract<string?>("initial", (_, _) =>
        {
            calls++;
            return Task.FromResult(normalizeToNull ? MdEditResult<string?>.Accept(null) : MdEditResult<string?>.Accept());
        });
        var seen = new List<MdEditOutcome<string?>>();
        contract.Outcome += seen.Add;
        using var owner = contract.Attach("first field", 0, Ceiling);
        var edit = new Edit<string?>(0, 0, 1, "draft");

        Assert.Equal(normalizeToNull, MdDecision(normalizeToNull).HasValue);
        var outcome = await owner.DeliverAsync(edit, TestContext.Current.CancellationToken);
        var replay = await owner.DeliverAsync(edit, TestContext.Current.CancellationToken);
        Assert.Equal(MdEditOutcomeKind.Accepted, outcome.Result.Kind);
        Assert.True(outcome.Result.HasValue);
        Assert.Equal(normalizeToNull ? null : "draft", outcome.Result.Value);
        Assert.Equal(outcome.Result.Value, contract.Value);
        Assert.Equal(outcome.Result.Value, replay.Result.Value);
        Assert.Equal(0, contract.Revision);
        Assert.Equal((0L, 0L, 1L), (outcome.BindingGeneration, outcome.BaseRevision, outcome.Sequence));
        Assert.Single(seen);
        Assert.Equal(1, calls);

        static MdEditResult<string?> MdDecision(bool normalize) =>
            normalize ? MdEditResult<string?>.Accept(null) : MdEditResult<string?>.Accept();
    }

    [Fact]
    public async Task RejectionKeepsCommittedValueAndReplaysItsValidationMessage()
    {
        var calls = 0;
        var contract = new MdValueContract<string>("initial", (_, _) =>
        {
            calls++;
            return Task.FromResult(MdEditResult<string>.Reject("Enter a name."));
        });
        using var owner = contract.Attach("first field", 0, Ceiling);
        var edit = new Edit<string>(0, 0, 1, "invalid");
        var outcome = await owner.DeliverAsync(edit, TestContext.Current.CancellationToken);
        var replay = await owner.DeliverAsync(edit, TestContext.Current.CancellationToken);

        Assert.Equal(MdEditOutcomeKind.Rejected, outcome.Result.Kind);
        Assert.Equal("Enter a name.", replay.Result.Message);
        Assert.False(outcome.Result.HasValue);
        Assert.Equal("initial", contract.Value);
        Assert.Equal(0, contract.Revision);
        Assert.Equal(1, calls);
    }

    [Fact]
    public async Task WrongGenerationRevisionAndSequenceNeverStartAcceptance()
    {
        var calls = 0;
        var contract = new MdValueContract<string>("initial", (_, _) =>
        {
            calls++;
            return Task.FromResult(MdEditResult<string>.Accept());
        });
        using var owner = contract.Attach("first field", 2, Ceiling);
        await owner.DeliverAsync(new(2, 0, 4, "current"), TestContext.Current.CancellationToken);

        foreach (var edit in new Edit<string>[]
        {
            new(1, 0, 5, "old generation"),
            new(3, 0, 5, "future generation"),
            new(2, 1, 5, "future revision"),
            new(2, 0, 2, "old sequence"),
            new(2, 0, long.MaxValue, "out of range"),
        })
        {
            Assert.Equal(MdEditOutcomeKind.Superseded, (await owner.DeliverAsync(edit, TestContext.Current.CancellationToken)).Result.Kind);
        }

        Assert.Equal("current", contract.Value);
        Assert.Equal(1, calls);
    }

    [Fact]
    public async Task NewerEditSupersedesPendingAcceptanceAndKeepsTheNewestCommit()
    {
        var late = Pending<string>();
        var cancelled = default(CancellationToken);
        var calls = 0;
        var contract = new MdValueContract<string>("initial", (draft, token) =>
        {
            calls++;
            if (draft == "older")
            {
                cancelled = token;
                return late.Task;
            }

            return Task.FromResult(MdEditResult<string>.Accept());
        });
        using var owner = contract.Attach("first field", 0, Ceiling);
        var old = new Edit<string>(0, 0, 1, "older");
        var older = owner.DeliverAsync(old, TestContext.Current.CancellationToken);
        var duplicateInFlight = owner.DeliverAsync(old, TestContext.Current.CancellationToken);
        Assert.False(duplicateInFlight.IsCompleted);
        var newer = await owner.DeliverAsync(new(0, 0, 2, "newest"), TestContext.Current.CancellationToken);

        Assert.Equal(MdEditOutcomeKind.Accepted, newer.Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Superseded, (await older).Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Superseded, (await duplicateInFlight).Result.Kind);
        Assert.True(cancelled.IsCancellationRequested);
        late.SetResult(MdEditResult<string>.Accept("wrong"));
        Assert.Equal("newest", contract.Value);
        Assert.Equal(2, calls);
    }

    [Fact]
    public async Task SameValueResetAdvancesRevisionAndSupersedesThePendingEdit()
    {
        var late = Pending<string>();
        var snapshots = new List<ValueContractSnapshot<string>>();
        var contract = new MdValueContract<string>("initial", (draft, _) =>
            draft == "pending" ? late.Task : Task.FromResult(MdEditResult<string>.Accept()));
        using var owner = contract.Attach("first field", 0, Ceiling, onReset: snapshots.Add);
        var old = owner.DeliverAsync(new(0, 0, 1, "pending"), TestContext.Current.CancellationToken);

        contract.Reset("initial");

        Assert.Equal(1, contract.Revision);
        Assert.Equal(new ValueContractSnapshot<string>(0, 1, "initial"), Assert.Single(snapshots));
        Assert.Equal(MdEditOutcomeKind.Superseded, (await old).Result.Kind);
        late.SetResult(MdEditResult<string>.Accept("wrong"));
        Assert.Equal("initial", contract.Value);

        Assert.Equal(MdEditOutcomeKind.Superseded, (await owner.DeliverAsync(new(0, 0, 2, "old revision"), TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Superseded, (await owner.DeliverAsync(new(0, 1, 1, "reused sequence"), TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Accepted, (await owner.DeliverAsync(new(0, 1, 2, "after reset"), TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Equal("after reset", contract.Value);
        Assert.Equal(1, contract.Revision);
    }

    [Fact]
    public async Task ResetBeforeAttachSupersedesAnEditBasedOnTheDefaultBaseline()
    {
        var contract = new MdValueContract<string>("initial", (_, _) => Task.FromResult(MdEditResult<string>.Accept()));
        contract.Reset("authoritative");
        using var owner = contract.Attach("first field", 0, Ceiling);

        Assert.Equal(new ValueContractSnapshot<string>(0, 1, "authoritative"), owner.Read());
        Assert.Equal(MdEditOutcomeKind.Superseded, (await owner.DeliverAsync(new(0, 0, 1, "draft"), TestContext.Current.CancellationToken)).Result.Kind);
    }

    [Fact]
    public async Task RebindingSameContractStartsNewGenerationAtTheSameRevision()
    {
        var late = Pending<string>();
        var contract = new MdValueContract<string>("initial", (draft, _) =>
            draft == "pending" ? late.Task : Task.FromResult(MdEditResult<string>.Accept()));
        using var owner = contract.Attach("first field", 0, Ceiling);
        var old = owner.DeliverAsync(new(0, 0, 14, "pending"), TestContext.Current.CancellationToken);

        owner.Rebind(1);

        Assert.Equal(MdEditOutcomeKind.Superseded, (await old).Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Superseded, (await owner.DeliverAsync(new(0, 0, 15, "old generation"), TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Accepted, (await owner.DeliverAsync(new(1, 0, 1, "replacement"), TestContext.Current.CancellationToken)).Result.Kind);
        late.SetResult(MdEditResult<string>.Accept("wrong"));
        Assert.Equal(new ValueContractSnapshot<string>(1, 0, "replacement"), owner.Read());
    }

    [Fact]
    public async Task AContractCanHaveOneOwnerAndDetachIsScopedToThatOwner()
    {
        var late = Pending<string>();
        var contract = new MdValueContract<string>("old model", (_, _) => late.Task);
        using var original = contract.Attach("owner one", 0, Ceiling);
        var conflict = Assert.Throws<ValueContractOwnershipException>(() => contract.Attach("owner two", 0, Ceiling));
        Assert.Equal("owner one", conflict.CurrentOwner);
        Assert.Equal("owner two", conflict.RequestedOwner);
        Assert.Contains("owner one", conflict.Message);
        Assert.Contains("owner two", conflict.Message);

        var old = original.DeliverAsync(new(0, 0, 1, "old draft"), TestContext.Current.CancellationToken);
        original.Supersede();
        var nextContract = new MdValueContract<string>("new model", (_, _) => Task.FromResult(MdEditResult<string>.Accept()));
        using var replacement = nextContract.Attach("owner one", 1, Ceiling);
        using var attachedElsewhere = contract.Attach("owner two", 0, Ceiling);
        original.Dispose();
        Assert.Equal(MdEditOutcomeKind.Superseded, (await old).Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Superseded, (await replacement.DeliverAsync(new(0, 0, 1, "stale draft"), TestContext.Current.CancellationToken)).Result.Kind);

        late.SetResult(MdEditResult<string>.Accept("wrong"));
        Assert.Equal("old model", attachedElsewhere.Read().Value);
        Assert.Equal("new model", nextContract.Value);
    }

    [Fact]
    public async Task RetryableRequiresAnExplicitRetryOfTheOriginalEditAndCommitsOnce()
    {
        var drafts = new List<string>();
        var contract = new MdValueContract<string>("initial", (draft, _) =>
        {
            drafts.Add(draft);
            return Task.FromResult(drafts.Count == 1 ? MdEditResult<string>.Retryable() : MdEditResult<string>.Accept());
        });
        using var owner = contract.Attach("first field", 0, Ceiling);
        var edit = new Edit<string>(0, 0, 1, "draft");

        Assert.Equal(MdEditOutcomeKind.Retryable, (await owner.DeliverAsync(edit, TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Retryable, (await owner.DeliverAsync(edit, TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Single(drafts);
        Assert.Equal(MdEditOutcomeKind.Accepted, (await owner.RetryAfterReconciliationAsync(edit with { Value = "different" }, TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Accepted, (await owner.RetryAfterReconciliationAsync(edit, TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Equal(["draft", "draft"], drafts);
        Assert.Equal("draft", contract.Value);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task ThrowingOrCancelledValidatorCanRetryOnlyAfterReconciliation(bool cancel)
    {
        var calls = 0;
        var contract = new MdValueContract<string>("initial", (_, _) =>
        {
            if (++calls > 1)
            {
                return Task.FromResult(MdEditResult<string>.Accept());
            }

            return cancel
                ? Task.FromCanceled<MdEditResult<string>>(new CancellationToken(true))
                : throw new InvalidOperationException("validator failed");
        });
        using var owner = contract.Attach("first field", 0, Ceiling);
        var edit = new Edit<string>(0, 0, 1, "draft");

        Assert.Equal(MdEditOutcomeKind.Cancelled, (await owner.DeliverAsync(edit, TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Cancelled, (await owner.DeliverAsync(edit, TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Equal(1, calls);
        Assert.Equal("initial", contract.Value);
        Assert.Equal(MdEditOutcomeKind.Accepted, (await owner.RetryAfterReconciliationAsync(edit, TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Equal("draft", contract.Value);
        Assert.Equal(2, calls);
    }

    [Fact]
    public async Task ExplicitRetryCannotOverwriteANewerCommit()
    {
        var contract = new MdValueContract<string>("initial", (draft, _) => Task.FromResult(
            draft == "retry" ? MdEditResult<string>.Retryable() : MdEditResult<string>.Accept()));
        using var owner = contract.Attach("first field", 0, Ceiling);
        var edit = new Edit<string>(0, 0, 1, "retry");

        Assert.Equal(MdEditOutcomeKind.Retryable, (await owner.DeliverAsync(edit, TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Accepted, (await owner.DeliverAsync(new(0, 0, 2, "new"), TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Superseded, (await owner.RetryAfterReconciliationAsync(edit, TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Equal("new", contract.Value);
    }

    [Fact]
    public async Task InterruptionOfAnUnsettledDelegateDoesNotAuthorizeReplay()
    {
        var late = Pending<string>();
        var calls = 0;
        var validatorToken = default(CancellationToken);
        var contract = new MdValueContract<string>("initial", (_, token) =>
        {
            validatorToken = token;
            calls++;
            return late.Task;
        });
        using var owner = contract.Attach("first field", 0, Ceiling);
        using var cancellation = CancellationTokenSource.CreateLinkedTokenSource(TestContext.Current.CancellationToken);
        var edit = new Edit<string>(0, 0, 1, "draft");
        var processing = owner.DeliverAsync(edit, cancellation.Token);

        await cancellation.CancelAsync();

        Assert.Equal(MdEditOutcomeKind.Cancelled, (await Bounded(processing)).Result.Kind);
        Assert.True(validatorToken.IsCancellationRequested);
        Assert.Equal(MdEditOutcomeKind.Cancelled, (await owner.DeliverAsync(edit, TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Cancelled, (await owner.RetryAfterReconciliationAsync(edit, TestContext.Current.CancellationToken)).Result.Kind);
        late.SetResult(MdEditResult<string>.Accept("wrong"));
        Assert.Equal("initial", contract.Value);
        Assert.Equal(1, calls);
    }

    [Fact]
    public async Task DeadlineAbandonsTheSequenceAndRejectsLateResultWithoutReplay()
    {
        var clock = new ManualTime();
        var late = Pending<string>();
        var reported = new TaskCompletionSource<Exception>(TaskCreationOptions.RunContinuationsAsynchronously);
        var calls = 0;
        var validatorToken = default(CancellationToken);
        var contract = new MdValueContract<string>("initial", (draft, token) =>
        {
            calls++;
            validatorToken = token;
            return draft == "slow" ? late.Task : Task.FromResult(MdEditResult<string>.Accept());
        });
        using var owner = contract.Attach("first field", 0, Ceiling, clock, reportFault: ex => reported.TrySetResult(ex));
        var edit = new Edit<string>(0, 0, 1, "slow");
        var pending = owner.DeliverAsync(edit, TestContext.Current.CancellationToken);
        Assert.Equal(Ceiling, clock.Timer!.Due);
        clock.Timer.Fire();

        Assert.Equal(MdEditOutcomeKind.Cancelled, (await Bounded(pending)).Result.Kind);
        Assert.IsType<TimeoutException>(await Bounded(reported.Task));
        Assert.True(validatorToken.IsCancellationRequested);
        Assert.Equal(MdEditOutcomeKind.Cancelled, (await owner.DeliverAsync(edit, TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Cancelled, (await owner.RetryAfterReconciliationAsync(edit, TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Accepted, (await owner.DeliverAsync(new(0, 0, 2, "new"), TestContext.Current.CancellationToken)).Result.Kind);
        late.SetException(new InvalidOperationException("late error"));
        Assert.Equal("new", contract.Value);
        Assert.Equal(2, calls);
    }

    [Fact]
    public async Task SynchronousAcceptanceWorkCountsTowardTheAbandonmentCeiling()
    {
        var clock = new ManualTime();
        var calls = 0;
        var contract = new MdValueContract<string>("initial", (_, _) =>
        {
            calls++;
            clock.Advance(Ceiling);
            return Task.FromResult(MdEditResult<string>.Accept());
        });
        using var owner = contract.Attach("first field", 0, Ceiling, clock);
        var edit = new Edit<string>(0, 0, 1, "draft");
        var cancellation = TestContext.Current.CancellationToken;

        Assert.Equal(MdEditOutcomeKind.Cancelled, (await owner.DeliverAsync(edit, cancellation)).Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Cancelled, (await owner.RetryAfterReconciliationAsync(edit, cancellation)).Result.Kind);
        Assert.Equal("initial", contract.Value);
        Assert.Equal(1, calls);
    }

    [Fact]
    public async Task ReentrantResetFromTheDelegateWinsBeforeAcceptanceReturns()
    {
        MdValueContract<string> contract = null!;
        contract = new("initial", (_, _) =>
        {
            contract.Reset("reset in delegate");
            return Task.FromResult(MdEditResult<string>.Accept("wrong"));
        });
        using var owner = contract.Attach("first field", 0, Ceiling);

        Assert.Equal(MdEditOutcomeKind.Superseded, (await owner.DeliverAsync(new(0, 0, 1, "draft"), TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Equal("reset in delegate", contract.Value);
        Assert.Equal(1, contract.Revision);
    }

    [Fact]
    public async Task ReentrantDisposalFromAnObserverStopsTheReplacementDelegate()
    {
        var calls = 0;
        var late = Pending<string>();
        var contract = new MdValueContract<string>("initial", (_, _) =>
        {
            calls++;
            return late.Task;
        });
        using var owner = contract.Attach("first field", 0, Ceiling);
        contract.Outcome += outcome =>
        {
            if (outcome.Result.Kind == MdEditOutcomeKind.Superseded)
            {
                owner.Dispose();
            }
        };
        var old = owner.DeliverAsync(new(0, 0, 1, "old"), TestContext.Current.CancellationToken);
        var newer = await owner.DeliverAsync(new(0, 0, 2, "new"), TestContext.Current.CancellationToken);

        Assert.Equal(MdEditOutcomeKind.Disposed, newer.Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Superseded, (await old).Result.Kind);
        late.SetResult(MdEditResult<string>.Accept("wrong"));
        Assert.Equal("initial", contract.Value);
        Assert.Equal(1, calls);
    }

    [Fact]
    public async Task DisposalCompletesPendingEditAndCannotBeUndoneByALateSuccess()
    {
        var validatorToken = default(CancellationToken);
        var late = Pending<string>();
        var contract = new MdValueContract<string>("initial", (_, token) =>
        {
            validatorToken = token;
            return late.Task;
        });
        using var owner = contract.Attach("first field", 0, Ceiling);
        var edit = new Edit<string>(0, 0, 1, "draft");
        var pending = owner.DeliverAsync(edit, TestContext.Current.CancellationToken);

        owner.Dispose();

        Assert.Equal(MdEditOutcomeKind.Disposed, (await pending).Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Disposed, (await owner.DeliverAsync(edit, TestContext.Current.CancellationToken)).Result.Kind);
        Assert.True(validatorToken.IsCancellationRequested);
        late.SetResult(MdEditResult<string>.Accept("wrong"));
        Assert.Equal("initial", contract.Value);
    }

    [Fact]
    public async Task ThrowingObserverOfAnOlderEditDoesNotInterruptNewerAdmission()
    {
        var late = Pending<string>();
        var faults = new List<Exception>();
        var fault = new InvalidOperationException("observer failed");
        var observed = new List<MdEditOutcomeKind>();
        var contract = new MdValueContract<string>("initial", (draft, _) =>
            draft == "old" ? late.Task : Task.FromResult(MdEditResult<string>.Accept()));
        using var owner = contract.Attach("field", 0, Ceiling, reportFault: faults.Add);
        contract.Outcome += outcome =>
        {
            if (outcome.Result.Kind == MdEditOutcomeKind.Superseded)
            {
                throw fault;
            }
        };
        contract.Outcome += outcome => observed.Add(outcome.Result.Kind);
        var old = owner.DeliverAsync(new(0, 0, 1, "old"), TestContext.Current.CancellationToken);

        var newer = await owner.DeliverAsync(new(0, 0, 2, "new"), TestContext.Current.CancellationToken);

        Assert.Equal(MdEditOutcomeKind.Accepted, newer.Result.Kind);
        Assert.Equal(MdEditOutcomeKind.Superseded, (await Bounded(old)).Result.Kind);
        late.SetResult(MdEditResult<string>.Accept("stale"));
        Assert.Equal("new", contract.Value);
        Assert.Same(fault, Assert.Single(faults));
        Assert.Equal([MdEditOutcomeKind.Superseded, MdEditOutcomeKind.Accepted], observed);
    }

    [Fact]
    public async Task ThrowingOutcomeObserverDoesNotHideTheCommittedValueFromOtherObservers()
    {
        var contract = new MdValueContract<string>("initial", (_, _) => Task.FromResult(MdEditResult<string>.Accept()));
        var errors = new List<Exception>();
        using var owner = contract.Attach("first field", 0, Ceiling, reportFault: errors.Add);
        var fault = new InvalidOperationException("observer failed");
        var seen = new List<string>();
        contract.Outcome += _ => throw fault;
        contract.Outcome += _ => seen.Add(contract.Value);

        Assert.Equal(MdEditOutcomeKind.Accepted, (await owner.DeliverAsync(new(0, 0, 1, "draft"), TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Same(fault, Assert.Single(errors));
        Assert.Equal("draft", Assert.Single(seen));
    }

    [Theory]
    [InlineData(false, MdEditOutcomeKind.Cancelled)]
    [InlineData(true, MdEditOutcomeKind.Superseded)]
    public async Task ThrowingObserverCannotInterruptCancellationOrReset(bool reset, MdEditOutcomeKind expected)
    {
        var late = Pending<string>();
        var fault = new InvalidOperationException("observer failed");
        var errors = new List<Exception>();
        var observed = new TaskCompletionSource<MdEditOutcomeKind>(TaskCreationOptions.RunContinuationsAsynchronously);
        var validatorToken = default(CancellationToken);
        var contract = new MdValueContract<string>("initial", (draft, token) =>
        {
            if (draft != "pending")
            {
                return Task.FromResult(MdEditResult<string>.Accept());
            }

            validatorToken = token;
            return late.Task;
        });
        using var owner = contract.Attach("field", 0, Ceiling, reportFault: errors.Add);
        using var cancellation = CancellationTokenSource.CreateLinkedTokenSource(TestContext.Current.CancellationToken);
        contract.Outcome += outcome =>
        {
            if (outcome.Result.Kind == expected)
            {
                throw fault;
            }
        };
        contract.Outcome += outcome => observed.TrySetResult(outcome.Result.Kind);
        var pending = owner.DeliverAsync(new(0, 0, 1, "pending"), cancellation.Token);

        if (reset)
        {
            contract.Reset("authoritative");
        }
        else
        {
            await cancellation.CancelAsync();
        }

        Assert.Equal(expected, (await Bounded(pending)).Result.Kind);
        Assert.Equal(expected, await Bounded(observed.Task));
        Assert.True(validatorToken.IsCancellationRequested);
        Assert.Same(fault, Assert.Single(errors));
        Assert.Equal(expected, (await owner.DeliverAsync(new(0, 0, 1, "pending"), TestContext.Current.CancellationToken)).Result.Kind);
        Assert.Same(fault, Assert.Single(errors));

        late.SetResult(MdEditResult<string>.Accept("stale"));
        Assert.Equal(reset ? "authoritative" : "initial", contract.Value);
        var next = await Bounded(owner.DeliverAsync(new(0, contract.Revision, 2, "next"), TestContext.Current.CancellationToken));
        Assert.Equal(MdEditOutcomeKind.Accepted, next.Result.Kind);
        Assert.Equal("next", contract.Value);
        Assert.Same(fault, Assert.Single(errors));
    }

    private static TaskCompletionSource<MdEditResult<T>> Pending<T>() =>
        new(TaskCreationOptions.RunContinuationsAsynchronously);

    private static Task<T> Bounded<T>(Task<T> task) => task.WaitAsync(TestTimeout, TestContext.Current.CancellationToken);

    private sealed class ManualTime : TimeProvider
    {
        private long _timestamp;

        public ManualTimer? Timer { get; private set; }

        public override long TimestampFrequency => TimeSpan.TicksPerSecond;

        public override long GetTimestamp() => _timestamp;

        public void Advance(TimeSpan duration) => _timestamp += duration.Ticks;

        public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period) =>
            Timer = new(callback, state, dueTime);

        public sealed class ManualTimer(TimerCallback callback, object? state, TimeSpan due) : ITimer
        {
            public TimeSpan Due => due;

            public void Fire() => callback(state);

            public bool Change(TimeSpan dueTime, TimeSpan period) => true;

            public void Dispose() { }

            public ValueTask DisposeAsync() => ValueTask.CompletedTask;
        }
    }
}
