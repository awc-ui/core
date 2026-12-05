using Awc.Blazor.Components;
using Awc.Blazor.Internal.Identity;
using Awc.Blazor.Tests.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Infrastructure;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;
namespace Awc.Blazor.Tests.Identity;

public sealed class RestoreCeilingTests
{
    private sealed class ManualTime : TimeProvider
    {
        internal Timer? Current;
        public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period) => Current=new(callback,state,dueTime);
        internal sealed class Timer(TimerCallback callback,object? state,TimeSpan due) : ITimer
        {
            internal TimeSpan Due=due;internal bool Disposed;
            internal void Fire() { if(!Disposed)callback(state); }
            public bool Change(TimeSpan dueTime,TimeSpan period) { Due=dueTime;return !Disposed; }
            public void Dispose() { Disposed=true; }
            public ValueTask DisposeAsync() { Dispose();return ValueTask.CompletedTask; }
        }
    }
    [Fact] public async Task CeilingClosesOrphansAndDisposalCancelsWithoutReport()
    {
        foreach(var dispose in new[]{false,true})
        {
            var services=new ServiceCollection();var logs=services.AddAwcTestDiagnostics(false);var clock=new ManualTime();services.AddSingleton<TimeProvider>(clock);
            var manager=new ComponentStatePersistenceManager(NullLogger<ComponentStatePersistenceManager>.Instance);services.AddSingleton(manager.State);
            await using var provider=services.BuildServiceProvider();var allocator=provider.GetRequiredService<ControlIdentityAllocator>();
            var key=new IdentityKey(IdentityKey.DigestOf("a"),"MdTextField","Tests.Model","memberPath","a",null);
            var map=new IdentityMap([new(key.Digest,Guid.NewGuid()),new(key.Digest,Guid.NewGuid())]);
            await manager.RestoreStateAsync(new IdentityStateStore { Data=new(){["awc:control-identity:server"]=map.Encode()} });
            var claim=allocator.Claim(key,true,"Server",RenderMode.InteractiveServer);
            Assert.Equal(TimeSpan.FromSeconds(5),clock.Current!.Due);Assert.False(claim.Verdict.IsCompleted);
            if(dispose)allocator.Dispose();clock.Current.Fire();
            if(dispose) {Assert.True(claim.Verdict.IsCanceled);Assert.Empty(logs.Entries);}
            else {Assert.Equal(ControlIdentityVerdict.Flagged,await claim.Verdict);Assert.Equal(2,logs.Entries.Count);}
            Assert.True(clock.Current.Disposed);
        }
    }
    [Theory] [InlineData(0)] [InlineData(-1)] [InlineData(2147483648d)]
    public void CeilingRejectsOutOfRangeAndKeepsPrevious(double milliseconds)
    {
        var options=new AwcBlazorOptions();Assert.Throws<ArgumentOutOfRangeException>(()=>options.IdentityRestoreCeiling=TimeSpan.FromMilliseconds(milliseconds));
        Assert.Equal(TimeSpan.FromSeconds(5),options.IdentityRestoreCeiling);
        options.IdentityRestoreCeiling=TimeSpan.FromMilliseconds(1);options.IdentityRestoreCeiling=TimeSpan.FromMilliseconds(int.MaxValue);
    }
    [Fact] public async Task MissingDeliveryLeavesWindowOpenAndUnknownVersionClosesIt()
    {
        var services=new ServiceCollection();services.AddAwcTestDiagnostics(false);var clock=new ManualTime();services.AddSingleton<TimeProvider>(clock);
        var manager=new ComponentStatePersistenceManager(NullLogger<ComponentStatePersistenceManager>.Instance);services.AddSingleton(manager.State);
        await using var provider=services.BuildServiceProvider();var allocator=provider.GetRequiredService<ControlIdentityAllocator>();
        var key=new IdentityKey(IdentityKey.DigestOf("a"),"MdTextField","Tests.Model","memberPath","a",null);
        var map=new IdentityMap([new(key.Digest,Guid.NewGuid()),new(key.Digest,Guid.NewGuid())]);
        await manager.RestoreStateAsync(new IdentityStateStore { Data=new(){["awc:control-identity:server"]=map.Encode()} });
        var claim=allocator.Claim(key,true,"Server",RenderMode.InteractiveServer);
        await manager.RestoreStateAsync(new IdentityStateStore(),RestoreContext.ValueUpdate);Assert.False(claim.Verdict.IsCompleted);
        await manager.RestoreStateAsync(new IdentityStateStore { Data=new(){["awc:control-identity:server"]="{\"v\":99}"u8.ToArray()} },RestoreContext.ValueUpdate);
        Assert.Equal(ControlIdentityVerdict.Flagged,await claim.Verdict);
        var next=allocator.Claim(key,true,"Server",RenderMode.InteractiveServer);Assert.Equal(ControlIdentityVerdict.Fresh,await next.Verdict);
    }
}
