using Awc.Blazor.Internal.Binding;
using Xunit;

namespace Awc.Blazor.Tests.Binding;

// FR-56 rules 1–3, AD-1, AD-6, AD-7: one test per core row of the Story 1.13 I/O matrix, the prototype
// checks re-targeted from tests/quarantine.json, and the review's edge cases.
public sealed class ValueBindingTests
{
    private static readonly BindingKey Key = BindingKey.ForControl("control-1", "Value");

    private static readonly IncomingDecision Unchanged = IncomingDecision.Unchanged.Instance;

    // The app side of one bound pair. Like @bind-Value, the handler assigns the model synchronously
    // unless Assigns is off; During runs inside the handler, and Remainder is the Task it returns
    // (:after work included).
    private sealed class App
    {
        public string? Model { get; set; } = "";

        public bool Assigns { get; set; } = true;

        public List<string> Calls { get; } = [];

        public Action<string>? During { get; set; }

        public Func<string, Task> Remainder { get; set; } = _ => Task.CompletedTask;

        public Task Deliver(string value)
        {
            Calls.Add(value);
            if (Assigns) Model = value;
            During?.Invoke(value);
            return Remainder(value);
        }
    }

    private static (ValueBinding<string> Binding, App App) Bound(string baseline = "")
    {
        var app = new App { Model = baseline };
        return (new ValueBinding<string>(Key, baseline, app.Deliver), app);
    }

    private static Edit<string> E(long generation, long revision, long sequence, string value) => new(generation, revision, sequence, value);

    private static Task Delivered(EditAdmission admission) => Assert.IsType<EditAdmission.Delivered>(admission).Remainder;

    private static IncomingDecision Acknowledge(long sequence) => new IncomingDecision.Acknowledge(sequence);

    private static IncomingDecision Apply(ApplyReason reason, long generation, long revision) => new IncomingDecision.Apply(reason, generation, revision);

    private static EditAdmission Superseded(SupersededReason reason) => new EditAdmission.Superseded(reason);

    private static TaskCompletionSource Pending() => new(TaskCreationOptions.RunContinuationsAsynchronously);

    [Fact]
    public void BaselineIsGenerationZeroRevisionZeroAndItsEchoIsUnchanged()
    {
        var (binding, app) = Bound("srv");

        Assert.Equal(0L, binding.Generation);
        Assert.Equal(0L, binding.Revision);
        Assert.Same(Unchanged, binding.Receive(Key, "srv", app.Deliver));
        Assert.Equal(0L, binding.Revision);
        Assert.Empty(app.Calls);
    }

    [Fact]
    public void EditMadeBeforeAttachWinsOverTheBaselineAndItsEchoIsAnAcknowledgement()
    {
        var (binding, app) = Bound("srv");

        Delivered(binding.Admit(E(0, 0, 1, "typed")));

        Assert.Equal("typed", app.Model);
        Assert.Equal(["typed"], app.Calls);
        Assert.Equal(Acknowledge(1), binding.Receive(Key, "typed", app.Deliver));
    }

