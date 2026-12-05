using Awc.Blazor.Internal.Protocol;

namespace Awc.Blazor.Internal.Interop;

/// <summary>The inbound port of one control's channel (AD-1, AD-6): validated script-to-.NET messages.</summary>
internal interface IControlChannelHandler
{
    /// <summary>
    /// Handles one message. A non-null result is returned to the script as the reply to that
    /// message; the channel stamps its <c>StateVersion</c> when the handler completes.
    /// </summary>
    ValueTask<ToScriptMessage?> HandleAsync(ToDotNetMessage message);
}
