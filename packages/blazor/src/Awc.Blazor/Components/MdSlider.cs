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

public sealed partial class MdSlider<TValue> : IAsyncDisposable
{
    private static readonly WireValueConverter<TValue> Converter = MdValueConverter<TValue>.Numeric;

    private Expression<Func<TValue>>? _standaloneExpression;
    private SliderBinding? _binding;
    private BindingParameters? _baseline;
    private Task? _bindingDisposal;
    private ValidationMessageStore? _validation;
    private EditContext? _validationForm;
    private FieldIdentifier _validationField;
    private string? _attachId;
    private bool _retryAfterRender;
    private bool _disposed;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    internal override Expression<Func<TValue>> DefaultValueExpression => _standaloneExpression ??= () => Value!;

    internal override string? InteractiveAttachId =>
        IsInteractiveServer && ControlIdentity.Interactive ? _attachId ??= Guid.NewGuid().ToString("N") : null;

    private bool IsInteractiveServer => RendererInfo.IsInteractive && RendererInfo.Name == "Server";

    /// <inheritdoc />
    protected override Task OnParametersSetAsync()
    {
        if (_disposed || !RendererInfo.IsInteractive)
        {
            return Task.CompletedTask;
        }

        if (!IsInteractiveServer)
        {
            throw new InvalidOperationException("MdSlider requires Interactive Server.");
        }

        PrepareCatalogParameters();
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
            var binding = new SliderBinding(this, baseline, library);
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

    /// <summary>Sets the slider authoritatively and cancels any in-progress pointer gesture.</summary>
    /// <remarks>Null displays at the nearest valid step to the midpoint and is omitted from native FormData.</remarks>
    public Task ResetAsync(TValue value) => InvokeAsync(() =>
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        var binding = _binding ?? throw new InvalidOperationException("Reset requires an interactive MdSlider.");
        CheckAuthoritativeValue(value);
        return binding.ResetAsync(value);
    });

    private void PrepareCatalogParameters()
    {
        CheckConfiguration();
        CheckAuthoritativeValue(Value!);
    }

    private BindingParameters ReadParameters()
    {
        var expression = ReferenceEquals(ValueExpression, DefaultValueExpression) ? null : ValueExpression;
        return new(BindingKeys.From(expression, ControlIdentity.Id.ToString("N"), nameof(Value)),
            Value!, ValueChanged.InvokeAsync, EditContext, FieldIdentifier.Create(ValueExpression!),
            expression is not null && MemberIdentityPath.Read(expression) is not null ? NameAttributeValue : "");
    }

