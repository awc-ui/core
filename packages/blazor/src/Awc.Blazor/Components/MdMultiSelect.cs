using System.Linq.Expressions;
using System.Text.Json;
using System.Text.Json.Serialization;
using Awc.Blazor.Internal.Binding;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Forms;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;

namespace Awc.Blazor.Components;

/// <remarks>
/// Support is limited to Interactive Server.
/// Value is an ordered array of unique, nonempty option values. An omitted value is empty;
/// explicit null is rejected. Parameter and callback arrays are copied at the binding boundary.
/// </remarks>
public sealed partial class MdMultiSelect : IAsyncDisposable
{
    private readonly MultiSelectOptionCollector _options;
    private Expression<Func<string[]>>? _standaloneExpression;
    private SelectionBinding? _binding;
    private BindingParameters? _baseline;
    private Task? _bindingDisposal;
    private string? _attachId;
    private bool _retryAfterRender;
    private bool _publishQueued;
    private bool _disposed;
    private string[] _selection = [];

    /// <summary>Creates a multi-select with its own option registrations.</summary>
    public MdMultiSelect()
    {
        Value = [];
        _options = new(OptionsChanged);
    }

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>Direct MdSelectOption declarations in display order.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <summary>An optional ARIA role for the Core host. Core owns the trigger and listbox roles.</summary>
    [Parameter] public string? Role { get; set; }

    internal override Expression<Func<string[]>> DefaultValueExpression => _standaloneExpression ??= () => Value!;

    internal override string? InteractiveAttachId =>
        ControlIdentity.Interactive ? _attachId ??= Guid.NewGuid().ToString("N") : null;

    internal override RenderFragment? ComponentRegistrations => ControlIdentity.Interactive || _catalogRegistrationPass is not null
        ? _options.RenderOptions(ChildContent, () => _catalogRegistrationPass?.TrySetResult())
        : null;

