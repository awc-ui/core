using Awc.Blazor.Components;
using Awc.Blazor.Internal.Forms;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Xunit;

namespace Awc.Blazor.Tests.Binding;

public sealed class SubmitBindingGateTests
{
    private static readonly SubmitWatermark Cut = new(0, 0, 1);
    private static readonly TimeSpan TestTimeout = TimeSpan.FromSeconds(5);

    [Fact]
    public async Task AnUnfinishedHoldSendCannotExtendManagedPending()
    {
        using var services = Services(TimeSpan.FromMilliseconds(250));
        var form = new EditContext(new object());
        var holdStarted = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var holdSend = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var released = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var gate = Gate(services, form, message =>
        {
            if (message is SubmitDecisionMessage { Decision: SubmitDecision.Hold })
            {
                holdStarted.SetResult();
                return new ValueTask(holdSend.Task);
            }

            released.SetResult();
            return ValueTask.CompletedTask;
        });

        gate.Request(new("stalled", After: Cut));
        await holdStarted.Task.WaitAsync(TestTimeout, TestContext.Current.CancellationToken);
        Assert.True(AwcSubmitState.IsPending(form));
        gate.Accept(Cut);
        try
        {
            await WaitForCleanup().WaitAsync(TestTimeout, TestContext.Current.CancellationToken);
            Assert.False(holdSend.Task.IsCompleted);
            Assert.False(released.Task.IsCompleted);
        }
        finally
        {
            holdSend.TrySetResult();
            gate.Cancel();
        }

        async Task WaitForCleanup()
        {
            while (AwcSubmitState.IsPending(form))
            {
                await Task.Delay(10, TestContext.Current.CancellationToken);
            }
        }
    }

    [Fact]
    public async Task AbandonmentClearsOnlyTheMatchingAttempt()
    {
        using var services = Services(TestTimeout);
        var form = new EditContext(new object());
        var hold = new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
        var gate = Gate(services, form, message =>
        {
            var decision = Assert.IsType<SubmitDecisionMessage>(message);
            Assert.Equal(SubmitDecision.Hold, decision.Decision);
            hold.SetResult(decision.FormKey);
            return ValueTask.CompletedTask;
        });

        gate.Request(new("old", After: Cut));
        Assert.Equal("old", await hold.Task.WaitAsync(TestTimeout, TestContext.Current.CancellationToken));
        hold = new(TaskCreationOptions.RunContinuationsAsynchronously);
        gate.Request(new("current", After: Cut));
        Assert.Equal("current", await hold.Task.WaitAsync(TestTimeout, TestContext.Current.CancellationToken));

        gate.Abandon("old");
        Assert.True(AwcSubmitState.IsPending(form));
        gate.Abandon("current");
        Assert.False(AwcSubmitState.IsPending(form));
    }

    private static ServiceProvider Services(TimeSpan abandonment) => new ServiceCollection()
        .AddSingleton(Options.Create(new AwcBlazorOptions
        {
            SubmitFlushCeiling = TimeSpan.FromMilliseconds(20),
            AbandonmentCeiling = abandonment,
        }))
        .BuildServiceProvider();

    private static SubmitBindingGate Gate(IServiceProvider services, EditContext form, Func<ToScriptMessage, ValueTask> send) =>
        new(services, () => (0, 0, form), send, () => false, Task.FromException);
}