    private void CheckConfiguration()
    {
        if (!double.IsFinite(Min))
        {
            throw new ArgumentOutOfRangeException(nameof(Min), "Min must be finite.");
        }

        if (Max < Min || !double.IsFinite(Max - Min))
        {
            throw new ArgumentOutOfRangeException(nameof(Max), "Max must be at least Min and the span must be finite.");
        }

        if (!double.IsFinite(Step) || Step <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(Step), "Step must be finite and positive.");
        }
    }

    private bool IsInBounds(double value) => double.IsFinite(value) && value >= Min && value <= Max;

    private bool IsOnStepGrid(double value)
    {
        if (!IsInBounds(value))
        {
            return false;
        }

        var steps = (value - Min) / Step;
        var index = Math.Round(steps);
        if (!double.IsFinite(index))
        {
            return false;
        }

        // Permit the binary rounding error from reconstructing a decimal step.
        var offset = index * Step;
        var projected = Min + offset;
        if (!double.IsFinite(projected))
        {
            return false;
        }

        static double Unit(double input)
        {
            var magnitude = Math.Abs(input);
            return magnitude == double.MaxValue
                ? magnitude - Math.BitDecrement(magnitude)
                : Math.BitIncrement(magnitude) - magnitude;
        }

        return Math.Abs(projected - value) <= 8 * Math.Max(Unit(value), Math.Max(Unit(Min), Unit(offset)));
    }

    private void CheckAuthoritativeValue(TValue value)
    {
        var wire = Converter.Write(value);
        if (wire.ValueKind == JsonValueKind.Number && !IsOnStepGrid(wire.GetDouble()))
        {
            throw new ArgumentOutOfRangeException(nameof(value), "The slider value must align with Step between Min and Max.");
        }
    }

    private void SetParseError(BindingParameters parameters)
    {
        if (!ReferenceEquals(_validationForm, parameters.Form) || !_validationField.Equals(parameters.Field))
        {
            ClearValidation();
            _validationForm = parameters.Form;
            _validationField = parameters.Field;
        }

        if (parameters.Form is { } form)
        {
            _validation ??= new(form);
            _validation.Clear(parameters.Field);
            _validation.Add(parameters.Field, $"The {DisplayName ?? parameters.Field.FieldName} field is not valid.");
            form.NotifyFieldChanged(parameters.Field);
            form.NotifyValidationStateChanged();
        }

        StateHasChanged();
    }

    private void ClearValidation()
    {
        if (_validation is { } store)
        {
            store.Clear(_validationField);
            _validation = null;
            _validationForm?.NotifyValidationStateChanged();
        }

        _validationForm = null;
    }

    private void SetValue(TValue value) => Value = value;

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
                    // These Core attributes would bypass the one-thumb binding.
                    case "value":
                    case "range":
                    case "controlled":
                    case "name-start":
                    case "name-end":
                    case "value-start":
                    case "value-end":
                    case "value-start-text":
                    case "value-end-text":
                    case "label-start":
                    case "label-end": break;
                    default: attributes[key] = text; break;
                }
            }
        }

        var fieldClass = parameters.Form?.FieldCssClass(parameters.Field);
        var classes = string.Join(" ", new[] { cssClass, fieldClass }.Where(value => !string.IsNullOrEmpty(value)));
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
            WritePresentationProperties(json, false, "");
            json.WriteString("name", name ?? parameters.Name);
            json.WriteEndObject();
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return document.RootElement.Clone();
    }

    private Task DispatchNotification(NotificationMessage notification)
    {
        if (Disabled || notification.ChildKey is not null || notification.Name != "mdInput" ||
            notification.Payload.ValueKind != JsonValueKind.Object ||
            !notification.Payload.TryGetProperty("detail", out var detail) ||
            detail.ValueKind != JsonValueKind.Object ||
            !detail.TryGetProperty("value", out var number) ||
            number.ValueKind != JsonValueKind.Number ||
            !number.TryGetDouble(out var value) || !IsInBounds(value))
        {
            return Task.CompletedTask;
        }

        return OnMdInput.InvokeAsync(new() { Value = value });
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
        BindingKey Key, TValue Value, Func<TValue, Task> Deliver, EditContext? Form, FieldIdentifier Field, string Name);

    private sealed class SliderBinding : IControlChannel, IControlChannelHandler, IBoundValueDelivery, IAsyncDisposable
    {
        private readonly MdSlider<TValue> _field;
        private readonly AwcLibraryModule _library;
        private readonly BoundValueDelivery<TValue> _value;
        private readonly ControlMessageHandler _handler;
        private readonly SubmitBindingGate _submit;
        private BindingParameters _parameters;
        private TValue _currentValue;
        private JsonElement _presentation;
        private JsControlChannel? _channel;
        private bool _ready;
        private long _lastEditSequence;
        private bool _disposed;

        internal SliderBinding(MdSlider<TValue> field, BindingParameters baseline, AwcLibraryModule library)
        {
            _field = field;
            _library = library;
            _parameters = baseline;
            _currentValue = baseline.Value;
            _value = new(this, Converter, baseline.Key, baseline.Value, Deliver);
            _submit = new(field.Services, () => (_value.Generation, _value.Revision, _parameters.Form),
                SendAsync, () => _disposed, field.DispatchExceptionAsync);
            _handler = new(field.Diagnostics, field.DispatchExceptionAsync, this, onNotification: field.DispatchNotification);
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

                var initialValue = channel.SendAsync(_value.ReconcileCommitted()).AsTask();
                _ready = true;
                await initialValue;
                await PublishAsync();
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

            if (_parameters.Key != parameters.Key)
            {
                _field.ClearValidation();
            }

            _parameters = parameters;
            return _value.ReceiveAsync(parameters.Key, parameters.Value, Deliver);
        }

        internal async Task ResetAsync(TValue value)
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            var changed = !EqualityComparer<TValue>.Default.Equals(_currentValue, value);
            var parameters = _parameters;
            _currentValue = value;
            _field.SetValue(value);
            _field.ClearValidation();
            var applied = _value.ResetAsync(value).AsTask();
            var change = changed ? InvokeValueChanged(parameters, value) : Task.CompletedTask;
            _field.StateHasChanged();
            await Task.WhenAll(applied, change);
        }

        private Task Deliver(TValue value)
        {
            var changed = !EqualityComparer<TValue>.Default.Equals(_currentValue, value);
            var parameters = _parameters;
            _field.ClearValidation();
            if (!changed)
            {
                return Task.CompletedTask;
            }

            _currentValue = value;
            _field.SetValue(value);
            var callback = InvokeValueChanged(parameters, value);
            parameters.Form?.NotifyFieldChanged(parameters.Field);
            _field.StateHasChanged();
            return callback;
        }

        private static async Task InvokeValueChanged(BindingParameters parameters, TValue value) =>
            await parameters.Deliver(value);

        EditDelivery? IBoundValueDelivery.Admit(EditMessage edit)
        {
            if (edit.BindingGeneration != _value.Generation || edit.BaseRevision != _value.Revision)
            {
                // Let the binding replay a failed authoritative send when the browser is behind.
                return _value.Admit(edit) ??
                    new EditDelivery(new OutcomeMessage(edit.Sequence, OutcomeKind.Superseded), Task.CompletedTask);
            }

            if (edit.Sequence <= _lastEditSequence || _field.Disabled)
            {
                return new(new OutcomeMessage(edit.Sequence, OutcomeKind.Superseded), Task.CompletedTask);
            }

            _lastEditSequence = edit.Sequence;
            // The slider adapter extracts the numeric value from Core's mdChange detail.
            if (edit.Value.ValueKind != JsonValueKind.Number || !Converter.TryRead(edit.Value, out _) ||
                !_field.IsOnStepGrid(edit.Value.GetDouble()))
            {
                _field.SetParseError(_parameters);
                return new(new OutcomeMessage(edit.Sequence, OutcomeKind.Rejected), Task.CompletedTask);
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

            if (message is ValueMessage { Directive: ValueDirective.Apply } value &&
                Converter.TryRead(value.Value, out var model))
            {
                _currentValue = model;
                _field.ClearValidation();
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
                    case NonEditMessage { Source: NonEditSource.FormReset or NonEditSource.StateRestore } nonEdit
                        when nonEdit.Value.ValueKind is JsonValueKind.Number or JsonValueKind.Null:
                        _field.ClearValidation();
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
            if (_channel is { } channel)
            {
                await channel.DisposeAsync();
            }
        }
    }
}
