using System.Text.Json;
using Awc.Blazor.Internal.Binding;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.JSInterop;

namespace Awc.Blazor.Components;

public sealed partial class MdTextField
{
    private sealed partial class BindingSession : IControlChannel, IControlChannelHandler, IBoundValueDelivery, IAsyncDisposable
    {
        private readonly MdTextField _field;
        private readonly TextConverter _converter;
        private BoundValueDelivery<string?> _delivery;
        private readonly ControlMessageHandler _handler;
        private readonly SnapshotMessage _initialPresentation;
        private readonly ValueMessage _initialValue;
        private readonly Func<ValueTask<IJSObjectReference>> _getModule;
        private readonly string _environment;
        private readonly ScriptVerbosity _verbosity;
        private ValueMessage? _pendingApply;
        private JsonElement _presentation;
        private JsControlChannel? _channel;
        private bool _ready;
        private bool _disposed;

        public BindingSession(MdTextField field, BindingParameters baseline, JsonElement presentation,
            Func<ValueTask<IJSObjectReference>> getModule, string environment, ScriptVerbosity verbosity)
        {
            _field = field;
            _getModule = getModule;
            _environment = environment;
            _verbosity = verbosity;
            _converter = new(field);
            _delivery = NewOrdinaryDelivery(baseline, 0);
            _handler = new(field.Diagnostics, field.DispatchExceptionAsync, this, field.DispatchCommand, field.DispatchNotification);
            _parameters = baseline;
            if (baseline.Contract is { } contract)
            {
                _contract = Attach(contract, baseline.Key, 0);
                _contractRevision = baseline.ContractRevision;
            }

            _presentation = presentation;
            _initialPresentation = new(Generation, Revision, presentation);
            _initialValue = new(Generation, Revision,
                _converter.Write(_contract is null ? baseline.Value : baseline.ContractValue), ValueDirective.Apply);
        }

        public async Task<ControlConnectResult?> OpenAsync()
        {
            try
            {
                var module = await _getModule();
                if (_disposed)
                {
                    return null;
                }

                var channel = new JsControlChannel(module, _field.ControlIdentity.Id.ToString("N"), this, _field.Diagnostics);
                _channel = channel;
                var result = await channel.ConnectAsync(_environment, _verbosity, _field.InteractiveAttachId!);
                if (_disposed || result == ControlConnectResult.Disposed)
                {
                    return null;
                }

                if (result == ControlConnectResult.Duplicate)
                {
                    await channel.DisposeAsync();
                    _channel = null;
                    return result;
                }

                // Invoke in state-version order without waiting for a separate snapshot reply.
                // The browser starts attachment after both the presentation and a value arrive.
                var initialSnapshot = channel.SendAsync(_initialPresentation).AsTask();
                if (_disposed || initialSnapshot.IsFaulted || initialSnapshot.IsCanceled)
                {
                    await initialSnapshot;
                    return null;
                }

                // Keep the browser's counters at the baseline through both snapshots until
                // the latest authoritative value is delivered.
                var initial = channel.SendAsync(_initialValue).AsTask();
                var presentation = JsonElement.DeepEquals(_initialPresentation.Presentation, _presentation)
                    ? Task.CompletedTask
                    : channel.SendAsync(_initialPresentation with { Presentation = _presentation }).AsTask();
                var latest = _pendingApply is { } apply ? channel.SendAsync(apply).AsTask() : Task.CompletedTask;
                _pendingApply = null;
                _ready = !_disposed;
                await Task.WhenAll(initialSnapshot, initial, presentation, latest);
                CompleteMethodActivation(channel);
                return _disposed ? null : result;
            }
            catch when (_disposed)
            {
                // No initial traffic or exception is delivered to a removed component.
                return null;
            }
            catch (Exception error)
            {
                CloseMethods(error);
                await DisposeAsync();
                throw;
            }
        }

        public Task ReceiveAsync(BindingParameters parameters) => _disposed
            ? Task.CompletedTask
            : ReceiveBindingAsync(parameters).AsTask();

        EditDelivery? IBoundValueDelivery.Admit(EditMessage edit)
        {
            var result = _delivery.Admit(edit);
            if (result is { Reply.Kind: OutcomeKind.Accepted, Remainder.IsFaulted: false, Remainder.IsCanceled: false })
            {
                RecordSubmitAcceptance(edit);
            }

            return result;
        }

        public Task PublishPresentationAsync()
        {
            if (_disposed)
            {
                return Task.CompletedTask;
            }

            var presentation = _field.BuildPresentation();
            if (JsonElement.DeepEquals(_presentation, presentation))
            {
                return Task.CompletedTask;
            }

            _presentation = presentation;
            return _ready
                ? _channel!.SendAsync(new SnapshotMessage(Generation, Revision, presentation)).AsTask()
                : Task.CompletedTask;
        }

        public ValueTask SendAsync(ToScriptMessage message)
        {
            if (_disposed)
            {
                return ValueTask.CompletedTask;
            }

            if (_ready)
            {
                return _channel!.SendAsync(message);
            }

            // No edits are admitted before activation, so only authoritative applies can
            // reach this port. The binding core still classifies every parameter set.
            _pendingApply = message is ValueMessage { Directive: ValueDirective.Apply } apply
                ? apply
                : throw new InvalidOperationException("A pending text binding expects an authoritative value.");
            return ValueTask.CompletedTask;
        }

        public async ValueTask<ToScriptMessage?> HandleAsync(ToDotNetMessage message)
        {
            ToScriptMessage? reply = null;
            await _field.InvokeAsync(async () =>
            {
                if (!_disposed && (_ready || message is DiagnosticMessage))
                {
                    if (message is MethodResultMessage result)
                    {
                        ReceiveMethodResult(result);
                    }
                    else if (message is SubmitRequestedMessage submit)
                    {
                        RequestSubmit(submit);
                    }
                    else if (message is SubmitAbandonedMessage abandoned)
                    {
                        _submitGate?.Abandon(abandoned.FormKey);
                    }
                    else if (message is NonEditMessage { Source: NonEditSource.FormReset or NonEditSource.StateRestore } nonEdit
                        && nonEdit.Value.ValueKind == JsonValueKind.String)
                    {
                        reply = ReconcileBrowserDraft();
                    }
                    else if (message is EditMessage edit && _contract is not null)
                    {
                        _handler.HandleDeferredEdit(edit, AdmitContractEdit);
                    }
                    else
                    {
                        reply = await _handler.HandleAsync(message);
                    }
                }
            });
            return reply;
        }

        private ValueMessage ReconcileBrowserDraft()
        {
            if (_contract is not { } contract)
            {
                return _delivery.ReconcileCommitted();
            }

            var committed = contract.Read();
            return new ValueMessage(committed.BindingGeneration, committed.Revision,
                _converter.Write(committed.Value), ValueDirective.Apply);
        }

        public async ValueTask DisposeAsync()
        {
            if (_disposed)
            {
                return;
            }

            _disposed = true;
            CloseMethods();
            CancelSubmit();
            _pendingApply = null;
            try
            {
                ClearContractValidation();
            }
            finally
            {
                _contract?.Dispose();
                _contract = null;
                if (_channel is { } channel)
                {
                    await channel.DisposeAsync();
                }
            }
        }
    }
}
