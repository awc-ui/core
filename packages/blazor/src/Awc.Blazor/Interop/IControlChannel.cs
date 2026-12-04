using Awc.Blazor.Internal.Protocol;

namespace Awc.Blazor.Internal.Interop;

/// <summary>The outbound port of one control's channel (AD-1, AD-6): .NET-to-script messages.</summary>
internal interface IControlChannel
{
    /// <summary>
    /// Sends <paramref name="message"/> to the script. The channel stamps its <c>StateVersion</c>,
    /// overwriting the caller's value.
    /// </summary>
    /// <exception cref="InvalidOperationException">The channel is not connected yet.</exception>
    /// <exception cref="ArgumentException">The message breaks a catalog invariant.</exception>
    ValueTask SendAsync(ToScriptMessage message);
}
