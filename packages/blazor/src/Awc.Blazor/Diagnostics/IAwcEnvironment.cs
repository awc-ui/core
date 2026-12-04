namespace Awc.Blazor.Internal.Diagnostics;

/// <summary>
/// The host environment as the Library sees it. <c>AddAwcDiagnostics()</c> registers a
/// Production default. <c>AddAwcBlazor</c> reads the registered host environment,
/// with a configuration fallback for hosts without that service.
/// </summary>
internal interface IAwcEnvironment
{
    /// <summary>
    /// True in Development, where a diagnostic whose descriptor throws in Development
    /// is thrown as an <see cref="InvalidOperationException"/> instead of logged (FR-13).
    /// </summary>
    bool IsDevelopment { get; }
}

/// <summary>A fixed <see cref="IAwcEnvironment"/>.</summary>
internal sealed class AwcEnvironment(bool isDevelopment) : IAwcEnvironment
{
    public bool IsDevelopment { get; } = isDevelopment;
}