    [Fact]
    public void ResetBeforeThePreAttachEditSupersedesIt()
    {
        var (binding, app) = Bound("srv");

        Assert.Equal(Apply(ApplyReason.Reset, 0, 1), binding.Reset("r"));
        Assert.Equal(1L, binding.Revision);
        Assert.Equal(Superseded(SupersededReason.Revision), binding.Admit(E(0, 0, 1, "typed")));
        Assert.Empty(app.Calls);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void EchoOfADeliveredValueIsAcknowledgedOnceAndNeverApplied(bool fromInsideTheHandler)
    {
        var (binding, app) = Bound();
        var decisions = new List<IncomingDecision>();
        if (fromInsideTheHandler) app.During = value => decisions.Add(binding.Receive(Key, value, app.Deliver));

        Delivered(binding.Admit(E(0, 0, 1, "a")));
        app.During = null;
        decisions.Add(binding.Receive(Key, "a", app.Deliver));
        decisions.Add(binding.Receive(Key, "a", app.Deliver));

        Assert.Equal(Acknowledge(1), decisions[0]);
        Assert.All(decisions.Skip(1), decision => Assert.Same(Unchanged, decision));
        Assert.Equal(0L, binding.Revision);
    }

    [Fact]
    public void AppWriteOfAValueNeverDeliveredAppliesAndSupersedesOlderEdits()
    {
        var (binding, app) = Bound();
        Delivered(binding.Admit(E(0, 0, 1, "a")));
        Assert.Equal(Acknowledge(1), binding.Receive(Key, "a", app.Deliver));
        Assert.Same(Unchanged, binding.Receive(Key, "a", app.Deliver));

        Assert.Equal(Apply(ApplyReason.AppWrite, 0, 1), binding.Receive(Key, "zzz", app.Deliver));
        Assert.Equal(1L, binding.Revision);
        Assert.Equal(Superseded(SupersededReason.Revision), binding.Admit(E(0, 0, 2, "made before the write")));
        Delivered(binding.Admit(E(0, 1, 2, "made after the write")));

        Assert.Equal(["a", "made after the write"], app.Calls);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void AppWriteOfAValueDeliveredForAPendingEditIsAnAcknowledgement(bool secondPending)
    {
        var first = Pending();
        var second = Pending();
        var (binding, app) = Bound();
        app.Remainder = value => value == "a" ? first.Task : secondPending ? second.Task : Task.CompletedTask;
        Delivered(binding.Admit(E(0, 0, 1, "a")));
        Delivered(binding.Admit(E(0, 0, 2, "ab")));

        Assert.Equal(Acknowledge(1), binding.Receive(Key, "a", app.Deliver));
        Assert.Equal(0L, binding.Revision);
        Delivered(binding.Admit(E(0, 0, 3, "abc")));

        Assert.Equal("abc", app.Model);
        first.SetResult();
        second.SetResult();
    }

    [Fact]
    public void OnceEveryHandlerCompletedAnOlderValueIsAnAppWrite()
    {
        var first = Pending();
        var second = Pending();
        var (binding, app) = Bound();
        app.Remainder = value => value == "a" ? first.Task : second.Task;
        Delivered(binding.Admit(E(0, 0, 1, "a")));
        Delivered(binding.Admit(E(0, 0, 2, "ab")));
        first.SetResult();
        second.SetResult();

        Assert.Equal(Apply(ApplyReason.AppWrite, 0, 1), binding.Receive(Key, "a", app.Deliver));
        Assert.Equal(1L, binding.Revision);
    }

    // Review repro: an app revert to an already-acknowledged value is held back by the window only while
    // it is open; once the handlers completed, the parent's render of that value converges as an app write.
    [Fact]
    public void AppRevertToAnAcknowledgedValueIsAppliedOnceTheWindowCloses()
    {
        var first = Pending();
        var second = Pending();
        var (binding, app) = Bound();
        app.Remainder = value => value == "a" ? first.Task : second.Task;
        Delivered(binding.Admit(E(0, 0, 1, "a")));
        Assert.Equal(Acknowledge(1), binding.Receive(Key, "a", app.Deliver));
        Delivered(binding.Admit(E(0, 0, 2, "ab")));
        Assert.Equal(Acknowledge(2), binding.Receive(Key, "ab", app.Deliver));

        Assert.Same(Unchanged, binding.Receive(Key, "a", app.Deliver));
        first.SetResult();
        second.SetResult();

        Assert.Equal(Apply(ApplyReason.AppWrite, 0, 1), binding.Receive(Key, "a", app.Deliver));
    }

    // VG2: the parent did not take "ab", so it re-renders the "a" it passed before; that is no write.
    [Fact]
    public void ParentThatKeepsTheAcknowledgedValueIsUnchanged()
    {
        var (binding, app) = Bound();
        Delivered(binding.Admit(E(0, 0, 1, "a")));
        Assert.Equal(Acknowledge(1), binding.Receive(Key, "a", app.Deliver));
        app.Assigns = false;
        Delivered(binding.Admit(E(0, 0, 2, "ab")));

        Assert.Same(Unchanged, binding.Receive(Key, "a", app.Deliver));
        Assert.Equal(0L, binding.Revision);
    }

    // VG1: an Apply empties the window, so a value delivered before it is an app write afterwards.
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void ValueDeliveredBeforeAnApplyIsAnAppWriteAfterIt(bool keyChange)
    {
        var first = BindingKey.ForField(new object(), "Name");
        var next = keyChange ? BindingKey.ForField(new object(), "Name") : first;
        var app = new App();
        var binding = new ValueBinding<string>(first, "", app.Deliver);
        Delivered(binding.Admit(E(0, 0, 1, "a")));
        var applied = Assert.IsType<IncomingDecision.Apply>(binding.Receive(next, "b", app.Deliver));
        Assert.Equal(keyChange ? ApplyReason.NewGeneration : ApplyReason.AppWrite, applied.Reason);
        var revision = binding.Revision;

        Assert.Equal(Apply(ApplyReason.AppWrite, binding.Generation, revision + 1), binding.Receive(next, "a", app.Deliver));
        Assert.Equal(revision + 1, binding.Revision);
    }

    // VG3: a delivery that failed has settled, so once a newer Edit settled its value is an app write.
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void FailedDeliveryLeavesTheWindowOnceANewerEditSettled(bool throwsSynchronously)
    {
        var fault = Task.FromException(new InvalidOperationException(":after failed"));
        var (binding, app) = Bound();
        app.During = value =>
        {
            if (value == "a" && throwsSynchronously) throw new InvalidOperationException("handler failed");
        };
        app.Remainder = value => value == "a" ? fault : Task.CompletedTask;
        if (throwsSynchronously) Assert.Throws<InvalidOperationException>(() => binding.Admit(E(0, 0, 1, "a")));
        else Delivered(binding.Admit(E(0, 0, 1, "a")));
        Delivered(binding.Admit(E(0, 0, 2, "ab")));

        Assert.Equal(Apply(ApplyReason.AppWrite, 0, 1), binding.Receive(Key, "a", app.Deliver));
        _ = fault.Exception;
    }

    // VG4: a value delivered twice acknowledges the newest matching sequence.
    [Fact]
    public void RepeatedValueAcknowledgesTheNewestMatchingSequence()
    {
        var pending = Pending();
        var (binding, app) = Bound();
        app.Remainder = _ => pending.Task;
        Delivered(binding.Admit(E(0, 0, 1, "a")));
        Delivered(binding.Admit(E(0, 0, 2, "ab")));
        Delivered(binding.Admit(E(0, 0, 3, "a")));

        Assert.Equal(Acknowledge(3), binding.Receive(Key, "a", app.Deliver));
        pending.SetResult();
    }

    // VG5: a delivery is pending while its delegate runs, so a render from inside it (before an async
    // setter assigns) still finds the completed earlier Edit in the window.
    [Fact]
    public void DeliveryIsPendingWhileItsDelegateRuns()
    {
        var pending = Pending();
        IncomingDecision? inside = null;
        var (binding, app) = Bound();
        app.During = value =>
        {
            if (value == "ab") inside = binding.Receive(Key, "a", app.Deliver);
        };
        app.Remainder = value => value == "ab" ? pending.Task : Task.CompletedTask;
        Delivered(binding.Admit(E(0, 0, 1, "a")));
        Delivered(binding.Admit(E(0, 0, 2, "ab")));

        Assert.Equal(Acknowledge(1), inside);
        Assert.Equal(0L, binding.Revision);
        Delivered(binding.Admit(E(0, 0, 3, "abc")));
        pending.SetResult();
    }

    [Fact]
    public void NextEditIsDeliveredWithoutWaitingForThePreviousRemainder()
    {
        var never = Pending();
        var (binding, app) = Bound();
        app.Remainder = value => value == "a" ? never.Task : Task.CompletedTask;
        var firstRemainder = Delivered(binding.Admit(E(0, 0, 1, "a")));

        var second = binding.Admit(E(0, 0, 2, "ab"));

        Assert.True(Delivered(second).IsCompleted);
        Assert.Equal("ab", app.Model);
        Assert.Same(never.Task, firstRemainder);
        Assert.False(firstRemainder.IsCompleted);
    }

    [Fact]
    public void FaultedRemainderComesBackInTheResult()
    {
        var fault = Task.FromException(new InvalidOperationException(":after failed"));
        var (binding, app) = Bound();
        app.Remainder = _ => fault;

        var remainder = Delivered(binding.Admit(E(0, 0, 1, "a")));

        Assert.Same(fault, remainder);
        Delivered(binding.Admit(E(0, 0, 2, "ab")));
        Assert.Equal(Acknowledge(2), binding.Receive(Key, "ab", app.Deliver));
        Assert.Equal(["a", "ab"], app.Calls);
        _ = fault.Exception;
    }

    // Before each case, sequence 3 was delivered and an app write moved Revision to 1.
    [Theory]
    [InlineData(1L, 1L, 4L, nameof(SupersededReason.Generation))]
    [InlineData(-1L, 1L, 4L, nameof(SupersededReason.Generation))]
    [InlineData(1L, 0L, 3L, nameof(SupersededReason.Generation))]
    [InlineData(0L, 0L, 4L, nameof(SupersededReason.Revision))]
    [InlineData(0L, 2L, 4L, nameof(SupersededReason.Revision))]
    [InlineData(0L, 0L, 3L, nameof(SupersededReason.Revision))]
    [InlineData(0L, 1L, 3L, nameof(SupersededReason.Sequence))]
    [InlineData(0L, 1L, 1L, nameof(SupersededReason.Sequence))]
    [InlineData(0L, 1L, 0L, nameof(SupersededReason.Sequence))]
    public void SupersessionChecksGenerationThenRevisionThenSequenceBeforeAnyCallback(long generation, long revision, long sequence, string reason)
    {
        var (binding, app) = Bound();
        Delivered(binding.Admit(E(0, 0, 3, "abc")));
        Assert.Equal(Apply(ApplyReason.AppWrite, 0, 1), binding.Receive(Key, "app", app.Deliver));
        app.Calls.Clear();

        Assert.Equal(Superseded(Enum.Parse<SupersededReason>(reason)), binding.Admit(E(generation, revision, sequence, "stale")));

        Assert.Empty(app.Calls);
        Assert.Equal(0L, binding.Generation);
        Assert.Equal(1L, binding.Revision);
        Delivered(binding.Admit(E(0, 1, 4, "next")));
        Assert.Equal(["next"], app.Calls);
        Assert.Equal(Apply(ApplyReason.AppWrite, 0, 2), binding.Receive(Key, "stale", app.Deliver));
    }

    [Fact]
    public void HandlerThatThrowsConsumesTheSequenceAndTheValueCountsAsDelivered()
    {
        var (binding, app) = Bound();
        app.During = _ => throw new InvalidOperationException("handler failed");

        var thrown = Assert.Throws<InvalidOperationException>(() => binding.Admit(E(0, 0, 1, "a")));
        app.During = null;

        Assert.Equal("handler failed", thrown.Message);
        Assert.Equal(Superseded(SupersededReason.Sequence), binding.Admit(E(0, 0, 1, "a")));
        Assert.Equal(["a"], app.Calls);
        Assert.Equal(Acknowledge(1), binding.Receive(Key, "a", app.Deliver));
        Delivered(binding.Admit(E(0, 0, 2, "ab")));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void KeyChangeStartsANewGenerationAtRevisionZero(bool anotherModelInstance)
    {
        var model = new object();
        var first = BindingKey.ForField(model, "Name");
        var next = anotherModelInstance ? BindingKey.ForField(new object(), "Name") : BindingKey.ForField(model, "Email");
        var app = new App();
        var nextApp = new App();
        var binding = new ValueBinding<string>(first, "", app.Deliver);
        Delivered(binding.Admit(E(0, 0, 5, "typed")));
        Assert.Equal(Apply(ApplyReason.AppWrite, 0, 1), binding.Receive(first, "app", app.Deliver));

        Assert.Equal(Apply(ApplyReason.NewGeneration, 1, 0), binding.Receive(next, "other", nextApp.Deliver));

        Assert.Equal(1L, binding.Generation);
        Assert.Equal(0L, binding.Revision);
        Assert.Same(Unchanged, binding.Receive(next, "other", nextApp.Deliver));
        Assert.Equal(Superseded(SupersededReason.Generation), binding.Admit(E(0, 1, 6, "old generation")));
        Assert.Equal(Superseded(SupersededReason.Generation), binding.Admit(E(0, 0, 1, "old generation")));
        Delivered(binding.Admit(E(1, 0, 1, "new generation")));
        Assert.Equal(["typed"], app.Calls);
        Assert.Equal(["new generation"], nextApp.Calls);

        // A generation number is never reused, even when the first key returns.
        Assert.Equal(Apply(ApplyReason.NewGeneration, 2, 0), binding.Receive(first, "app", app.Deliver));
        Assert.Equal(2L, binding.Generation);
    }

    [Fact]
    public void SwitchingBetweenAFieldKeyAndAControlKeyStartsNewGenerations()
    {
        var field = BindingKey.ForField(new object(), "Value");
        var (binding, app) = Bound();

        Assert.Equal(Apply(ApplyReason.NewGeneration, 1, 0), binding.Receive(field, "", app.Deliver));
        Assert.Equal(Apply(ApplyReason.NewGeneration, 2, 0), binding.Receive(Key, "", app.Deliver));
        Assert.Same(Unchanged, binding.Receive(Key, "", app.Deliver));
    }

    [Fact]
    public void ResetToADeliveredValueAdvancesRevisionAndIsNeverAnAcknowledgement()
    {
        var pending = Pending();
        var (binding, app) = Bound();
        app.Remainder = _ => pending.Task;
        Delivered(binding.Admit(E(0, 0, 1, "a")));

        Assert.Equal(Apply(ApplyReason.Reset, 0, 1), binding.Reset("a"));
        Assert.Equal(1L, binding.Revision);
        Assert.Same(Unchanged, binding.Receive(Key, "a", app.Deliver));
        Assert.Equal(Apply(ApplyReason.Reset, 0, 2), binding.Reset("a"));
        Assert.Equal(2L, binding.Revision);
        Assert.Equal(["a"], app.Calls);
        pending.SetResult();
    }

    // B10: an app write, a Reset, or a key change made inside the delivery delegate takes effect at once,
    // and each Apply carries the Generation and Revision it was issued at.
    [Theory]
    [InlineData(nameof(ApplyReason.AppWrite))]
    [InlineData(nameof(ApplyReason.Reset))]
    [InlineData(nameof(ApplyReason.NewGeneration))]
    public void ApplyMadeInsideTheDeliveryDelegateTakesEffect(string reason)
    {
        var next = BindingKey.ForField(new object(), "Name");
        var nextApp = new App();
        var decisions = new List<IncomingDecision>();
        var (binding, app) = Bound();
        app.During = value => decisions.Add(Enum.Parse<ApplyReason>(reason) switch
        {
            ApplyReason.AppWrite => binding.Receive(Key, value.ToUpperInvariant(), app.Deliver),
            ApplyReason.Reset => binding.Reset("r"),
            _ => binding.Receive(next, "x", nextApp.Deliver),
        });

        Delivered(binding.Admit(E(0, 0, 1, "a")));
        app.During = null;

        var applied = Assert.IsType<IncomingDecision.Apply>(Assert.Single(decisions));
        Assert.Equal(Enum.Parse<ApplyReason>(reason), applied.Reason);
        Assert.Equal((binding.Generation, binding.Revision), (applied.Generation, applied.Revision));
        if (applied.Reason == ApplyReason.NewGeneration)
        {
            Assert.Equal((1L, 0L), (binding.Generation, binding.Revision));
            Assert.Equal(Superseded(SupersededReason.Generation), binding.Admit(E(0, 0, 2, "late")));
            Delivered(binding.Admit(E(1, 0, 1, "next")));
            Assert.Equal(["next"], nextApp.Calls);
        }
        else
        {
            Assert.Equal((0L, 1L), (binding.Generation, binding.Revision));
            Assert.Equal(Superseded(SupersededReason.Revision), binding.Admit(E(0, 0, 2, "late")));
            Assert.Same(Unchanged, binding.Receive(Key, applied.Reason == ApplyReason.Reset ? "r" : "A", app.Deliver));
            Delivered(binding.Admit(E(0, 1, 2, "next")));
        }
    }

    [Fact]
    public void ApplyKeepsTheCountersItWasIssuedAtAfterALaterReentrantApply()
    {
        IncomingDecision? write = null;
        var (binding, app) = Bound();
        app.During = value =>
        {
            write = binding.Receive(Key, "A", app.Deliver);
            binding.Reset("r");
        };

        Delivered(binding.Admit(E(0, 0, 1, "a")));

        Assert.Equal(Apply(ApplyReason.AppWrite, 0, 1), write);
        Assert.Equal(2L, binding.Revision);
    }

    [Fact]
    public void CompletedDeliveriesKeepOnlyTheLatestEntry()
    {
        var pending = Pending();
        var (binding, app) = Bound();
        for (var sequence = 1; sequence <= 10_000; sequence++)
        {
            Delivered(binding.Admit(E(0, 0, sequence, "v" + sequence)));
        }

        Assert.Equal(1, binding.DeliveryCount);
        Assert.Equal(Acknowledge(10_000), binding.Receive(Key, "v10000", app.Deliver));

        app.Remainder = value => value == "p1" ? pending.Task : Task.CompletedTask;
        Delivered(binding.Admit(E(0, 0, 10_001, "p1")));
        Delivered(binding.Admit(E(0, 0, 10_002, "p2")));
        Assert.Equal(3, binding.DeliveryCount);
        pending.SetResult();
        Assert.Same(Unchanged, binding.Receive(Key, "v10000", app.Deliver));
        Assert.Equal(1, binding.DeliveryCount);
    }

    // VG6: values compare by value, not by reference.
    [Fact]
    public void EqualButDistinctEchoesAreUnchanged()
    {
        var (binding, app) = Bound("srv");
        Assert.Same(Unchanged, binding.Receive(Key, new string("srv".ToCharArray()), app.Deliver));

        Task Deliver(int value) => Task.CompletedTask;
        var numbers = new ValueBinding<int>(Key, 5, Deliver);
        Assert.Same(Unchanged, numbers.Receive(Key, 5, Deliver));
        Assert.Equal(0L, numbers.Revision);
    }

    [Fact]
    public void CustomComparerDecidesWhatAnEchoIs()
    {
        Task Deliver(int[] value) => Task.CompletedTask;
        var byReference = new ValueBinding<int[]>(Key, [1, 2], Deliver);
        var byContent = new ValueBinding<int[]>(Key, [1, 2], Deliver, new SequenceComparer());

        Assert.Equal(Apply(ApplyReason.AppWrite, 0, 1), byReference.Receive(Key, [1, 2], Deliver));
        Assert.Same(Unchanged, byContent.Receive(Key, [1, 2], Deliver));
        Assert.IsType<EditAdmission.Delivered>(byContent.Admit(new Edit<int[]>(0, 0, 1, [1, 2, 3])));
        Assert.Equal(Acknowledge(1), byContent.Receive(Key, [1, 2, 3], Deliver));
    }

    private sealed class SequenceComparer : IEqualityComparer<int[]>
    {
        public bool Equals(int[]? x, int[]? y) => x is null ? y is null : y is not null && x.SequenceEqual(y);

        public int GetHashCode(int[] obj) => obj.Length;
    }

    // Covers arrival order only: an older sequence that arrives after a newer one was delivered. The
    // prototype check "an older completion cannot replace a newer sequence" is about completion order
    // (an older Edit's validation finishing last), a write after an await, and stays quarantined under 3.1.
    [Fact]
    public void OlderSequenceArrivingAfterANewerOneIsSuperseded()
    {
        var (binding, app) = Bound("initial");
        Delivered(binding.Admit(E(0, 0, 4, "new")));

        Assert.Equal(Superseded(SupersededReason.Sequence), binding.Admit(E(0, 0, 1, "old")));

        Assert.Equal("new", app.Model);
        Assert.Equal(["new"], app.Calls);
        Assert.Equal(Acknowledge(4), binding.Receive(Key, "new", app.Deliver));
    }

    // Replaces the quarantined prototype check
    //   Check("duplicate and obsolete requests do not emit binding changes", ...):
    //   await binding.AcceptAsync(new(0, 3, "latest"));
    //   await binding.AcceptAsync(new(0, 3, "duplicate"));
    //   await binding.AcceptAsync(new(0, 2, "obsolete"));
    //   await binding.AcceptAsync(new(-1, 4, "wrong epoch"));
    //   Equal("latest", binding.Value); Equal(3L, binding.AckSequence); Equal(0, notifications);
    [Fact]
    public void DuplicateObsoleteAndWrongGenerationEditsMakeNoDeliveryCalls()
    {
        var (binding, app) = Bound("initial");
        Delivered(binding.Admit(E(0, 0, 3, "latest")));
        app.Calls.Clear();

        Assert.Equal(Superseded(SupersededReason.Sequence), binding.Admit(E(0, 0, 3, "duplicate")));
        Assert.Equal(Superseded(SupersededReason.Sequence), binding.Admit(E(0, 0, 2, "obsolete")));
        Assert.Equal(Superseded(SupersededReason.Generation), binding.Admit(E(-1, 0, 4, "wrong generation")));

        Assert.Empty(app.Calls);
        Assert.Equal("latest", app.Model);

        // The wrong-generation sequence 4 did not raise the high-water.
        Delivered(binding.Admit(E(0, 0, 4, "next")));
        Assert.Equal(["next"], app.Calls);
    }

    // Replaces the quarantined prototype check
    //   Check("a new epoch accepts a restarted sequence", ...):
    //   await binding.AcceptAsync(new(0, 12, "before reset"));
    //   binding.Set("reset");
    //   await binding.AcceptAsync(new(1, 1, "after reset"));
    //   Equal("after reset", binding.Value); Equal(1L, binding.AckSequence); Equal(1L, binding.Epoch);
    // The prototype's epoch conflated generation and revision; a restarted sequence belongs to a new generation.
    [Fact]
    public void NewGenerationAdmitsARestartedSequence()
    {
        var first = BindingKey.ForField(new object(), "Name");
        var next = BindingKey.ForField(new object(), "Name");
        var app = new App();
        var binding = new ValueBinding<string>(first, "initial", app.Deliver);
        Delivered(binding.Admit(E(0, 0, 12, "before")));
        Assert.Equal(Apply(ApplyReason.NewGeneration, 1, 0), binding.Receive(next, "replaced", app.Deliver));

        Delivered(binding.Admit(E(1, 0, 1, "after")));

        Assert.Equal("after", app.Model);
        Assert.Equal(1L, binding.Generation);
        Assert.Equal(Acknowledge(1), binding.Receive(next, "after", app.Deliver));
    }

    // The other half of the prototype's epoch: a Reset advances Revision only, so the sequence high-water
    // stays and a restarted sequence is superseded (AD-6).
    [Fact]
    public void ResetDoesNotRestartTheSequence()
    {
        var (binding, app) = Bound("initial");
        Delivered(binding.Admit(E(0, 0, 12, "before reset")));
        Assert.Equal(Apply(ApplyReason.Reset, 0, 1), binding.Reset("reset"));

        Assert.Equal(Superseded(SupersededReason.Sequence), binding.Admit(E(0, 1, 1, "after reset")));

        Delivered(binding.Admit(E(0, 1, 13, "after reset")));
        Assert.Equal(["before reset", "after reset"], app.Calls);
    }

    [Fact]
    public void NullTaskFromTheDelegateIsAProgrammerErrorAfterTheSequenceIsConsumed()
    {
        var (binding, app) = Bound();
        app.Remainder = _ => null!;

        Assert.Throws<InvalidOperationException>(() => binding.Admit(E(0, 0, 1, "a")));

        Assert.Equal(Superseded(SupersededReason.Sequence), binding.Admit(E(0, 0, 1, "a")));
    }
}
