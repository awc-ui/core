using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Protocol;

namespace Awc.Blazor.Internal.Interop;

/// <summary>
/// Routes one control's validated script-to-.NET messages (AD-1, AD-6, AD-17): an Edit to the bound
/// value's binding core, a command or notification to its callback, a method result to its waiting caller, and a
/// script diagnostic to <see cref="ScriptDiagnosticReplay"/>. <c>nonEdit</c>, <c>submitRequested</c>,
/// and <c>submitAbandoned</c> get a null reply here.
/// </summary>
/// <remarks>
/// <para>
/// <see cref="HandleAsync"/> completes synchronously. "<c>ValueChanged</c> completes" means its
/// synchronous part, which holds the model assignment; the remainder of <c>ValueChanged</c> and of
/// every command or notification callback is never awaited (FR-56 rule 3), so a slow handler never
/// holds back the reply. The script's queue sends a command only after the Edits before it are
/// answered, so a command callback reads the model those Edits assigned.
/// </para>
/// <para>
/// A delivery or callback that throws, or a remainder that faults, goes to <c>onFault</c> (Story 1.17
/// passes <c>DispatchExceptionAsync</c>); remainders are observed by an <see langword="await"/> on the
/// caller's context, off the reply path, and a cancelled one is ignored. An <c>onFault</c> that
/// throws, faults, or returns no task is observed too; the first such loss is reported as
/// <c>FaultNotDispatched</c>. A throwing Edit delivery replies null, so the script releases the
/// control's slot. A dropped message (an unreadable or unbound Edit, or a diagnostic the replay
/// refuses) replies null; the first drop at each member is reported as <c>ScriptMessageDropped</c>.
/// The members form a closed set, so the reports are bounded.
/// </para>
/// </remarks>
internal sealed class ControlMessageHandler : IControlChannelHandler
{
    private readonly IAwcDiagnostics _diagnostics;
    private readonly Func<Exception, Task> _onFault;
    private readonly IBoundValueDelivery? _value;
    private readonly Func<CommandMessage, Task>? _onCommand;
    private readonly Func<NotificationMessage, Task>? _onNotification;
    private readonly Action<MethodResultMessage>? _onMethodResult;
    private readonly ScriptDiagnosticReplay _replay;
    private readonly HashSet<string> _droppedMembers = new(StringComparer.Ordinal);
    private bool _faultLossReported;

    /// <param name="diagnostics">Reports protocol and callback failures.</param>
    /// <param name="onFault">Dispatches callback exceptions to the renderer.</param>
    /// <param name="value">The bound value; null for a control without one, whose Edits are dropped.</param>
    /// <param name="onCommand">Receives each command once, in order; null ignores commands.</param>
    /// <param name="onNotification">Receives each notification once, in order; null ignores notifications.</param>
    /// <param name="onMethodResult">Completes a waiting method call when the control supports methods.</param>
    public ControlMessageHandler(
        IAwcDiagnostics diagnostics,
        Func<Exception, Task> onFault,
        IBoundValueDelivery? value = null,
        Func<CommandMessage, Task>? onCommand = null,
        Func<NotificationMessage, Task>? onNotification = null,
        Action<MethodResultMessage>? onMethodResult = null)
    {
        ArgumentNullException.ThrowIfNull(diagnostics);
        ArgumentNullException.ThrowIfNull(onFault);
        _diagnostics = diagnostics;
        _onFault = onFault;
        _value = value;
        _onCommand = onCommand;
        _onNotification = onNotification;
        _onMethodResult = onMethodResult;
        _replay = new ScriptDiagnosticReplay(diagnostics);
    }

    /// <inheritdoc />
    public ValueTask<ToScriptMessage?> HandleAsync(ToDotNetMessage message)
    {
        ArgumentNullException.ThrowIfNull(message);
        ToScriptMessage? reply = null;
        switch (message)
        {
            case EditMessage edit:
                reply = Edit(edit);
                break;
            case CommandMessage command:
                Run(_onCommand, command, "command");
                break;
            case NotificationMessage notification:
                Run(_onNotification, notification, "notification");
                break;
            case MethodResultMessage result:
                _onMethodResult?.Invoke(result);
                break;
            case DiagnosticMessage diagnostic:
                if (!_replay.TryReplay(diagnostic, out var member))
                {
                    Drop(member);
                }

                break;
        }

        return ValueTask.FromResult(reply);
    }

    // Contract acceptance starts during admission, then settles out of band so it never holds the delivery slot.
    internal void HandleDeferredEdit(EditMessage edit, Func<EditMessage, Task?> admit)
    {
        try
        {
            if (admit(edit) is { } remainder)
            {
                Observe(remainder, "edit");
            }
            else
            {
                Drop("edit.value");
            }
        }
        catch (Exception exception)
        {
            Observe(Task.FromException(exception), "edit");
        }
    }

    private OutcomeMessage? Edit(EditMessage edit)
    {
        if (edit.Intent == "retry")
        {
            // Ordinary ValueChanged cannot prove that replaying an unknown edit is safe.
            return new OutcomeMessage(edit.Sequence, OutcomeKind.Superseded);
        }

        if (_value is null)
        {
            Drop("edit");
            return null;
        }

        EditDelivery? delivery;
        try
        {
            delivery = _value.Admit(edit);
        }
        catch (Exception exception)
        {
            Observe(Task.FromException(exception), "edit");
            return null;
        }

        if (delivery is null)
        {
            Drop("edit.value");
            return null;
        }

        Observe(delivery.Remainder, "edit");
        return delivery.Reply;
    }

    internal void Run<TMessage>(Func<TMessage, Task>? callback, TMessage message, string member)
    {
        if (callback is null)
        {
            return;
        }

        Task remainder;
        try
        {
            remainder = callback(message) ?? Task.CompletedTask;
        }
        catch (Exception exception)
        {
            remainder = Task.FromException(exception);
        }

        Observe(remainder, member);
    }

    // Never awaited on the reply path; a fault reaches onFault, a cancellation is ignored.
    private void Observe(Task remainder, string member)
    {
        if (!remainder.IsCompletedSuccessfully)
        {
            _ = ObserveAsync(remainder, member);
        }
    }

    // Never faults: a failing onFault is reported instead of leaving an unobserved exception.
    private async Task ObserveAsync(Task remainder, string member)
    {
        try
        {
            await remainder;
        }
        catch (Exception exception)
        {
            // A cancelled remainder is ignored, as Blazor's own event dispatch ignores it.
            if (!remainder.IsCanceled)
            {
                await DispatchAsync(exception, member);
            }
        }
    }

    private async Task DispatchAsync(Exception exception, string member)
    {
        try
        {
            if (_onFault(exception) is { } dispatched)
            {
                await dispatched;
                return;
            }
        }
        catch (Exception)
        {
            // Reported below: the fault handler itself failed.
        }

        if (!_faultLossReported)
        {
            _faultLossReported = true;
            try
            {
                _diagnostics.FaultNotDispatched(member);
            }
            catch (Exception)
            {
                // A failing logging provider must leave this observation task settled.
            }
        }
    }

    // The first drop at each member is reported, so an untrusted client cannot drive log volume.
    private void Drop(string member)
    {
        if (_droppedMembers.Add(member))
        {
            _diagnostics.ScriptMessageDropped(member);
        }
    }
}
