namespace Awc.Blazor.Ssr;

/// <summary>Configures the optional, server-only Node renderer.</summary>
public sealed class AwcSsrOptions
{
    /// <summary>The Node executable. When omitted, the supervisor looks for node on PATH.
    /// Node 26 is recommended. Node 22.13+ and Node 24 are also accepted.</summary>
    public string? NodePath { get; set; }

    /// <summary>Maximum number of waiting renders, excluding the single in-flight render.</summary>
    public int QueueCapacity { get; set; } = 32;

    /// <summary>Time allowed for Node to load its assets and send its handshake.</summary>
    public TimeSpan StartupTimeout { get; set; } = TimeSpan.FromSeconds(5);
}
