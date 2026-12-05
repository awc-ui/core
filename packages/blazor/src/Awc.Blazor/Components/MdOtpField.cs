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
using Microsoft.Extensions.Options;
using Microsoft.JSInterop;

namespace Awc.Blazor.Components;

public sealed partial class MdOtpField : IAsyncDisposable
{
    private static readonly JsonElement NoMethodArgs = ControlMethodExchange.Arguments(null);
    private const string InvalidCode = "The one-time code is invalid.";
    // ECMAScript uses the full Unicode uppercase mapping. Invariant .NET casing uses
    // simple mappings, so also reject characters that expand and the dotless i.
    private const string FullUppercaseChanges =
        "ıßŉǰΐΰևẖẗẘẙẚὐὒὔὖᾀᾁᾂᾃᾄᾅᾆᾇᾈᾉᾊᾋᾌᾍᾎᾏᾐᾑᾒᾓᾔᾕᾖᾗᾘᾙᾚᾛᾜᾝᾞᾟᾠᾡᾢᾣᾤᾥᾦᾧᾨᾩᾪᾫᾬᾭᾮᾯᾲᾳᾴᾶᾷᾼῂῃῄῆῇῌῒΐῖῗῢΰῤῦῧῲῳῴῶῷῼﬀﬁﬂﬃﬄﬅﬆﬓﬔﬕﬖﬗ";

    private readonly ControlMethodExchange _methods = new(nameof(MdOtpField));
    private Expression<Func<string>>? _standaloneExpression;
    private OtpBinding? _binding;
    private BindingParameters? _baseline;
    private Task? _bindingDisposal;
    private ValidationMessageStore? _validation;
    private EditContext? _validationForm;
    private FieldIdentifier _validationField;
    private string? _validationMessage;
    private string? _attachId;
    private bool _retryAfterRender;
    private bool _invalidMessageReported;
    private bool _disposed;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    internal override Expression<Func<string>> DefaultValueExpression => _standaloneExpression ??= () => Value!;

    internal override string? InteractiveAttachId =>
        IsInteractiveServer && ControlIdentity.Interactive ? _attachId ??= Guid.NewGuid().ToString("N") : null;

    private bool IsInteractiveServer => RendererInfo.IsInteractive && RendererInfo.Name == "Server";

    /// <inheritdoc />
    protected override Task OnParametersSetAsync()
    {
        Value ??= "";
        if (_disposed || !RendererInfo.IsInteractive)
        {
            return Task.CompletedTask;
        }

        if (!IsInteractiveServer)
        {
            throw new InvalidOperationException("MdOtpField requires Interactive Server.");
        }

        PrepareCatalogParameters();
        var parameters = ReadParameters();
        if (_binding is { } binding)
        {
            return binding.ReceiveAsync(parameters).AsTask();
        }

        _baseline ??= parameters;
        UpdateValidation(parameters, parameters.Value);
        return Task.CompletedTask;
    }

    /// <inheritdoc />
    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (_disposed || !IsInteractiveServer)
        {
            return;
        }

        if (_retryAfterRender && _binding is { } retry)
        {
            _retryAfterRender = false;
            if (await retry.OpenAsync() == ControlConnectResult.Duplicate)
            {
                await retry.DisposeAsync();
            }

            return;
        }

        if (_binding is { } existing)
        {
            await existing.PublishAsync();
            return;
        }

