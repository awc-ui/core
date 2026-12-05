using System.Runtime.CompilerServices;

namespace Awc.Blazor.Components;

/// <summary>
/// The Library's options, configured through <c>AddAwcBlazor(options =&gt; ...)</c> and read as
/// <c>IOptions&lt;AwcBlazorOptions&gt;</c>.
/// </summary>
/// <remarks>
/// <c>MdHead</c> writes the wait ceilings into its <c>awc-config</c> meta, in whole milliseconds
/// (truncated), and <see cref="Strings"/> into its <c>awc-strings</c> meta. Every ceiling is from
/// 1 ms to <see cref="int.MaxValue"/> ms, the longest delay a browser timer supports.
/// </remarks>
public sealed class AwcBlazorOptions
{
    private static readonly TimeSpan MinimumCeiling = TimeSpan.FromMilliseconds(1);
    private static readonly TimeSpan MaximumCeiling = TimeSpan.FromMilliseconds(int.MaxValue);

    private TimeSpan _identityRestoreCeiling = TimeSpan.FromSeconds(5);

    /// <summary>Maximum duration of a Control identity restore window. Defaults to 5 seconds; configured in each project, never emitted in awc-config.</summary>
    /// <exception cref="ArgumentOutOfRangeException">The value is outside 1 through int.MaxValue milliseconds.</exception>
    public TimeSpan IdentityRestoreCeiling
    {
        get => _identityRestoreCeiling;
        set => _identityRestoreCeiling = Ceiling(value);
    }

    private TimeSpan _submitFlushCeiling = TimeSpan.FromSeconds(1);
    private TimeSpan _assetFailureCeiling = TimeSpan.FromSeconds(10);
    private TimeSpan _assetSlowThreshold = TimeSpan.FromSeconds(2);
    private TimeSpan _abandonmentCeiling = TimeSpan.FromSeconds(30);
    private TimeSpan _serverRenderCeiling = TimeSpan.FromSeconds(2);

    /// <summary>
    /// How long a form submission waits for pending input to reach the app before it shows an
    /// explicit pending state (the submit flush, FR-19). The default is 1 second.
    /// </summary>
    /// <exception cref="ArgumentOutOfRangeException">The value is less than 1 ms or more than <see cref="int.MaxValue"/> ms; the previous value is kept.</exception>
    public TimeSpan SubmitFlushCeiling
    {
        get => _submitFlushCeiling;
        set => _submitFlushCeiling = Ceiling(value);
    }

    /// <summary>
    /// How long the browser waits for the Library's and Core's assets before it shows the failure
    /// state (FR-34). A method call waiting for its control to be ready shares this ceiling (FR-10).
    /// The default is 10 seconds.
    /// </summary>
    /// <exception cref="ArgumentOutOfRangeException">The value is less than 1 ms or more than <see cref="int.MaxValue"/> ms; the previous value is kept.</exception>
    public TimeSpan AssetFailureCeiling
    {
        get => _assetFailureCeiling;
        set => _assetFailureCeiling = Ceiling(value);
    }

    /// <summary>
    /// When to announce slow startup for a control awaiting the Library or Core. The default is 2
    /// seconds. The browser limits it to one millisecond below the failure ceiling. A ceiling of
    /// one millisecond skips the intermediate slow state.
    /// </summary>
    /// <exception cref="ArgumentOutOfRangeException">The value is outside the browser timer range.</exception>
    public TimeSpan AssetSlowThreshold
    {
        get => _assetSlowThreshold;
        set => _assetSlowThreshold = Ceiling(value);
    }

    /// <summary>
    /// How long an operation that never settles is waited for before it is abandoned and any late
    /// result is rejected (FR-27). The default is 30 seconds.
    /// </summary>
    /// <exception cref="ArgumentOutOfRangeException">The value is less than 1 ms or more than <see cref="int.MaxValue"/> ms; the previous value is kept.</exception>
    public TimeSpan AbandonmentCeiling
    {
        get => _abandonmentCeiling;
        set => _abandonmentCeiling = Ceiling(value);
    }

    /// <summary>
    /// How long the SSR provider's render of one control may take before the overload or timeout
    /// outcome (FR-38). The default is 2 seconds.
    /// </summary>
    /// <exception cref="ArgumentOutOfRangeException">The value is less than 1 ms or more than <see cref="int.MaxValue"/> ms; the previous value is kept.</exception>
    public TimeSpan ServerRenderCeiling
    {
        get => _serverRenderCeiling;
        set => _serverRenderCeiling = Ceiling(value);
    }

    /// <summary>The text the Library shows in the browser, the one resource table; English by default.</summary>
    public AwcUiStrings Strings { get; } = new();

    // Validates before any assignment, so a rejected value leaves the previous one in place.
    // InfiniteTimeSpan is -1 ms, so it is rejected too.
    private static TimeSpan Ceiling(TimeSpan value, [CallerMemberName] string property = "")
    {
        if (value < MinimumCeiling || value > MaximumCeiling)
        {
            throw new ArgumentOutOfRangeException(nameof(value), value, $"AwcBlazorOptions.{property} must be from 1 ms to 2147483647 ms.");
        }

        return value;
    }
}
