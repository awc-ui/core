using System.Buffers;
using System.Globalization;
using System.Linq.Expressions;
using System.Text.Json;
using Awc.Blazor.Internal.Binding;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Forms;
using Awc.Blazor.Internal.Identity;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;

namespace Awc.Blazor.Components;

public sealed partial class MdCheckbox : IAsyncDisposable
{
    private Expression<Func<bool>>? _standaloneExpression;
    private CheckboxParameters? _baseline;
    private CheckboxBinding? _binding;
    private Task? _bindingDisposal;
    private string? _attachId;
    private bool _retryAfterRender;
    private bool _disposed;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>The text of the checkbox's label.</summary>
    [Parameter] public string Label { get; set; } = "";

    /// <summary>Receives the mixed-state change when a user toggle clears it.</summary>
    [Parameter] public EventCallback<bool> IndeterminateChanged { get; set; }

    internal override Expression<Func<bool>> DefaultValueExpression => _standaloneExpression ??= () => Value;

    internal override string? InteractiveAttachId =>
        ControlIdentity.Interactive ? _attachId ??= Guid.NewGuid().ToString("N") : null;

    private partial bool PrerenderValue() => Value;

    /// <inheritdoc />
    protected override Task OnParametersSetAsync()
    {
        if (_disposed || !RendererInfo.IsInteractive)
        {
            return Task.CompletedTask;
        }

        var parameters = ReadCheckboxParameters();
        if (_binding is { } binding)
        {
            return binding.ReceiveAsync(parameters).AsTask();
        }

        _baseline ??= parameters;
        return Task.CompletedTask;
    }

    /// <inheritdoc />
    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (_disposed || !RendererInfo.IsInteractive)
        {
            return;
        }

        if (_retryAfterRender && _binding is { } retry)
        {
            _retryAfterRender = false;
            await retry.PublishPresentationAsync();
            if (await retry.OpenAsync() == ControlConnectResult.Duplicate)
            {
                await retry.DisposeAsync();
            }

            return;
        }

        if (_binding is { } binding)
        {
            await binding.PublishPresentationAsync();
            return;
        }

