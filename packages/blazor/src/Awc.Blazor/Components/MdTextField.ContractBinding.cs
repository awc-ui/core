using System.Text.Json;
using Awc.Blazor.Binding;
using Awc.Blazor.Internal.Binding;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.JSInterop;

namespace Awc.Blazor.Components;

public sealed partial class MdTextField
{
    private sealed partial class BindingSession
    {
        private BindingParameters _parameters;
        private MdValueContract<string?>.Attachment? _contract;
        private long _contractGeneration;
        private long _contractRevision;
        private long _lastFieldNotification;
        private long _latestContractEdit;
        private (EditContext Form, FieldIdentifier Field, ValidationMessageStore Store, string Text)? _contractError;

        private long Generation => _contract is null ? _delivery.Generation : _contractGeneration;
        private long Revision => _contract is null ? _delivery.Revision : _contractRevision;

        private BoundValueDelivery<string?> NewOrdinaryDelivery(BindingParameters parameters, long generation) =>
            new(this, _converter, parameters.Key, parameters.Value, parameters.Deliver, TextValueRule.ValueComparer, generation);

        private MdValueContract<string?>.Attachment Attach(
            MdValueContract<string?> contract, BindingKey key, long generation)
        {
            var options = _field.Services.GetService<IOptions<AwcBlazorOptions>>()?.Value ?? new AwcBlazorOptions();
            return contract.Attach($"{nameof(MdTextField)} ({key}, {_field.ControlIdentity.Id:N})",
                generation, options.AbandonmentCeiling,
                onReset: reset => _ = DispatchResetAsync(contract, reset),
                reportFault: _ => _field.Diagnostics.ValueContractCallbackFailed(nameof(MdTextField)));
        }

        private ValueTask ReceiveBindingAsync(BindingParameters parameters)
        {
            var previous = _parameters;
            var generation = Generation;
            if (!ReferenceEquals(previous.Contract, parameters.Contract))
            {
                var replacement = parameters.Contract is { } contract
                    ? Attach(contract, parameters.Key, generation + 1)
                    : null;
                var displaced = _contract;
                _parameters = parameters;
                _contract = replacement;
                _contractGeneration = generation + 1;
                _lastFieldNotification = 0;
                _latestContractEdit = 0;
                if (replacement is null)
                {
                    _delivery = NewOrdinaryDelivery(parameters, generation + 1);
                }

                try
                {
                    return replacement is null
                        ? ApplyAndClearValidation(Generation, Revision, parameters.Value)
                        : ApplyContractValue(replacement.Read());
                }
                finally
                {
                    displaced?.Supersede();
                }
            }

            _parameters = parameters;
            if (_contract is not { } attachment)
            {
                return _delivery.ReceiveAsync(parameters.Key, parameters.Value, parameters.Deliver);
            }

            if (previous.Key != parameters.Key || !ReferenceEquals(previous.Form, parameters.Form))
            {
                var rebound = ++_contractGeneration;
                _lastFieldNotification = 0;
                _latestContractEdit = 0;
                attachment.Rebind(rebound);
                // Supersession can notify consumer code synchronously, including code that removes or rebinds the field.
                return ReferenceEquals(_contract, attachment) && Generation == rebound
                    ? ApplyContractValue(attachment.Read()) : ValueTask.CompletedTask;
            }

            var current = attachment.Read();
            return current.Revision == Revision ? ValueTask.CompletedTask : ApplyContractValue(current);
        }

        private async Task DispatchResetAsync(MdValueContract<string?> contract, ValueContractSnapshot<string?> requested)
        {
            try
            {
                await _field.InvokeAsync(async () =>
                {
                    if (!_disposed && ReferenceEquals(_parameters.Contract, contract) && _contract is { } attachment)
                    {
                        var latest = attachment.Read();
                        if (latest.BindingGeneration == requested.BindingGeneration && latest.Revision == requested.Revision
                            && latest.Revision != Revision)
                        {
                            await ApplyContractValue(latest);
                        }
                    }
                });
            }
            catch (Exception exception) when (_disposed || exception is JSDisconnectedException)
            {
                // The removed control or disconnected runtime can no longer receive the reset.
            }
            catch (Exception exception)
            {
                await _field.DispatchExceptionAsync(exception);
            }
        }

        private ValueTask ApplyContractValue(ValueContractSnapshot<string?> snapshot)
        {
            _contractRevision = snapshot.Revision;
            return ApplyAndClearValidation(snapshot.BindingGeneration, snapshot.Revision, snapshot.Value);
        }

