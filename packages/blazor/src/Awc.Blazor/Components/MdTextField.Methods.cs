using System.Text.Json;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.JSInterop;

namespace Awc.Blazor.Components;

/// <summary>The browser could not make the control ready before its method readiness deadline.</summary>
public sealed class AwcMethodNotReadyException : TimeoutException
{
    internal AwcMethodNotReadyException(string methodName)
        : base($"The control did not become ready for '{methodName}' before the browser deadline.")
    {
        MethodName = methodName;
    }

    /// <summary>The Core method that was never invoked.</summary>
    public string MethodName { get; }
}

public sealed partial class MdTextField
{
    private static readonly JsonElement NoMethodArgs = MethodArguments(null);
    private TaskCompletionSource<BindingSession?>? _methodBinding;

    private async Task CallVoidMethodAsync(string name, JsonElement args, CancellationToken cancellationToken)
    {
        var result = await CallMethodAsync(name, args, cancellationToken);
        if (result.ValueKind != JsonValueKind.Null)
        {
            throw InvalidMethodResult(name);
        }
    }

    private async Task<bool> CallBooleanMethodAsync(string name, CancellationToken cancellationToken)
    {
        var result = await CallMethodAsync(name, NoMethodArgs, cancellationToken);
        return result.ValueKind is JsonValueKind.True or JsonValueKind.False
            ? result.GetBoolean()
            : throw InvalidMethodResult(name);
    }

    private async Task<JsonElement> CallMethodAsync(string name, JsonElement args, CancellationToken cancellationToken)
    {
        JsonElement result = default;
        await InvokeAsync(async () =>
        {
            cancellationToken.ThrowIfCancellationRequested();
            ObjectDisposedException.ThrowIf(_disposed, this);
            if (!RendererInfo.IsInteractive)
            {
                throw new InvalidOperationException("Core methods require an interactive MdTextField.");
            }

            var ceiling = Services.GetService<IOptions<AwcBlazorOptions>>()?.Value.AssetFailureCeiling
                ?? new AwcBlazorOptions().AssetFailureCeiling;
            var transportGuard = ceiling + TimeSpan.FromSeconds(5);
            BindingSession binding;
            JsControlChannel channel;
            using (var activation = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken))
            {
                activation.CancelAfter(transportGuard);
                try
                {
                    var session = _binding ?? await (_methodBinding ??= new(TaskCreationOptions.RunContinuationsAsynchronously))
                        .Task.WaitAsync(activation.Token);
                    binding = session ?? throw new ObjectDisposedException(nameof(MdTextField));
                    channel = await binding.GetMethodChannelAsync(activation.Token);
                }
                catch (OperationCanceledException) when (activation.IsCancellationRequested && !cancellationToken.IsCancellationRequested)
                {
                    throw new TimeoutException("The MdTextField connection did not complete its initial sends.");
                }
            }

            result = await binding.CallMethodAsync(channel, name, args, transportGuard, cancellationToken);
        });
        return result;
    }

    private static JSException InvalidMethodResult(string name) =>
        new($"Core returned an invalid result for '{name}'.");

    private static JsonElement MethodArguments(string? message) => ControlMethodExchange.Arguments(message);

    private sealed partial class BindingSession
    {
        private readonly ControlMethodExchange _methodExchange = new(nameof(MdTextField));

        private void CompleteMethodActivation(JsControlChannel channel)
        {
            if (!_disposed)
            {
                _methodExchange.Activate(channel);
            }
        }

        public Task<JsControlChannel> GetMethodChannelAsync(CancellationToken cancellationToken) =>
            _methodExchange.GetChannelAsync(cancellationToken);

        public Task<JsonElement> CallMethodAsync(JsControlChannel channel, string name, JsonElement args,
            TimeSpan transportGuard, CancellationToken cancellationToken) =>
            _methodExchange.CallAsync(channel, name, args, transportGuard, cancellationToken);

        private void ReceiveMethodResult(MethodResultMessage result) => _methodExchange.Receive(result);

        private void CloseMethods(Exception? reason = null) => _methodExchange.Close(reason);
    }
}
