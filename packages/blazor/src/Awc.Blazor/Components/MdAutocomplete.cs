using System.Buffers;
using System.Globalization;
using System.Linq.Expressions;
using System.Text.Json;
using Awc.Blazor.Internal.Binding;
using Awc.Blazor.Internal.Components;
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

public sealed partial class MdAutocomplete : IAsyncDisposable
{
    private static readonly JsonElement NoMethodArgs = MethodArguments(null);
    private TaskCompletionSource<AutocompleteBinding?>? _methodBinding;
    private Expression<Func<string>>? _standaloneExpression;
    private AutocompleteBinding? _binding;
    private AutocompleteParameters? _baseline;
    private Task? _bindingDisposal;
    private string? _attachId;
    private bool _retryAfterRender;
    private int _reportedDuplicateKeys;
    private bool _disposed;
    private string? _validationMessage;
    private EditContext? _validationForm;
    private FieldIdentifier _validationField;
    private ValidationMessageStore? _validation;

    private string? _customValidationMessage;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>The ordered suggestions for the single-selection control.</summary>
    [Parameter] public IReadOnlyList<MdSelectOptionData<string>> Options { get; set; } = [];

    internal override Expression<Func<string>> DefaultValueExpression => _standaloneExpression ??= () => Value!;

    internal override string? InteractiveAttachId =>
        IsInteractiveServer && ControlIdentity.Interactive ? _attachId ??= Guid.NewGuid().ToString("N") : null;

    private bool IsInteractiveServer => RendererInfo.IsInteractive && RendererInfo.Name == "Server";

    private IReadOnlyList<KeyedChild<SelectOptionData>> CollectOptions()
    {
        var (options, duplicates) = OrderedChildKeys.Resolve(
            Options?.Select(option => option.ToCoreOption()).ToArray() ?? [],
            option => string.IsNullOrEmpty(option.Key) ? option.Value : option.Key);
        if (duplicates > 0 && duplicates != _reportedDuplicateKeys)
        {
            Diagnostics.AutocompleteDuplicateOptionKeys(duplicates);
        }

        _reportedDuplicateKeys = duplicates;
        return options;
    }

    /// <inheritdoc />
    protected override Task OnParametersSetAsync()
    {
        Value ??= "";
        if (_disposed || !IsInteractiveServer)
        {
            return Task.CompletedTask;
        }

        var parameters = ReadParameters();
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
        if (_disposed || !IsInteractiveServer)
        {
            return;
        }

        if (_retryAfterRender && _binding is { } retry)
        {
            _retryAfterRender = false;
            await retry.PublishAsync();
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
            var binding = new AutocompleteBinding(this, baseline, library);
            _binding = binding;
            _methodBinding?.TrySetResult(binding);
            _baseline = null;
            await binding.ReceiveAsync(ReadParameters());
            await binding.PublishAsync();
            if (await binding.OpenAsync() == ControlConnectResult.Duplicate && !_disposed)
            {
                ControlIdentity = IdentityAllocator.ReplaceRejected(ControlIdentity);
                await binding.ReceiveAsync(ReadParameters());
                _retryAfterRender = true;
                StateHasChanged();
            }
        }
    }

    private AutocompleteParameters ReadParameters()
    {
        var expression = ReferenceEquals(ValueExpression, DefaultValueExpression) ? null : ValueExpression;
        return new(BindingKeys.From(expression, ControlIdentity.Id.ToString("N"), nameof(Value)),
            Value ?? "", ValueChanged.InvokeAsync, EditContext, FieldIdentifier.Create(ValueExpression!));
    }

    private void UpdateValidation(AutocompleteParameters parameters)
    {
        var message = Disabled ? null : _customValidationMessage;
        if (!Disabled && message is null && Required && parameters.Value.Length == 0)
        {
            message = string.IsNullOrEmpty(ErrorText) ? ValueMissingLabel : ErrorText;
        }

        if (ReferenceEquals(_validationForm, parameters.Form) && _validationField.Equals(parameters.Field) &&
            string.Equals(_validationMessage, message, StringComparison.Ordinal))
        {
            return;
        }

        ClearValidation();
        _validationForm = parameters.Form;
        _validationField = parameters.Field;
        _validationMessage = message;
        if (message is not null && parameters.Form is { } form)
        {
            _validation = new(form);
            _validation.Add(parameters.Field, message);
            form.NotifyValidationStateChanged();
        }
    }

