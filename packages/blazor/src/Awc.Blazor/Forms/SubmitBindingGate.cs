using Awc.Blazor.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.JSInterop;

namespace Awc.Blazor.Internal.Forms;

/// <summary>Releases a form attempt only after its control admits the captured edit.</summary>
internal sealed class SubmitBindingGate(
    IServiceProvider services,
    Func<(long Generation, long Revision, EditContext? Form)> currentBinding,
    Func<ToScriptMessage, ValueTask> send,
    Func<bool> isDisposed,
    Func<Exception, Task> onFault)
{
    private SubmitWatermark? _acceptedSubmitCut;
    private SubmitAttempt? _submit;

    public void Accept(SubmitWatermark cut)
    {
        var (generation, revision, _) = currentBinding();
        if (cut.BindingGeneration != generation || cut.BaseRevision != revision ||
            (_acceptedSubmitCut?.Sequence ?? 0) >= cut.Sequence)
        {
            return;
        }

        _acceptedSubmitCut = cut;
        if (_submit is { } attempt && CanReleaseSubmit(attempt))
        {
            attempt.Accepted.TrySetResult();
        }
    }

    private bool CanReleaseSubmit(SubmitAttempt attempt)
    {
        var (generation, revision, form) = currentBinding();
        return attempt.Generation == generation && attempt.Revision == revision &&
            ReferenceEquals(attempt.Form, form) &&
            (attempt.Request.After is null || attempt.Request.After == _acceptedSubmitCut);
    }

    public void Request(SubmitRequestedMessage message)
    {
        Cancel();
        var (generation, revision, form) = currentBinding();
        var attempt = new SubmitAttempt(message, form, generation, revision);
        _submit = attempt;
        if (CanReleaseSubmit(attempt))
        {
            attempt.Accepted.TrySetResult();
        }

        _ = FlushSubmitAsync(attempt);
    }

    public void Abandon(string formKey)
    {
        if (_submit is { } attempt && string.Equals(attempt.Request.FormKey, formKey, StringComparison.Ordinal))
        {
            CompleteSubmit(attempt);
        }
    }

    public void Cancel()
    {
        if (_submit is { } attempt)
        {
            CompleteSubmit(attempt);
        }
    }

    private void CompleteSubmit(SubmitAttempt attempt)
    {
        if (!ReferenceEquals(_submit, attempt))
        {
            return;
        }

        _submit = null;
        AwcSubmitState.SetPending(attempt.Form, attempt, false);
        attempt.Lifetime.Cancel();
    }

    private async Task FlushSubmitAsync(SubmitAttempt attempt)
    {
        using var lifetime = attempt.Lifetime;
        try
        {
            var options = services.GetService<IOptions<AwcBlazorOptions>>()?.Value ?? new AwcBlazorOptions();
            try
            {
                await attempt.Accepted.Task.WaitAsync(options.SubmitFlushCeiling, lifetime.Token);
            }
            catch (TimeoutException)
            {
                if (!ReferenceEquals(_submit, attempt))
                {
                    return;
                }

                using var abandonment = CancellationTokenSource.CreateLinkedTokenSource(lifetime.Token);
                abandonment.CancelAfter(options.AbandonmentCeiling);
                AwcSubmitState.SetPending(attempt.Form, attempt, true);
                await SendHoldAsync(attempt.Request.FormKey, abandonment.Token).WaitAsync(abandonment.Token);
                await attempt.Accepted.Task.WaitAsync(abandonment.Token);
                abandonment.Token.ThrowIfCancellationRequested();
            }

            if (ReferenceEquals(_submit, attempt) && CanReleaseSubmit(attempt))
            {
                CompleteSubmit(attempt);
                await send(new SubmitDecisionMessage(attempt.Request.FormKey, SubmitDecision.Release));
            }
        }
        catch (Exception exception) when (isDisposed() || exception is JSDisconnectedException or OperationCanceledException or TimeoutException)
        {
            // A removed field, a lost circuit, or an expired attempt has no submit to release.
        }
        catch (Exception exception)
        {
            CompleteSubmit(attempt);
            await onFault(exception);
        }
        finally
        {
            CompleteSubmit(attempt);
        }
    }

    private async Task SendHoldAsync(string formKey, CancellationToken abandonment)
    {
        try
        {
            await send(new SubmitDecisionMessage(formKey, SubmitDecision.Hold));
        }
        catch when (abandonment.IsCancellationRequested)
        {
            // Interop can still finish after the attempt expires. Its late failure has no owner.
        }
    }

    private sealed record SubmitAttempt(SubmitRequestedMessage Request, EditContext? Form, long Generation, long Revision)
    {
        public TaskCompletionSource Accepted { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public CancellationTokenSource Lifetime { get; } = new();
    }
}