    /// <summary>Resets selection authoritatively, even when the supplied value is unchanged.</summary>
    public Task ResetAsync(string[] value)
    {
        ArgumentNullException.ThrowIfNull(value);
        var selection = Copy(value);
        ValidateKeys(selection, nameof(value));
        return InvokeAsync(() =>
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            return (_binding ?? throw new InvalidOperationException("Reset requires an interactive MdMultiSelect."))
                .ResetAsync(selection);
        });
    }

    /// <inheritdoc />
    public override Task SetParametersAsync(ParameterView parameters)
    {
        if (parameters.TryGetValue<string[]>(nameof(Value), out var value))
        {
            ArgumentNullException.ThrowIfNull(value, nameof(Value));
            if (!_selection.AsSpan().SequenceEqual(value))
            {
                ValidateKeys(value, nameof(Value));
            }
        }

        return base.SetParametersAsync(parameters);
    }

    /// <inheritdoc />
    protected override Task OnParametersSetAsync()
    {
        if (_disposed || !ControlIdentity.Interactive)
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
        if (_disposed || !ControlIdentity.Interactive)
        {
            return;
        }

        if (_binding is { } existing)
        {
            await existing.PublishAsync();
            if (_retryAfterRender)
            {
                _retryAfterRender = false;
                if (await existing.OpenAsync() == ControlConnectResult.Duplicate)
                {
                    await existing.DisposeAsync();
                }
            }

            return;
        }

        if (firstRender && _baseline is { } baseline && Services.GetService<AwcLibraryModule>() is { } library)
        {
            var binding = new SelectionBinding(this, baseline, library);
            _binding = binding;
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

    private void OptionsChanged()
    {
        CatalogChanged();
        if (_disposed || _binding is null || _publishQueued)
        {
            return;
        }

        _publishQueued = true;
        _ = InvokeAsync(async () =>
        {
            await Task.Yield(); // Let the collector and renderer finish the child batch.
            _publishQueued = false;
            try
            {
                if (!_disposed && _binding is { } binding)
                {
                    await binding.PublishAsync();
                }
            }
            catch (Exception exception)
            {
                await DispatchExceptionAsync(exception);
            }
        });
    }

    private BindingParameters ReadParameters()
    {
        var expression = ReferenceEquals(ValueExpression, DefaultValueExpression) ? null : ValueExpression;
        return new(BindingKeys.From(expression, ControlIdentity.Id.ToString("N"), nameof(Value)),
            ReadSelection(), ValueChanged, EditContext, FieldIdentifier.Create(ValueExpression!));
    }

    private string[] ReadSelection()
    {
        if (!_selection.AsSpan().SequenceEqual(Value.AsSpan()))
        {
            _selection = Copy(Value);
        }

        return _selection;
    }

    private IReadOnlyList<MultiSelectOptionData> CollectOptions()
    {
        var options = _options.DeclaredChildren;
        var keys = new HashSet<string>(StringComparer.Ordinal);
        foreach (var entry in options)
        {
            var option = entry.Option;
            if (!TryAddKey(keys, option.Value))
            {
                throw new InvalidOperationException("Each MdSelectOption in MdMultiSelect must have a nonempty, well-formed, unique Value.");
            }

            if (option.Key is not null && !string.Equals(option.Key, option.Value, StringComparison.Ordinal))
            {
                throw new InvalidOperationException("MdSelectOption.Key in MdMultiSelect must equal Value when specified.");
            }

            if (string.IsNullOrWhiteSpace(option.Label))
            {
                throw new InvalidOperationException("Each MdSelectOption in MdMultiSelect must have a Label.");
            }
        }

        return options;
    }

    private static string? GetSelectionValidationMessage(string[] value,
        IReadOnlyList<MultiSelectOptionData> options, bool disabled, bool required)
    {
        if (disabled) return null;
        if (value.Any(key => !options.Any(entry => entry.Option.Value == key)))
            return "One or more selected options are no longer available.";
        return required && value.Length == 0 ? "Please select at least one option." : null;
    }

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) => json.WriteString(name, value);

    private JsonElement BuildPresentation(BindingParameters parameters, string? validation)
    {
        IReadOnlyDictionary<string, object>? attributes = AdditionalAttributes;
        var fieldClass = parameters.Form?.FieldCssClass(parameters.Field);
        if (!string.IsNullOrEmpty(Role) || !string.IsNullOrEmpty(fieldClass))
        {
            var merged = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
            if (attributes is not null)
            {
                foreach (var (name, value) in attributes)
                {
                    merged[name] = value;
                }
            }

            if (!string.IsNullOrEmpty(fieldClass))
            {
                merged["class"] = merged.TryGetValue("class", out var existing) && existing is string { Length: > 0 } cssClass
                    ? $"{cssClass} {fieldClass}"
                    : fieldClass;
            }

            if (!string.IsNullOrEmpty(Role))
            {
                merged["role"] = Role;
            }

            attributes = merged;
        }

        var error = parameters.Form?.GetValidationMessages(parameters.Field).FirstOrDefault() ?? validation;
        return SnapshotActionChannel.CreatePresentation(attributes, false, null,
            json => WritePresentationProperties(json, Error || error is not null, error ?? ErrorText),
            WritePresentationSlots);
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
            _baseline = null;
            _bindingDisposal = _binding?.DisposeAsync().AsTask();
        }

        base.Dispose(disposing);
    }

    /// <inheritdoc />
    public ValueTask DisposeAsync()
    {
        ((IDisposable)this).Dispose();
        return _bindingDisposal is { } pending ? new(pending) : ValueTask.CompletedTask;
    }

    private void SetSelection(string[] value)
    {
        _selection = value;
        Value = Copy(value);
    }

    private static string[] Copy(string[]? value) => value is { Length: > 0 } ? (string[])value.Clone() : [];

    private static void ValidateKeys(string[] value, string parameterName)
    {
        var keys = new HashSet<string>(StringComparer.Ordinal);
        foreach (var key in value)
        {
            if (!TryAddKey(keys, key))
            {
                throw new ArgumentException("Selection must contain unique, nonempty, well-formed keys.", parameterName);
            }
        }
    }

    private static bool TryAddKey(HashSet<string> keys, string? key) =>
        !string.IsNullOrEmpty(key) && ProtocolValidator.IsWellFormed(key) && keys.Add(key);

    private readonly record struct BindingParameters(BindingKey Key, string[] Value,
        EventCallback<string[]> Callback, EditContext? Form, FieldIdentifier Field);

    private sealed class SelectionBinding : IControlChannel, IControlChannelHandler, IBoundValueDelivery, IAsyncDisposable
    {
        private readonly MdMultiSelect _field;
        private readonly AwcLibraryModule _library;
        private readonly BoundValueDelivery<string[]> _value;
        private readonly ControlMessageHandler _handler;
        private readonly SubmitBindingGate _submit;
        private readonly ValueMessage _baselineValue;
        private BindingParameters _parameters;
        private IReadOnlyList<MultiSelectOptionData> _options = [];
        private ValidationMessageStore? _validation;
        private EditContext? _validationForm;
        private FieldIdentifier _validationField;
        private string? _validationMessage;
        private ChildEntry[] _children = [];
        private JsonElement _presentation;
        private ValueMessage? _pendingValue;
        private JsControlChannel? _channel;
        private bool _ready;
        private bool _disposed;

        internal SelectionBinding(MdMultiSelect field, BindingParameters baseline, AwcLibraryModule library)
        {
            _field = field;
            _library = library;
            _parameters = baseline;
            _value = new(this, SelectionConverter.Instance, baseline.Key, baseline.Value, Deliver, SelectionComparer.Instance);
            _submit = new(field.Services, () => (_value.Generation, _value.Revision, _parameters.Form),
                SendAsync, () => _disposed, field.DispatchExceptionAsync);
            _handler = new(field.Diagnostics, field.DispatchExceptionAsync, this);
            _baselineValue = new(0, 0, SelectionConverter.Instance.Write(baseline.Value), ValueDirective.Apply);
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
                // Early JS owns asset failure presentation and recovery.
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

                var initial = Snapshot();
                await channel.SendAsync(initial);
                if (_disposed)
                {
                    return null;
                }

                var apply = channel.SendAsync(_pendingValue ?? _baselineValue).AsTask();
                _pendingValue = null;
                _ready = true;
                var latest = Snapshot();
                var refresh = initial == latest ? Task.CompletedTask : channel.SendAsync(latest).AsTask();
                await Task.WhenAll(apply, refresh);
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
            return _value.ReceiveAsync(parameters.Key, parameters.Value, Deliver);
        }

        internal async Task ResetAsync(string[] value)
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            var parameters = _parameters;
            _field.SetSelection(value);
            _parameters = parameters with { Value = value };
            var apply = _value.ResetAsync(value).AsTask();
            var changed = SelectionComparer.Instance.Equals(parameters.Value, value)
                ? Task.CompletedTask
                : DeliverModel(parameters, value, notifyField: false);
            UpdateValidation(_options);
            await Task.WhenAll(apply, changed);
        }

        private Task Deliver(string[] value)
        {
            var parameters = _parameters;
            var changed = !SelectionComparer.Instance.Equals(_field.Value, value);
            _field.SetSelection(value);
            _parameters = parameters with { Value = value };
            return changed ? DeliverModel(parameters, value, notifyField: true) : Task.CompletedTask;
        }

        private Task DeliverModel(BindingParameters parameters, string[] value, bool notifyField)
        {
            Task callback;
            try
            {
                callback = parameters.Callback.InvokeAsync(Copy(value));
            }
            catch (Exception exception)
            {
                callback = Task.FromException(exception);
            }

            if (notifyField)
            {
                UpdateValidation(_options);
                parameters.Form?.NotifyFieldChanged(parameters.Field);
            }

            _field.StateHasChanged();
            return callback;
        }

        EditDelivery? IBoundValueDelivery.Admit(EditMessage edit)
        {
            var delivery = _value.Admit(edit);
            if (delivery?.Reply.Kind == OutcomeKind.Accepted)
            {
                _submit.Accept(new(edit.BindingGeneration, edit.BaseRevision, edit.Sequence));
            }

            return delivery;
        }

        private SnapshotMessage Snapshot() => new(_value.Generation, _value.Revision, _presentation, _children);

        internal Task PublishAsync()
        {
            if (_disposed)
            {
                return Task.CompletedTask;
            }

            var options = _field.CollectOptions();
            UpdateValidation(options);
            var presentation = _field.BuildPresentation(_parameters, _validationMessage);
            var childrenChanged = !_options.SequenceEqual(options);
            if (!childrenChanged && _presentation.ValueKind != JsonValueKind.Undefined &&
                JsonElement.DeepEquals(_presentation, presentation))
            {
                return Task.CompletedTask;
            }

            if (childrenChanged)
            {
                _options = options;
                _children = options.Select(option => option.ToSnapshotChild()).ToArray();
            }

            _presentation = presentation;
            return _ready ? SendAsync(Snapshot()).AsTask() : Task.CompletedTask;
        }

        private void UpdateValidation(IReadOnlyList<MultiSelectOptionData> options)
        {
            var message = GetSelectionValidationMessage(_parameters.Value, options, _field.Disabled, _field.Required);

            var (form, field) = (_parameters.Form, _parameters.Field);
            if (ReferenceEquals(form, _validationForm) && field.Equals(_validationField) && message == _validationMessage)
            {
                return;
            }

            var previousForm = _validationForm;
            ClearValidation();
            _validationForm = form;
            _validationField = field;
            _validationMessage = message;
            if (form is not null && message is not null)
            {
                _validation = new(form);
                _validation.Add(field, message);
            }

            if (!ReferenceEquals(previousForm, form))
            {
                previousForm?.NotifyValidationStateChanged();
            }

            form?.NotifyValidationStateChanged();
        }

        private void ClearValidation()
        {
            _validation?.Clear(_validationField);
            _validation = null;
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
                if (_disposed || (!_ready && message is not DiagnosticMessage))
                {
                    return;
                }

                switch (message)
                {
                    case SubmitRequestedMessage submit:
                        _submit.Request(submit);
                        break;
                    case SubmitAbandonedMessage abandoned:
                        _submit.Abandon(abandoned.FormKey);
                        break;
                    case NonEditMessage { Source: NonEditSource.FormReset or NonEditSource.StateRestore }:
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
            if (_validation is not null)
            {
                ClearValidation();
                _validationForm?.NotifyValidationStateChanged();
            }
            _pendingValue = null;
            if (_channel is { } channel)
            {
                await channel.DisposeAsync();
            }
        }
    }

    private sealed class SelectionConverter : WireValueConverter<string[]>
    {
        internal static SelectionConverter Instance { get; } = new();

        public override bool TryRead(JsonElement value, out string[] result)
        {
            result = [];
            if (value.ValueKind != JsonValueKind.Array)
            {
                return false;
            }

            var keys = new HashSet<string>(StringComparer.Ordinal);
            var selection = new string[value.GetArrayLength()];
            var index = 0;
            foreach (var item in value.EnumerateArray())
            {
                if (item.ValueKind != JsonValueKind.String || item.GetString() is not { } key || !TryAddKey(keys, key))
                {
                    return false;
                }

                selection[index++] = key;
            }

            result = selection;
            return true;
        }

        public override JsonElement Write(string[] value) =>
            JsonSerializer.SerializeToElement(value, MultiSelectSelectionJsonContext.Default.StringArray);
    }

    private sealed class SelectionComparer : IEqualityComparer<string[]>
    {
        internal static SelectionComparer Instance { get; } = new();

        public bool Equals(string[]? left, string[]? right) => left.AsSpan().SequenceEqual(right.AsSpan());

        public int GetHashCode(string[] value)
        {
            var hash = new HashCode();
            foreach (var key in value)
            {
                hash.Add(key, StringComparer.Ordinal);
            }

            return hash.ToHashCode();
        }
    }
}

[JsonSerializable(typeof(string[]))]
internal sealed partial class MultiSelectSelectionJsonContext : JsonSerializerContext;