        if (firstRender && _baseline is { } baseline && Services.GetService<AwcLibraryModule>() is { } library)
        {
            var binding = new OtpBinding(this, baseline, library);
            _binding = binding;
            _baseline = null;
            await binding.ReceiveAsync(ReadParameters());
            if (await binding.OpenAsync() == ControlConnectResult.Duplicate && !_disposed)
            {
                ControlIdentity = IdentityAllocator.ReplaceRejected(ControlIdentity);
                await binding.ReceiveAsync(ReadParameters());
                _retryAfterRender = true;
                StateHasChanged();
            }
        }
    }

    /// <summary>Sets the code authoritatively and supersedes pending edits. Pass an empty string to clear it.</summary>
    /// <remarks>The supplied code may be partial and must already match the configured character set and casing.</remarks>
    public Task ResetAsync(string value) => InvokeAsync(() =>
    {
        ArgumentNullException.ThrowIfNull(value);
        ObjectDisposedException.ThrowIf(_disposed, this);
        var binding = _binding ?? throw new InvalidOperationException("Reset requires an interactive MdOtpField.");
        CheckAuthoritativeValue(value);
        return binding.ResetAsync(value);
    });

    private async Task CallVoidMethodAsync(string name, JsonElement args, CancellationToken cancellationToken)
    {
        await InvokeAsync(async () =>
        {
            cancellationToken.ThrowIfCancellationRequested();
            ObjectDisposedException.ThrowIf(_disposed, this);
            if (!IsInteractiveServer)
            {
                throw new InvalidOperationException("Core methods require an interactive MdOtpField.");
            }

            var ceiling = Services.GetService<IOptions<AwcBlazorOptions>>()?.Value.AssetFailureCeiling
                ?? new AwcBlazorOptions().AssetFailureCeiling;
            var guard = ceiling + TimeSpan.FromSeconds(5);
            JsControlChannel channel;
            using (var activation = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken))
            {
                activation.CancelAfter(guard);
                try
                {
                    channel = await _methods.GetChannelAsync(activation.Token);
                }
                catch (OperationCanceledException) when (activation.IsCancellationRequested && !cancellationToken.IsCancellationRequested)
                {
                    throw new TimeoutException("The MdOtpField connection did not complete its initial sends.");
                }
            }

            if ((await _methods.CallAsync(channel, name, args, guard, cancellationToken)).ValueKind != JsonValueKind.Null)
            {
                throw new JSException("Core returned an invalid result for the MdOtpField focus method.");
            }
        });
    }

    private void PrepareCatalogParameters()
    {
        Value ??= "";
        if (Length < 1 || !Enum.IsDefined(ValidationType) || !Enum.IsDefined(Transform))
        {
            throw new InvalidOperationException("MdOtpField requires a positive Length and supported ValidationType and Transform settings.");
        }

        CheckAuthoritativeValue(Value);
    }

    private BindingParameters ReadParameters()
    {
        var expression = ReferenceEquals(ValueExpression, DefaultValueExpression) ? null : ValueExpression;
        return new(BindingKeys.From(expression, ControlIdentity.Id.ToString("N"), nameof(Value)),
            Value!, ValueChanged.InvokeAsync, EditContext, FieldIdentifier.Create(ValueExpression!),
            expression is not null && MemberIdentityPath.Read(expression) is not null ? NameAttributeValue : "");
    }

    private void CheckAuthoritativeValue(string value)
    {
        if (!IsCanonical(value))
        {
            throw new ArgumentException("The code must match MdOtpField's configured length, character set and casing rules.", nameof(value));
        }
    }

    private bool IsCanonical(string value)
    {
        if (value.Length > Length || !ProtocolValidator.IsWellFormed(value))
        {
            return false;
        }

        foreach (var character in value)
        {
            var digit = char.IsAsciiDigit(character);
            var letter = char.IsAsciiLetter(character);
            var valid = ValidationType switch
            {
                MdOtpFieldValidationType.Numeric => digit,
                MdOtpFieldValidationType.Alpha => letter,
                MdOtpFieldValidationType.Alphanumeric => digit || letter,
                _ => !char.IsSurrogate(character) && !IsEcmaScriptWhitespace(character),
            };

            if (!valid)
            {
                return false;
            }
        }

        return Transform != MdOtpFieldTransform.Uppercase ||
            (string.Equals(value, value.ToUpperInvariant(), StringComparison.Ordinal) &&
                !value.AsSpan().ContainsAny(FullUppercaseChanges));
    }

    private static bool IsEcmaScriptWhitespace(char character) =>
        character is >= '\u0009' and <= '\u000D' or '\u0020' or '\u00A0' or '\u1680' or
            >= '\u2000' and <= '\u200A' or '\u2028' or '\u2029' or '\u202F' or '\u205F' or '\u3000' or '\uFEFF';

    private void UpdateValidation(BindingParameters parameters, string value)
    {
        var message = !Disabled && Required && value.Length < Length ? RequiredMessage : null;
        var sameField = ReferenceEquals(_validationForm, parameters.Form) && _validationField.Equals(parameters.Field);
        if (sameField && _validationMessage == message)
        {
            return;
        }

        if (!sameField)
        {
            ClearValidation();
            _validationForm = parameters.Form;
            _validationField = parameters.Field;
        }

        _validationMessage = message;
        if (parameters.Form is { } form)
        {
            _validation?.Clear(parameters.Field);
            if (message is not null)
            {
                (_validation ??= new(form)).Add(parameters.Field, message);
            }

            form.NotifyValidationStateChanged();
        }
    }

    private string RequiredMessage => string.IsNullOrEmpty(ValueMissingLabel) ? "Please enter the complete code." : ValueMissingLabel;

    private void ClearValidation()
    {
        if (_validation is { } store)
        {
            _validation = null;
            store.Clear(_validationField);
            _validationForm?.NotifyValidationStateChanged();
        }
    }

    private void SetValue(string value) => Value = value;

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) => json.WriteString(name, value);

    private JsonElement BuildPresentation(BindingParameters parameters)
    {
        var attributes = new SortedDictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        string? cssClass = null, style = null, name = null;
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
                    case "value": break;
                    default: attributes[key] = text; break;
                }
            }
        }

        var fieldClass = parameters.Form?.FieldCssClass(parameters.Field);
        var classes = string.Join(" ", new[] { cssClass, fieldClass }.Where(value => !string.IsNullOrEmpty(value)));
        // A consumer validator's message may include the code.
        var error = _validationMessage ??
            (parameters.Form?.GetValidationMessages(parameters.Field).Any() == true ? InvalidCode : null);
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteString("class", classes);
            json.WriteString("style", style ?? "");
            json.WriteStartObject("attributes");
            foreach (var (key, value) in attributes)
            {
                json.WriteString(key, value);
            }

            json.WriteEndObject();
            json.WriteStartObject("properties");
            WritePresentationProperties(json, error is not null, error ?? "");
            json.WriteBoolean("error", error is not null);
            json.WriteString("errorText", error ?? "");
            json.WriteString("name", name ?? parameters.Name);
            json.WriteString("incompleteLabel", RequiredMessage);
            json.WriteEndObject();
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return document.RootElement.Clone();
    }

    private Task DispatchNotification(NotificationMessage notification)
    {
        if (notification.ChildKey is not null ||
            notification.Name is not ("mdChange" or "mdComplete"))
        {
            return Task.CompletedTask;
        }

        var detail = Member(notification.Payload, "detail");
        var code = notification.Name == "mdComplete" ? Member(detail, "value") : detail;
        if (code.ValueKind != JsonValueKind.String || code.GetString() is not { } value || !IsCanonical(value) ||
            (notification.Name == "mdComplete" && value.Length != Length))
        {
            ReportInvalidMessage();
            return Task.CompletedTask;
        }

        return notification.Name == "mdComplete"
            ? OnMdComplete.InvokeAsync(new() { Value = value })
            : OnMdChange.InvokeAsync(new() { Value = value });
    }

    private static JsonElement Member(JsonElement value, string name) =>
        value.ValueKind == JsonValueKind.Object && value.TryGetProperty(name, out var member) ? member : default;

    private void ReportInvalidMessage()
    {
        if (!_invalidMessageReported)
        {
            _invalidMessageReported = true;
            Diagnostics.ProtocolMessageRejected("otp.value");
        }
    }

    private Task DispatchSensitiveFault(Exception _) =>
        DispatchExceptionAsync(new InvalidOperationException("An MdOtpField operation failed."));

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
            ClearValidation();
            _methods.Close();
            _baseline = null;
            _bindingDisposal = _binding?.DisposeAsync().AsTask();
        }

        base.Dispose(disposing);
    }

    /// <inheritdoc />
    public async ValueTask DisposeAsync()
    {
        ((IDisposable)this).Dispose();
        if (_bindingDisposal is { } pending)
        {
            await pending;
        }
    }

    private readonly record struct BindingParameters(
        BindingKey Key, string Value, Func<string, Task> Deliver, EditContext? Form, FieldIdentifier Field, string Name);

    private sealed class OtpBinding : IControlChannel, IControlChannelHandler, IBoundValueDelivery, IAsyncDisposable
    {
        private readonly MdOtpField _field;
        private readonly AwcLibraryModule _library;
        private readonly BoundValueDelivery<string> _value;
        private readonly ControlMessageHandler _handler;
        private readonly SubmitBindingGate _submit;
        private BindingParameters _parameters;
        private string _currentValue;
        private JsonElement _presentation;
        private JsControlChannel? _channel;
        private bool _ready;
        private bool _disposed;

        internal OtpBinding(MdOtpField field, BindingParameters baseline, AwcLibraryModule library)
        {
            _field = field;
            _library = library;
            _parameters = baseline;
            _currentValue = baseline.Value;
            _value = new(this, MdValueConverter<string>.Instance, baseline.Key, baseline.Value, Deliver);
            _submit = new(field.Services, () => (_value.Generation, _value.Revision, _parameters.Form),
                SendAsync, () => _disposed, field.DispatchSensitiveFault);
            _handler = new(field.Diagnostics, field.DispatchSensitiveFault, this, onNotification: field.DispatchNotification);
        }

        internal async Task<ControlConnectResult?> OpenAsync()
        {
            IJSObjectReference module;
            try
            {
                module = await _library.GetAsync();
            }
            catch (Exception error) when (error is JSException or JSDisconnectedException or TaskCanceledException)
            {
                await DisposeAsync();
                return null;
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

                _presentation = _field.BuildPresentation(_parameters);
                await channel.SendAsync(Snapshot());
                if (_disposed)
                {
                    return null;
                }

                var initialValue = SendValueAsync(channel, _value.ReconcileCommitted()).AsTask();
                _ready = true;
                await initialValue;
                await PublishAsync();
                if (!_disposed)
                {
                    _field._methods.Activate(channel);
                }

                return _disposed ? null : result;
            }
            catch when (_disposed)
            {
                return null;
            }
            catch
            {
                await DisposeAsync();
                throw;
            }
        }

        internal ValueTask ReceiveAsync(BindingParameters parameters)
        {
            if (_disposed)
            {
                return ValueTask.CompletedTask;
            }

            _parameters = parameters;
            var update = _value.ReceiveAsync(parameters.Key, parameters.Value, Deliver);
            _field.UpdateValidation(parameters, _currentValue);
            return update;
        }

        internal async Task ResetAsync(string value)
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            var changed = _currentValue != value;
            var parameters = _parameters;
            _field.SetValue(value);
            var applied = _value.ResetAsync(value).AsTask();
            _field.UpdateValidation(parameters, value);
            var change = changed ? InvokeValueChanged(parameters, value) : Task.CompletedTask;
            _field.StateHasChanged();
            await Task.WhenAll(applied, change);
        }

        private Task Deliver(string value)
        {
            if (_currentValue == value)
            {
                return Task.CompletedTask;
            }

            var parameters = _parameters;
            _currentValue = value;
            _field.SetValue(value);
            _field.UpdateValidation(parameters, value);
            var callback = InvokeValueChanged(parameters, value);
            parameters.Form?.NotifyFieldChanged(parameters.Field);
            _field.StateHasChanged();
            return callback;
        }

        private static async Task InvokeValueChanged(BindingParameters parameters, string value)
        {
            try
            {
                await parameters.Deliver(value);
            }
            catch (Exception error) when (error is not OperationCanceledException)
            {
                throw new InvalidOperationException("The MdOtpField ValueChanged callback failed.");
            }
        }

        EditDelivery? IBoundValueDelivery.Admit(EditMessage edit)
        {
            if (edit.Value.ValueKind != JsonValueKind.String || edit.Value.GetString() is not { } value ||
                !_field.IsCanonical(value))
            {
                _field.ReportInvalidMessage();
                return new(new OutcomeMessage(edit.Sequence, OutcomeKind.Rejected), Task.CompletedTask);
            }

            if (_field.Disabled || _field.ReadOnly)
            {
                return new(new OutcomeMessage(edit.Sequence, OutcomeKind.Superseded), Task.CompletedTask);
            }

            var delivery = _value.Admit(edit);
            if (delivery?.Reply.Kind == OutcomeKind.Accepted)
            {
                _submit.Accept(new(edit.BindingGeneration, edit.BaseRevision, edit.Sequence));
            }

            return delivery;
        }

        private SnapshotMessage Snapshot() => new(_value.Generation, _value.Revision, _presentation);

        internal Task PublishAsync()
        {
            if (_disposed || !_ready)
            {
                return Task.CompletedTask;
            }

            var presentation = _field.BuildPresentation(_parameters);
            if (JsonElement.DeepEquals(_presentation, presentation))
            {
                return Task.CompletedTask;
            }

            _presentation = presentation;
            return _channel!.SendAsync(Snapshot()).AsTask();
        }

        public ValueTask SendAsync(ToScriptMessage message)
        {
            if (_disposed)
            {
                return ValueTask.CompletedTask;
            }

            if (message is ValueMessage { Directive: ValueDirective.Apply } value)
            {
                _currentValue = value.Value.GetString()!;
            }

            if (!_ready)
            {
                return ValueTask.CompletedTask;
            }

            return message is ValueMessage update
                ? SendValueAsync(_channel!, update)
                : _channel!.SendAsync(message);
        }

        private static async ValueTask SendValueAsync(JsControlChannel channel, ValueMessage value)
        {
            try
            {
                await channel.SendAsync(value);
            }
            catch (Exception error) when (error is not (JSDisconnectedException or OperationCanceledException))
            {
                throw new JSException("The MdOtpField value update failed.");
            }
        }

        public async ValueTask<ToScriptMessage?> HandleAsync(ToDotNetMessage message)
        {
            ToScriptMessage? reply = null;
            await _field.InvokeAsync(async () =>
            {
                if (_disposed || (!_ready && message is not DiagnosticMessage))
                {
                    return;
                }

                switch (message)
                {
                    case MethodResultMessage result:
                        _field._methods.Receive(result);
                        break;
                    case SubmitRequestedMessage submit:
                        _submit.Request(submit);
                        break;
                    case SubmitAbandonedMessage abandoned:
                        _submit.Abandon(abandoned.FormKey);
                        break;
                    case NonEditMessage { Source: NonEditSource.FormReset or NonEditSource.StateRestore } nonEdit
                        when nonEdit.Value.ValueKind == JsonValueKind.String:
                        reply = _value.ReconcileCommitted();
                        break;
                    default:
                        reply = await _handler.HandleAsync(message);
                        break;
                }
            });
            return reply;
        }

        public async ValueTask DisposeAsync()
        {
            if (_disposed)
            {
                return;
            }

            _disposed = true;
            _submit.Cancel();
            _field._methods.Close();
            if (_channel is { } channel)
            {
                await channel.DisposeAsync();
            }
        }
    }
}
