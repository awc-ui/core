using System.Text.Json;
using Awc.Blazor.Internal.Interop;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.JSInterop;

namespace Awc.Blazor.Components;

public sealed partial class MdCheckbox
{
    private const string FocusMethod = "focusHost";
    private static readonly JsonElement FocusArguments = ControlMethodExchange.Arguments(null);
    private readonly ControlMethodExchange _methodExchange = new(nameof(MdCheckbox));

    /// <summary>Focuses the checkbox host when the interactive control is ready.</summary>
    /// <exception cref="AwcMethodNotReadyException">The browser readiness deadline expired.</exception>
    /// <exception cref="InvalidOperationException">The checkbox is not interactive.</exception>
    /// <exception cref="ObjectDisposedException">The checkbox has been removed.</exception>
    public Task FocusAsync(CancellationToken cancellationToken = default) => InvokeAsync(async () =>
    {
        cancellationToken.ThrowIfCancellationRequested();
        ObjectDisposedException.ThrowIf(_disposed, this);
        if (!RendererInfo.IsInteractive)
        {
            throw new InvalidOperationException("Focusing requires an interactive MdCheckbox.");
        }

        var ceiling = Services.GetService<IOptions<AwcBlazorOptions>>()?.Value.AssetFailureCeiling
            ?? new AwcBlazorOptions().AssetFailureCeiling;
        var transportGuard = ceiling + TimeSpan.FromSeconds(5);
        JsControlChannel channel;
        using (var activation = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken))
        {
            activation.CancelAfter(transportGuard);
            try
            {
                channel = await _methodExchange.GetChannelAsync(activation.Token);
            }
            catch (OperationCanceledException) when (activation.IsCancellationRequested && !cancellationToken.IsCancellationRequested)
            {
                throw new TimeoutException("The MdCheckbox connection did not complete its initial sends.");
            }
        }

        var result = await _methodExchange.CallAsync(channel, FocusMethod, FocusArguments, transportGuard, cancellationToken);
        if (result.ValueKind != JsonValueKind.Null)
        {
            throw new JSException($"Core returned an invalid result for '{FocusMethod}'.");
        }
    });
}