        if (firstRender && _baseline is { } baseline && Services.GetService<AwcLibraryModule>() is { } library)
        {
            binding = new(this, baseline, library);
            _binding = binding;
            _baseline = null;
            await binding.ReceiveAsync(ReadCheckboxParameters());
            if (await binding.OpenAsync() == ControlConnectResult.Duplicate && !_disposed)
            {
                ControlIdentity = IdentityAllocator.ReplaceRejected(ControlIdentity);
                await binding.ReceiveAsync(ReadCheckboxParameters());
                _retryAfterRender = true;
                StateHasChanged();
            }
        }
    }

    private void SetChecked(bool value) => Value = value;

    private void SetIndeterminate(bool value) => Indeterminate = value;

    private CheckboxParameters ReadCheckboxParameters()
    {
        var expression = ReferenceEquals(ValueExpression, DefaultValueExpression) ? null : ValueExpression;
        var key = BindingKeys.From(expression, ControlIdentity.Id.ToString("N"), nameof(Value));
        return new(key, Value, Indeterminate, ValueChanged.InvokeAsync, IndeterminateChanged.InvokeAsync, EditContext,
            FieldIdentifier.Create(ValueExpression!));
    }

    private JsonElement BuildCheckboxPresentation(long indeterminateRevision)
    {
        var attributes = new SortedDictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        string? cssClass = null;
        string? style = null;
        string? name = null;
        if (AdditionalAttributes is not null)
        {
            foreach (var (key, value) in AdditionalAttributes)
            {
                var text = value switch
                {
                    string str => str,
                    bool flag => flag ? "true" : "false",
                    IFormattable formatted => formatted.ToString(null, CultureInfo.InvariantCulture),
                    _ => null,
                };
                if (text is null)
                {
                    continue;
                }

                switch (key.ToLowerInvariant())
                {
                    case "class": cssClass = text; break;
                    case "style": style = text; break;
                    case "name": name = text; break;
                    default: attributes[key] = text; break;
                }
            }
        }

        var field = FieldIdentifier.Create(ValueExpression!);
        var validationClass = EditContext?.FieldCssClass(field);
        var formError = EditContext?.GetValidationMessages(field).FirstOrDefault();
        var classes = string.IsNullOrEmpty(cssClass) ? validationClass
            : string.IsNullOrEmpty(validationClass) ? cssClass : cssClass + " " + validationClass;
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteString("class", classes ?? "");
            json.WriteString("style", style ?? "");
            json.WriteString("checkboxLabel", Label ?? "");
            json.WriteNumber("checkboxIndeterminateRevision", indeterminateRevision);
            json.WriteStartObject("attributes");
            foreach (var (key, value) in attributes)
            {
                json.WriteString(key, value);
            }

            json.WriteEndObject();
            json.WriteStartObject("properties");
            WritePresentationProperties(json, EditContext is null ? Error : formError is not null,
                EditContext is null ? ErrorText : formError ?? "");
            json.WriteString("name", name ?? (MemberIdentityPath.Read(ValueExpression) is not null ? NameAttributeValue : ""));
            json.WriteEndObject();
            json.WriteStartArray("events");
            json.WriteEndArray();
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return document.RootElement.Clone();
    }

    private Task DispatchValidity(NotificationMessage notification)
    {
        var detail = Member(notification.Payload, "detail");
        var message = Member(detail, "validationMessage");
        var flags = Member(detail, "flags");
        if (notification.Name != "mdValidityChange" || notification.ChildKey is not null ||
            ReadBoolean(detail, "valid") is not { } valid || message.ValueKind != JsonValueKind.String ||
            flags.ValueKind != JsonValueKind.Object)
        {
            return Task.CompletedTask;
        }

        var values = new Dictionary<string, bool>(StringComparer.Ordinal);
        foreach (var flag in flags.EnumerateObject())
        {
            if (flag.Value.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
            {
                return Task.CompletedTask;
            }

            values[flag.Name] = flag.Value.GetBoolean();
        }

        return OnMdValidityChange.InvokeAsync(new() { Valid = valid, ValidationMessage = message.GetString()!, Flags = values });
    }

    private static JsonElement Member(JsonElement value, string name) =>
        value.ValueKind == JsonValueKind.Object && value.TryGetProperty(name, out var member) ? member : default;

    private static bool? ReadBoolean(JsonElement value, string name) => Member(value, name).ValueKind switch
    {
        JsonValueKind.True => true,
        JsonValueKind.False => false,
        _ => null,
    };

    /// <inheritdoc />
    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            if (_disposed)
            {
                return;
            }

            _disposed = true;
            _methodExchange.Close();
            _baseline = null;
            _bindingDisposal = _binding?.DisposeAsync().AsTask();
        }

        base.Dispose(disposing);
    }

    /// <inheritdoc />
    public async ValueTask DisposeAsync()
    {
        ((IDisposable)this).Dispose();
        if (_bindingDisposal is { } disposal)
        {
            await disposal;
        }
    }

    private readonly record struct CheckboxParameters(
        BindingKey Key, bool Checked, bool Mixed, Func<bool, Task> DeliverChecked, Func<bool, Task> DeliverMixed,
        EditContext? Form, FieldIdentifier Field);

    private sealed class CheckboxBinding : IControlChannel, IControlChannelHandler, IBoundValueDelivery, IAsyncDisposable
    {
        private readonly MdCheckbox _field;
        private readonly AwcLibraryModule _library;
        private readonly BoundValueDelivery<bool> _checked;
        private readonly ValueBinding<bool> _mixed;
        private readonly ControlMessageHandler _handler;
        private readonly SnapshotMessage _baselinePresentation;
        private readonly ValueMessage _baselineValue;
        private readonly SubmitBindingGate _submit;
        private ValueMessage? _pendingValue;
        private CheckboxParameters _parameters;
        private Task? _stagedToggle;
        private JsonElement _presentation;
        private JsControlChannel? _channel;
        private long _mixedRevision;
        private bool _isChecked;
        private bool _isMixed;
        private bool _legacyCommandReported;
        private bool _ready;
        private bool _disposed;

        internal CheckboxBinding(MdCheckbox field, CheckboxParameters baseline, AwcLibraryModule library)
        {
            _field = field;
            _library = library;
            _parameters = baseline;
            _isChecked = baseline.Checked;
            _isMixed = baseline.Mixed;
            _checked = new(this, CheckboxValueConverter.Instance, baseline.Key, baseline.Checked, TrackToggle);
            _mixed = new(baseline.Key, baseline.Mixed, TrackToggle);
            _submit = new(field.Services, () => (_checked.Generation, _checked.Revision, field.EditContext),
                SendAsync, () => _disposed, field.DispatchExceptionAsync);
            _handler = new(field.Diagnostics, field.DispatchExceptionAsync, this, RejectLegacyCommand, field.DispatchValidity);
            _presentation = field.BuildCheckboxPresentation(_mixedRevision);
            _baselinePresentation = new(0, 0, _presentation);
            _baselineValue = new(0, 0, CheckboxValueConverter.Instance.Write(baseline.Checked), ValueDirective.Apply);
        }

        internal async Task<ControlConnectResult?> OpenAsync()
        {
            IJSObjectReference module;
            try
            {
                module = await _library.GetAsync();
            }
            catch (Exception exception) when (exception is JSException or JSDisconnectedException or TaskCanceledException)
            {
                // Early JS owns the asset failure presentation and reload.
                _field._methodExchange.Close(exception);
                await DisposeAsync();
                return null;
            }
            catch (Exception exception)
            {
                _field._methodExchange.Close(exception);
                await DisposeAsync();
                throw;
            }

            if (_disposed)
            {
                return null;
            }

            var channel = new JsControlChannel(module, _field.ControlIdentity.Id.ToString("N"), this, _field.Diagnostics);
            _channel = channel;
            try
            {
                var result = await channel.ConnectAsync(_library.EnvironmentName, ScriptVerbosity.Warning, _field.InteractiveAttachId!);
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

                await channel.SendAsync(_baselinePresentation);
                if (_disposed)
                {
                    return null;
                }

                var value = channel.SendAsync(_baselineValue).AsTask();
                var latestPresentation = JsonElement.DeepEquals(_baselinePresentation.Presentation, _presentation)
                    ? Task.CompletedTask
                    : channel.SendAsync(_baselinePresentation with { Presentation = _presentation }).AsTask();
                var latestValue = _pendingValue is { } pending ? channel.SendAsync(pending).AsTask() : Task.CompletedTask;
                _pendingValue = null;
                _ready = !_disposed;
                await Task.WhenAll(value, latestPresentation, latestValue);
                if (!_disposed)
                {
                    _field._methodExchange.Activate(channel);
                }

                return _disposed ? null : result;
            }
            catch when (_disposed)
            {
                return null;
            }
            catch (Exception exception)
            {
                _field._methodExchange.Close(exception);
                await DisposeAsync();
                throw;
            }
        }

        internal async ValueTask ReceiveAsync(CheckboxParameters parameters)
        {
            if (_disposed)
            {
                return;
            }

            _parameters = parameters;
            var mixed = _mixed.Receive(parameters.Key, parameters.Mixed, TrackToggle);
            var generation = _checked.Generation;
            var revision = _checked.Revision;
            if (mixed is IncomingDecision.Apply)
            {
                if (_mixedRevision == SafeIntegerConverter.MaxSafeInteger)
                {
                    throw new InvalidOperationException("The checkbox indeterminate revision is exhausted.");
                }

                // This projection counter survives a binding generation change, unlike _mixed.Revision.
                _mixedRevision++;
                _isMixed = parameters.Mixed;
            }

            // A render carrying the previous model value is an echo, even if the UI already cleared mixed.
            _field.SetIndeterminate(_isMixed);
            var value = _checked.ReceiveAsync(parameters.Key, parameters.Checked, TrackToggle);
            if (mixed is IncomingDecision.Apply && generation == _checked.Generation && revision == _checked.Revision)
            {
                // Both fields are presented as one toggle. A stale toggle cannot clear a newer
                // mixed-state write, and publishing it does not call the checked binding.
                var mixedValue = _checked.ResetAsync(_isChecked);
                await Task.WhenAll(value.AsTask(), mixedValue.AsTask());
                return;
            }

            await value;
        }

        EditDelivery? IBoundValueDelivery.Admit(EditMessage edit)
        {
            if (edit.Value.ValueKind != JsonValueKind.Number || !edit.Value.TryGetInt32(out var mask) || mask is < 0 or > 3)
            {
                return null;
            }

            var isChecked = (mask & 1) != 0;
            var isMixed = (mask & 2) != 0;
            var checkedChanged = _isChecked != isChecked;
            var mixedChanged = _isMixed != isMixed;
            var completion = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);

            // Stage both acknowledgement windows before invoking a callback that can render the parent.
            _stagedToggle = completion.Task;
            try
            {
                var delivery = _checked.Admit(edit with { Value = CheckboxValueConverter.Instance.Write(isChecked) });
                if (delivery?.Reply.Kind != OutcomeKind.Accepted)
                {
                    return delivery;
                }

                if (mixedChanged)
                {
                    _mixed.Admit(new(_mixed.Generation, _mixed.Revision, edit.Sequence, isMixed));
                }

                _field.SetChecked(_isChecked = isChecked);
                _field.SetIndeterminate(_isMixed = isMixed);
            }
            finally
            {
                _stagedToggle = null;
            }

            var remainder = FinishToggleAsync(edit, _parameters, checkedChanged, mixedChanged, isChecked, isMixed, completion);
            return new(new OutcomeMessage(edit.Sequence, OutcomeKind.Accepted), remainder);
        }

        private Task TrackToggle(bool _) => _stagedToggle
            ?? throw new InvalidOperationException("A Checkbox binding can only admit a staged toggle.");

        private async Task FinishToggleAsync(EditMessage edit, CheckboxParameters parameters,
            bool checkedChanged, bool mixedChanged, bool isChecked, bool isMixed, TaskCompletionSource completion)
        {
            try
            {
                var onChange = _field.OnMdChange;
                var checkedWork = checkedChanged ? InvokeCallback(() =>
                {
                    try
                    {
                        return parameters.DeliverChecked(isChecked);
                    }
                    finally
                    {
                        parameters.Form?.NotifyFieldChanged(parameters.Field);
                    }
                }) : Task.CompletedTask;
                var mixedWork = mixedChanged ? InvokeCallback(() => parameters.DeliverMixed(isMixed)) : Task.CompletedTask;
                var changeWork = InvokeCallback(() =>
                    onChange.InvokeAsync(new() { Checked = isChecked, Indeterminate = isMixed }));
                _submit.Accept(new(edit.BindingGeneration, edit.BaseRevision, edit.Sequence));
                await Task.WhenAll(checkedWork, mixedWork, changeWork, PublishPresentationAsync());
            }
            finally
            {
                completion.SetResult();
            }
        }

        private static Task InvokeCallback(Func<Task> callback)
        {
            try
            {
                return callback();
            }
            catch (Exception exception)
            {
                return Task.FromException(exception);
            }
        }

        private Task RejectLegacyCommand(CommandMessage command)
        {
            if (command.Name == "mdChange" && !_legacyCommandReported)
            {
                _legacyCommandReported = true;
                _field.Diagnostics.ProtocolMessageRejected("checkbox.command.mdChange");
            }

            return Task.CompletedTask;
        }

        internal Task PublishPresentationAsync()
        {
            if (_disposed)
            {
                return Task.CompletedTask;
            }

            var presentation = _field.BuildCheckboxPresentation(_mixedRevision);
            if (JsonElement.DeepEquals(_presentation, presentation))
            {
                return Task.CompletedTask;
            }

            _presentation = presentation;
            return _ready
                ? _channel!.SendAsync(new SnapshotMessage(_checked.Generation, _checked.Revision, presentation)).AsTask()
                : Task.CompletedTask;
        }

        public ValueTask SendAsync(ToScriptMessage message)
        {
            if (_disposed)
            {
                return ValueTask.CompletedTask;
            }

            if (message is ValueMessage { Directive: ValueDirective.Apply } apply)
            {
                _isChecked = apply.Value.GetBoolean();
                if (!_ready)
                {
                    _pendingValue = apply;
                    return ValueTask.CompletedTask;
                }
            }

            return _ready ? _channel!.SendAsync(message) : ValueTask.CompletedTask;
        }

        public async ValueTask<ToScriptMessage?> HandleAsync(ToDotNetMessage message)
        {
            ToScriptMessage? reply = null;
            await _field.InvokeAsync(async () =>
            {
                if (!_disposed && (_ready || message is DiagnosticMessage))
                {
                    if (message is MethodResultMessage method)
                    {
                        _field._methodExchange.Receive(method);
                    }
                    else if (message is SubmitRequestedMessage submit)
                    {
                        _submit.Request(submit);
                    }
                    else if (message is SubmitAbandonedMessage abandoned)
                    {
                        _submit.Abandon(abandoned.FormKey);
                    }
                    else if (message is NonEditMessage { Source: NonEditSource.FormReset or NonEditSource.StateRestore } nonEdit
                        && nonEdit.Value.ValueKind is JsonValueKind.True or JsonValueKind.False)
                    {
                        reply = ReconcileBrowserDraft();
                    }
                    else
                    {
                        reply = await _handler.HandleAsync(message);
                    }
                }
            });
            return reply;
        }

        private SnapshotMessage ReconcileBrowserDraft()
        {
            var committed = _checked.ReconcileCommitted();
            var buffer = new ArrayBufferWriter<byte>();
            using (var json = new Utf8JsonWriter(buffer))
            {
                json.WriteStartObject();
                json.WriteStartObject("checkboxRepair");
                json.WriteBoolean("checked", committed.Value.GetBoolean());
                json.WriteBoolean("indeterminate", _mixed.Committed);
                json.WriteEndObject();
                json.WriteEndObject();
            }

            using var document = JsonDocument.Parse(buffer.WrittenMemory);
            return new(committed.Generation, committed.Revision, document.RootElement.Clone());
        }

        public async ValueTask DisposeAsync()
        {
            if (_disposed)
            {
                return;
            }

            _disposed = true;
            _submit.Cancel();
            _field._methodExchange.Close();
            _pendingValue = null;
            if (_channel is { } channel)
            {
                await channel.DisposeAsync();
            }
        }
    }

    private sealed class CheckboxValueConverter : WireValueConverter<bool>
    {
        internal static CheckboxValueConverter Instance { get; } = new();
        private static readonly JsonElement True = BooleanElement("true");
        private static readonly JsonElement False = BooleanElement("false");

        private static JsonElement BooleanElement(string value)
        {
            using var document = JsonDocument.Parse(value);
            return document.RootElement.Clone();
        }

        public override bool TryRead(JsonElement value, out bool result)
        {
            result = value.ValueKind == JsonValueKind.True;
            return value.ValueKind is JsonValueKind.True or JsonValueKind.False;
        }

        public override JsonElement Write(bool value) => value ? True : False;
    }
}
