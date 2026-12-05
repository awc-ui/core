using System.Globalization;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Interop;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;

namespace Awc.Blazor.Internal.Identity;

internal sealed class ControlIdentityAllocator : IDisposable
{
    private readonly object _gate = new();
    private readonly ControlIdentityLedger _ledger = new();
    private readonly PersistentComponentState? _state;
    private readonly TimeProvider _time;
    private readonly AwcLibraryModule? _library;
    private readonly IAwcDiagnostics _diagnostics;
    private readonly TimeSpan _ceiling;
    private readonly List<(ControlIdentity Claim, IComponentRenderMode Mode)> _prerender = [];
    private readonly List<IDisposable> _subscriptions = [];
    private ITimer? _timer;
    private string? _restoreRuntime;
    private bool _persisting;
    private bool _disposed;

    public ControlIdentityAllocator(IServiceProvider services, IAwcDiagnostics diagnostics, IOptions<AwcBlazorOptions> options)
    {
        _state = services.GetService<PersistentComponentState>();
        _library = services.GetService<AwcLibraryModule>();
        _time = services.GetService<TimeProvider>() ?? TimeProvider.System;
        _diagnostics = diagnostics;
        _ceiling = options.Value.IdentityRestoreCeiling;
    }
    internal ControlIdentity Claim(IdentityKey key, bool interactive, string renderer, IComponentRenderMode? mode,
        bool supportsDraftRecovery = false)
    {
        lock (_gate)
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            if (interactive && _restoreRuntime is null && _state is not null)
            {
                var runtime = JsControlChannel.RuntimeKeyFor(renderer == "WebAssembly");
                _restoreRuntime = runtime;
                _subscriptions.Add(_state.RegisterOnRestoring(() => Restore(runtime), new RestoreOptions { AllowUpdates = true }));
            }
            var claim = _ledger.Claim(key, interactive, supportsDraftRecovery);
            if (!interactive && mode is not null)
            {
                var eligibility = mode switch
                {
                    InteractiveServerRenderMode => "server",
                    InteractiveWebAssemblyRenderMode => "webAssembly",
                    InteractiveAutoRenderMode => "auto",
                    _ => null,
                };
                if (_state is not null && eligibility is not null)
                {
                    claim.RestoreHint = string.Create(CultureInfo.InvariantCulture,
                        $"{eligibility}:{(int)_ceiling.TotalMilliseconds}");
                }

                claim.Ordinal = _prerender.Count(p => p.Claim.Key.Digest == key.Digest &&
                    (mode is InteractiveWebAssemblyRenderMode
                        ? p.Mode is InteractiveWebAssemblyRenderMode or InteractiveAutoRenderMode
                        : p.Mode is InteractiveServerRenderMode or InteractiveAutoRenderMode));
                _prerender.Add((claim, mode));
                if (!_persisting && _state is not null)
                {
                    _persisting = true;
                    _subscriptions.Add(_state.RegisterOnPersisting(() => Persist("server"), RenderMode.InteractiveServer));
                    _subscriptions.Add(_state.RegisterOnPersisting(() => Persist("webassembly"), RenderMode.InteractiveWebAssembly));
                }
            }
            Flush(); return claim;
        }
    }
    private Task Persist(string runtime)
    {
        lock (_gate)
        {
            if (_disposed) return Task.CompletedTask;
            // Auto's runtime is not known during prerender. Without an island discriminator,
            // any Auto/explicit collision makes this digest unsafe in BOTH runtime maps.
            var ambiguous = _prerender.GroupBy(p => p.Claim.Key.Digest)
                .Where(g => g.Any(p => p.Mode is InteractiveAutoRenderMode) &&
                    g.Any(p => p.Mode is InteractiveServerRenderMode or InteractiveWebAssemblyRenderMode))
                .Select(g => g.Key).ToHashSet(StringComparer.Ordinal);
            var entries = _prerender.Where(p => !ambiguous.Contains(p.Claim.Key.Digest) &&
                (runtime == "server"
                    ? p.Mode is InteractiveServerRenderMode or InteractiveAutoRenderMode
                    : p.Mode is InteractiveWebAssemblyRenderMode or InteractiveAutoRenderMode))
                .Select(p => new IdentityEntry(p.Claim.Key.Digest, p.Claim.Id)).ToArray();
            if (entries.Length > 0) PersistentIdentityJson.Persist(_state!, "awc:control-identity:" + runtime, new IdentityMap(entries).Encode());
        }
        return Task.CompletedTask;
    }
    private void Restore(string runtime)
    {
        lock (_gate)
        {
            if (_disposed || !PersistentIdentityJson.Take(_state!, "awc:control-identity:" + runtime.ToLowerInvariant(), out var bytes)) return;
            _timer?.Dispose(); _timer = null;
            ReleaseRestoreWindow(_ledger.ClearWindow());
            if (IdentityMap.Decode(bytes) is { } map)
            {
                _ledger.Open(map);
                var window = _ledger.Window;
                _timer = _time.CreateTimer(_ =>
                {
                    lock (_gate)
                    {
                        if (_disposed || _ledger.Window != window) return;
                        ReleaseRestoreWindow(_ledger.Close());
                        Flush();
                        _timer?.Dispose();
                        _timer = null;
                    }
                }, null, _ceiling, Timeout.InfiniteTimeSpan);
            }
            Flush();
        }
    }
    internal void Rendered(ControlIdentity claim)
    {
        lock (_gate)
        {
            if (_disposed) return;
            ReleaseRestoreWindow(_ledger.Rendered(claim));
            if (_ledger.Window is { Closed: true }) { _timer?.Dispose(); _timer = null; }
            Flush();
        }
    }
    internal ControlIdentity ReplaceRejected(ControlIdentity claim)
    {
        lock (_gate)
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            return _ledger.ReplaceRejected(claim);
        }
    }
    internal void Release(ControlIdentity claim)
    {
        lock (_gate)
        {
            _prerender.RemoveAll(p => ReferenceEquals(p.Claim, claim));
            _ledger.Release(claim);
        }
    }
    private void ReleaseRestoreWindow(IdentityMap? map)
    {
        if (_library is null || _restoreRuntime is not { } runtime || map is not { Entries.Count: > 0 })
        {
            return;
        }

        var ids = map.Entries.Select(entry => entry.Id).Distinct().Select(id => id.ToString("N")).ToArray();
        _ = _library.ReleaseRestoreWindowAsync(runtime, ids, _ceiling, _time);
    }

    private void Flush()
    {
        foreach (var s in _ledger.Signals)
        {
            if (s.Kind == "closed") _diagnostics.ControlIdentityWindowClosed(s.Persisted, s.Claimed, s.Flagged);
            else if (s.Kind == "duplicate") _diagnostics.DuplicateControlId(s.Key!.Component, s.Key.DeclaringType);
            else _diagnostics.ControlIdentityUnstable(s.Key!.Component, s.Key.DeclaringType, s.Key.Source, s.Key.MemberPath,
                s.First, s.Last, s.Persisted, s.Claimed, s.Reason);
        }
        _ledger.Signals.Clear();
    }
    public void Dispose()
    {
        lock (_gate)
        {
            if (_disposed) return;
            _disposed = true; _timer?.Dispose(); _timer = null;
            foreach (var subscription in _subscriptions) subscription.Dispose();
            if (_ledger.Window is { Closed: false } pending)
            {
                ReleaseRestoreWindow(pending.Map);
            }

            _ledger.Dispose();
        }
    }
}
internal static class ControlIdentityServices
{
    /// <summary>Adds the scoped identity allocator and its options without replacing an app registration.</summary>
    internal static IServiceCollection AddAwcControlIdentity(this IServiceCollection services)
    {
        services.AddOptions<AwcBlazorOptions>();
        services.TryAddScoped<ControlIdentityAllocator>();
        return services;
    }
}