        private ValueTask ApplyAndClearValidation(long generation, long revision, string? value)
        {
            try
            {
                return SendAsync(new ValueMessage(generation, revision, _converter.Write(value), ValueDirective.Apply));
            }
            finally
            {
                ClearContractValidation();
            }
        }

        private Task? AdmitContractEdit(EditMessage message)
        {
            if (!_converter.TryRead(message.Value, out var draft))
            {
                return null;
            }

            var attachment = _contract!;
            if (message.Intent is null && message.BindingGeneration == Generation &&
                message.BaseRevision == attachment.Read().Revision)
            {
                _latestContractEdit = Math.Max(_latestContractEdit, message.Sequence);
            }

            return CompleteContractEditAsync(attachment, message, draft);
        }

        private bool IsCurrentBinding(MdValueContract<string?>.Attachment attachment, MdEditOutcome<string?> outcome) =>
            !_disposed && ReferenceEquals(attachment, _contract) && outcome.BindingGeneration == Generation &&
            outcome.BaseRevision == attachment.Read().Revision;

        private void UpdateContractValidation(MdEditResult<string?> result)
        {
            if (result.Kind == MdEditOutcomeKind.Accepted)
            {
                ClearContractValidation();
            }
            else if (result.Kind == MdEditOutcomeKind.Rejected && result.Message is { } message &&
                _parameters.Form is { } form && _parameters.Field is { } field)
            {
                if (_contractError is { } previous)
                {
                    if (string.Equals(previous.Text, message, StringComparison.Ordinal))
                    {
                        return;
                    }

                    previous.Store.Clear(previous.Field);
                    previous.Store.Add(field, message);
                    _contractError = (form, field, previous.Store, message);
                }
                else
                {
                    var store = new ValidationMessageStore(form);
                    store.Add(field, message);
                    _contractError = (form, field, store, message);
                }

                form.NotifyValidationStateChanged();
            }
        }

        private void ClearContractValidation()
        {
            if (_contractError is { } error)
            {
                _contractError = null;
                error.Store.Clear(error.Field);
                // InputBase owns the validation-state subscription and removes it on component disposal.
                error.Form.NotifyValidationStateChanged();
            }
        }

        private async Task CompleteContractEditAsync(
            MdValueContract<string?>.Attachment attachment, EditMessage message, string? draft)
        {
            var edit = new Edit<string?>(message.BindingGeneration, message.BaseRevision, message.Sequence, draft);
            // The contract only permits replay of a known, uncommitted operation.
            // Pending and committed outcomes are observed without restarting work.
            var outcome = await (message.Intent == "retry"
                ? attachment.RetryAfterReconciliationAsync(edit)
                : attachment.DeliverAsync(edit));
            if (_disposed)
            {
                return;
            }

            var kind = outcome.Result.Kind switch
            {
                MdEditOutcomeKind.Accepted => OutcomeKind.Accepted,
                MdEditOutcomeKind.Rejected => OutcomeKind.Rejected,
                MdEditOutcomeKind.Superseded => OutcomeKind.Superseded,
                MdEditOutcomeKind.Retryable => OutcomeKind.Retryable,
                MdEditOutcomeKind.Cancelled => OutcomeKind.Cancelled,
                MdEditOutcomeKind.Disposed => OutcomeKind.Disposed,
                _ => throw new InvalidOperationException("Unrecognized value contract outcome."),
            };
            var normalized = kind == OutcomeKind.Accepted ? _converter.Write(outcome.Result.Value) : default;
            var reply = new OutcomeMessage(outcome.Sequence, kind, outcome.Result.Message,
                outcome.BindingGeneration, outcome.BaseRevision,
                normalized.ValueKind != JsonValueKind.Undefined && !JsonElement.DeepEquals(normalized, message.Value)
                    ? normalized : default);

            try
            {
                if (outcome.Sequence == _latestContractEdit && IsCurrentBinding(attachment, outcome))
                {
                    UpdateContractValidation(outcome.Result);
                }

                if (kind == OutcomeKind.Accepted && outcome.Sequence > _lastFieldNotification &&
                    IsCurrentBinding(attachment, outcome))
                {
                    _lastFieldNotification = outcome.Sequence;
                    if (_parameters.Field is { } field)
                    {
                        _parameters.Form?.NotifyFieldChanged(field);
                    }
                }
            }
            finally
            {
                await SendAsync(reply);
            }

            if (kind == OutcomeKind.Accepted && outcome.Sequence == _latestContractEdit && IsCurrentBinding(attachment, outcome))
            {
                RecordSubmitAcceptance(message);
            }
        }
    }
}
