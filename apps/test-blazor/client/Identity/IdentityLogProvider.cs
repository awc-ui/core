using Microsoft.Extensions.Logging;

namespace Awc.Blazor.Prototype.Client.Identity;

public sealed record IdentityLogEntry(long Sequence, string Category, string? Event, int Id, string Level, Dictionary<string, object?> Arguments);
public sealed class IdentityLogProvider : ILoggerProvider
{
    // Keep the latest 512 diagnostics for lab consumers, with room for the 203-control identity fixture.
    private const int HistoryCapacity = 512;
    private readonly object _gate = new();
    private readonly Queue<IdentityLogEntry> _entries = new(HistoryCapacity);
    private long _sequence;
    public event Action? Changed;
    public long Position { get { lock (_gate) return _sequence; } }
    /// <summary>Returns retained records newer than the supplied sequence, oldest first.</summary>
    public IdentityLogEntry[] Since(long position) { lock (_gate) return _entries.Where(e => e.Sequence > position).ToArray(); }
    public ILogger CreateLogger(string categoryName) => new Logger(this, categoryName);
    public void Dispose() { }
    private sealed class Logger(IdentityLogProvider owner, string category) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel level) => category.StartsWith("Awc.Blazor.", StringComparison.Ordinal);
        public void Log<TState>(LogLevel level, EventId id, TState state, Exception? error, Func<TState, Exception?, string> formatter)
        {
            if (!IsEnabled(level)) return;
            var args = state is IEnumerable<KeyValuePair<string, object?>> items
                ? items.Where(p => p.Key != "{OriginalFormat}").ToDictionary(p => p.Key, p => p.Value) : [];
            lock (owner._gate)
            {
                if (owner._entries.Count == HistoryCapacity)
                {
                    owner._entries.Dequeue();
                }

                owner._entries.Enqueue(new(++owner._sequence, category, id.Name, id.Id, level.ToString(), args));
            }
            owner.Changed?.Invoke();
        }
    }
}