    private void ClearValidation()
    {
        if (_validation is { } store)
        {
            _validation = null;
            store.Clear(_validationField);
            _validationForm?.NotifyValidationStateChanged();
        }
    }

    private void SetSelectedValue(string value) => Value = value;

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) => json.WriteString(name, value);

    private JsonElement BuildPresentation(AutocompleteParameters parameters)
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
                    default: attributes[key] = text; break;
                }
            }
        }

        var fieldClass = parameters.Form?.FieldCssClass(parameters.Field);
        var classes = string.Join(" ", new[] { cssClass, fieldClass }.Where(value => !string.IsNullOrEmpty(value)));
        var error = parameters.Form?.GetValidationMessages(parameters.Field).FirstOrDefault();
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
            WritePresentationProperties(json, Error || error is not null, error ?? ErrorText);
            json.WriteString("name", name ?? (MemberIdentityPath.Read(ValueExpression) is not null ? NameAttributeValue : ""));
            json.WriteEndObject();
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return document.RootElement.Clone();
    }

    private Task DispatchCommand(CommandMessage command) => command.ChildKey is not null ? Task.CompletedTask : command.Name switch
    {
        "mdOpen" => OnMdOpen.InvokeAsync(new MdAutocompleteOpenEventArgs()),
        "mdClose" => OnMdClose.InvokeAsync(new MdAutocompleteCloseEventArgs()),
        "mdClear" => OnMdClear.InvokeAsync(new MdAutocompleteClearEventArgs()),
        _ => Task.CompletedTask,
    };

    private Task DispatchNotification(NotificationMessage notification)
    {
        if (notification.ChildKey is not null || notification.Payload.ValueKind != JsonValueKind.Object ||
            !notification.Payload.TryGetProperty("detail", out var detail))
        {
            return Task.CompletedTask;
        }

        return notification.Name switch
        {
            "mdInput" when detail.ValueKind == JsonValueKind.String => OnMdInput.InvokeAsync(new() { Value = detail.GetString()! }),
            "mdValidityChange" => DispatchValidity(detail),
            _ => Task.CompletedTask,
        };
    }

    private Task DispatchValidity(JsonElement detail)
    {
        if (detail.ValueKind != JsonValueKind.Object ||
            !detail.TryGetProperty("valid", out var valid) || valid.ValueKind is not (JsonValueKind.True or JsonValueKind.False) ||
            !detail.TryGetProperty("validationMessage", out var message) || message.ValueKind != JsonValueKind.String ||
            !detail.TryGetProperty("flags", out var flags) || flags.ValueKind != JsonValueKind.Object)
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

        var validity = new MdAutocompleteValidityChangeEventArgs
        {
            Valid = valid.GetBoolean(),
            ValidationMessage = message.GetString()!,
            Flags = values,
        };
        var customMessage = !validity.Valid && values.GetValueOrDefault("customError") ? validity.ValidationMessage : null;
        if (_customValidationMessage != customMessage)
        {
            _customValidationMessage = customMessage;
            _binding?.UpdateValidation();
            StateHasChanged();
        }

        return OnMdValidityChange.InvokeAsync(validity);
    }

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
            _methodBinding?.TrySetResult(null);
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

    /// <summary>Resets selection authoritatively, including when the supplied value is unchanged.</summary>
    /// <remarks>Pass an empty string to clear the selection.</remarks>
    public Task ResetAsync(string value) => InvokeAsync(() =>
    {
        ArgumentNullException.ThrowIfNull(value);
        ObjectDisposedException.ThrowIf(_disposed, this);
        return (_binding ?? throw new InvalidOperationException("Reset requires MdAutocomplete in Interactive Server mode."))
            .ResetAsync(value);
    });

    private static JsonElement MethodArguments(string? message) => ControlMethodExchange.Arguments(message);

    private async Task CallVoidMethodAsync(string name, JsonElement args, CancellationToken cancellationToken)
    {
        if ((await CallMethodAsync(name, args, cancellationToken)).ValueKind != JsonValueKind.Null)
        {
            throw new JSException($"Core returned an invalid result for '{name}'.");
        }
    }

    private async Task<bool> CallBooleanMethodAsync(string name, CancellationToken cancellationToken)
    {
        var result = await CallMethodAsync(name, NoMethodArgs, cancellationToken);
        return result.ValueKind is JsonValueKind.True or JsonValueKind.False
            ? result.GetBoolean()
            : throw new JSException($"Core returned an invalid result for '{name}'.");
    }

    private async Task<JsonElement> CallMethodAsync(string name, JsonElement args, CancellationToken cancellationToken)
    {
        JsonElement result = default;
        await InvokeAsync(async () =>
        {
            cancellationToken.ThrowIfCancellationRequested();
            ObjectDisposedException.ThrowIf(_disposed, this);
            if (!IsInteractiveServer)
            {
                throw new InvalidOperationException("Core methods require MdAutocomplete in Interactive Server mode.");
            }

            var ceiling = Services.GetService<IOptions<AwcBlazorOptions>>()?.Value.AssetFailureCeiling
                ?? new AwcBlazorOptions().AssetFailureCeiling;
            var transportGuard = ceiling + TimeSpan.FromSeconds(5);
            ControlMethodExchange methods;
            JsControlChannel channel;
            using (var activation = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken))
            {
                activation.CancelAfter(transportGuard);
                try
                {
                    var binding = _binding ?? await (_methodBinding ??= new(TaskCreationOptions.RunContinuationsAsynchronously))
                        .Task.WaitAsync(activation.Token);
                    methods = binding?.Methods ?? throw new ObjectDisposedException(nameof(MdAutocomplete));
                    channel = await methods.GetChannelAsync(activation.Token);
                }
                catch (OperationCanceledException) when (activation.IsCancellationRequested && !cancellationToken.IsCancellationRequested)
                {
                    throw new TimeoutException("The MdAutocomplete connection did not complete its initial sends.");
                }
            }

            result = await methods.CallAsync(channel, name, args, transportGuard, cancellationToken);
        });
        return result;
    }

    private readonly record struct AutocompleteParameters(
        BindingKey Key, string Value, Func<string, Task> Deliver, EditContext? Form, FieldIdentifier Field);

    private sealed class AutocompleteBinding : IControlChannel, IControlChannelHandler, IBoundValueDelivery, IAsyncDisposable
    {
        private readonly MdAutocomplete _field;
        private readonly AwcLibraryModule _library;
        private readonly BoundValueDelivery<string> _value;
        private readonly ControlMessageHandler _handler;
        private readonly ValueMessage _baselineValue;
        private readonly SubmitBindingGate _submit;
        private AutocompleteParameters _parameters;
        private IReadOnlyList<KeyedChild<SelectOptionData>>? _lastOptions;
        private JsonElement _lastPresentation;
        private ValueMessage? _pendingValue;
        private JsControlChannel? _channel;
        private bool _ready;
        private bool _disposed;

        internal ControlMethodExchange Methods { get; } = new(nameof(MdAutocomplete));

        internal AutocompleteBinding(MdAutocomplete field, AutocompleteParameters baseline, AwcLibraryModule library)
        {
            _field = field;
            _library = library;
            _parameters = baseline;
            _value = new(this, MdValueConverter<string>.Instance, baseline.Key, baseline.Value, value => Deliver(value, baseline));
            _submit = new(field.Services, () => (_value.Generation, _value.Revision, _parameters.Form),
                SendAsync, () => _disposed, field.DispatchExceptionAsync);
            _handler = new(field.Diagnostics, field.DispatchExceptionAsync, this, field.DispatchCommand, field.DispatchNotification);
            _baselineValue = new(0, 0, MdValueConverter<string>.Instance.Write(baseline.Value), ValueDirective.Apply);
        }

        internal async Task<ControlConnectResult?> OpenAsync()
        {
            IJSObjectReference module;
            try
            {
                module = await _library.GetAsync();
            }
            catch (Exception e) when (e is JSException or JSDisconnectedException or TaskCanceledException)
            {
                // The initializer renders the active failure and reload state.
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

                await channel.SendAsync(Snapshot());
                if (_disposed)
                {
                    return null;
                }

                var value = channel.SendAsync(_pendingValue ?? _baselineValue).AsTask();
                _pendingValue = null;
                _ready = true;
                await value;
                await PublishAsync(force: true);
                if (!_disposed)
                {
                    Methods.Activate(channel);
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

        internal async ValueTask ReceiveAsync(AutocompleteParameters parameters)
        {
            if (_disposed)
            {
                return;
            }

            _parameters = parameters;
            await _value.ReceiveAsync(parameters.Key, parameters.Value, value => Deliver(value, parameters));
        }

        internal async Task ResetAsync(string value)
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            var previous = _parameters;
            _field.SetSelectedValue(value);
            _parameters = previous with { Value = value };
            var applied = _value.ResetAsync(value).AsTask();
            var change = previous.Value == value
                ? Task.CompletedTask
                : previous.Deliver(value);
            await PublishAsync();
            await Task.WhenAll(applied, change);
        }

        private Task Deliver(string value, AutocompleteParameters parameters)
        {
            var changed = _field.Value != value;
            _field.SetSelectedValue(value);
            _parameters = parameters with { Value = value };
            var model = Task.CompletedTask;
            if (changed)
            {
                try
                {
                    model = parameters.Deliver(value);
                }
                catch (Exception error)
                {
                    model = Task.FromException(error);
                }

                UpdateValidation();
                parameters.Form?.NotifyFieldChanged(parameters.Field);
                _field.StateHasChanged();
            }

            Task callback;
            try
            {
                callback = _field.OnMdChange.InvokeAsync(new() { Value = value });
            }
            catch (Exception error)
            {
                callback = Task.FromException(error);
            }

            return Task.WhenAll(model, callback);
        }

        EditDelivery? IBoundValueDelivery.Admit(EditMessage edit)
        {
            if (edit.Value.ValueKind != JsonValueKind.String)
            {
                return new(new OutcomeMessage(edit.Sequence, OutcomeKind.Rejected), Task.CompletedTask);
            }

            var delivery = _value.Admit(edit);
            if (delivery?.Reply.Kind == OutcomeKind.Accepted)
            {
                _submit.Accept(new(edit.BindingGeneration, edit.BaseRevision, edit.Sequence));
            }

            return delivery;
        }

        private SnapshotMessage Snapshot() =>
            new(_value.Generation, _value.Revision, _lastPresentation,
                [.. _lastOptions!.Select(option => new ChildEntry(option.Key, option.Data.WriteSnapshotData()))]);

        internal void UpdateValidation() => _field.UpdateValidation(_parameters);

        internal Task PublishAsync(bool force = false)
        {
            if (_disposed)
            {
                return Task.CompletedTask;
            }

            var options = _field.CollectOptions();
            UpdateValidation();
            var presentation = _field.BuildPresentation(_parameters);
            if (!force && _lastOptions is { } last && last.SequenceEqual(options) &&
                JsonElement.DeepEquals(_lastPresentation, presentation))
            {
                return Task.CompletedTask;
            }

            _lastOptions = options;
            _lastPresentation = presentation;
            return _ready ? _channel!.SendAsync(Snapshot()).AsTask() : Task.CompletedTask;
        }

        public ValueTask SendAsync(ToScriptMessage message)
        {
            if (_disposed)
            {
                return ValueTask.CompletedTask;
            }

            if (!_ready && message is ValueMessage { Directive: ValueDirective.Apply } value)
            {
                _pendingValue = value;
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
                    if (message is MethodResultMessage result)
                    {
                        Methods.Receive(result);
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
                        && nonEdit.Value.ValueKind == JsonValueKind.String)
                    {
                        reply = _value.ReconcileCommitted();
                    }
                    else
                    {
                        reply = await _handler.HandleAsync(message);
                    }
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
            Methods.Close();
            _pendingValue = null;
            if (_channel is { } channel)
            {
                await channel.DisposeAsync();
            }
        }
    }
}
