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
using Awc.Blazor.Prerendering;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.JSInterop;

namespace Awc.Blazor.Components;

public sealed partial class MdSelect<TValue> : IAsyncDisposable
{
    private static readonly JsonElement NoMethodArgs = MethodArguments(null);
    private readonly SelectOptionCollector _options;
    private TaskCompletionSource<SelectBinding?>? _methodBinding;
    private Expression<Func<TValue>>? _standaloneExpression;
    private TaskCompletionSource? _prerenderPass;
    private SelectBinding? _binding;
    private SelectParameters? _baseline;
    private Task? _bindingDisposal;
    private string? _attachId;
    private bool _retryAfterRender;
    private bool _publishQueued;
    private bool _reportedBothSources;
    private int _reportedDuplicateKeys;
    private bool _disposed;
    private string? _parseMessage;
    private string? _validationMessage;
    private EditContext? _validationForm;
    private FieldIdentifier _validationField;
    private ValidationMessageStore? _validation;

    /// <summary>Creates a Select and its local option collector.</summary>
    public MdSelect()
    {
        _options = new(OptionsChanged);
    }

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>Declarative option registrations, using <see cref="MdSelectOption"/> children.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <summary>An ordered option collection. This takes precedence over declarative options.</summary>
    [Parameter] public IReadOnlyList<MdSelectOptionData<TValue>>? Options { get; set; }

    /// <summary>The validation text if the selected value has no matching option.</summary>
    [Parameter] public string UnavailableOptionMessage { get; set; } = "The selected option is unavailable.";

    internal override Expression<Func<TValue>> DefaultValueExpression => _standaloneExpression ??= () => Value!;

    internal override string? InteractiveAttachId =>
        ControlIdentity.Interactive ? _attachId ??= Guid.NewGuid().ToString("N") : null;

    internal override RenderFragment? ComponentRegistrations =>
        ChildContent is null && _prerenderPass is null && !RendererInfo.IsInteractive
            ? null : _options.RenderOptions(ChildContent, () => _prerenderPass?.TrySetResult());

    internal override Task PreparePrerenderAsync()
    {
        if (ChildContent is null || Options is not null)
        {
            return Task.CompletedTask;
        }

        _prerenderPass ??= new(TaskCreationOptions.RunContinuationsAsynchronously);
        return _prerenderPass.Task;
    }

    private partial string PrerenderValue() => MdValueConverter<TValue>.Format(Value);

    private partial IReadOnlyList<AwcPrerenderChild> PrerenderOptions() =>
        CollectOptions().ToPrerenderChildren(option => new MdSelectOptionPrerenderRequest
        {
            Value = option.Value,
            Label = option.Label,
            Disabled = option.Disabled,
            Icon = option.Icon,
            IconColor = option.IconColor,
            SupportingText = option.SupportingText,
        });

    private SelectOptionCollection CollectOptions()
    {
        var collected = _options.Resolve(Options?.Select(option => option.ToCoreOption()).ToArray());
        if (collected.BothSources && !_reportedBothSources)
        {
            Diagnostics.SelectBothOptionSources();
        }

        if (collected.DuplicateKeys > 0 && collected.DuplicateKeys != _reportedDuplicateKeys)
        {
            Diagnostics.SelectDuplicateOptionKeys(collected.DuplicateKeys);
        }

        if (_options.TakeIncompleteRegistrations() is > 0 and var incomplete)
        {
            Diagnostics.SelectIncompleteOptionPass(incomplete);
        }

        _reportedBothSources = collected.BothSources;
        _reportedDuplicateKeys = collected.DuplicateKeys;
        return collected;
    }

    private void OptionsChanged()
    {
        if (_disposed || !RendererInfo.IsInteractive || _binding is null || _publishQueued)
        {
            return;
        }

        _publishQueued = true;
        _ = InvokeAsync(async () =>
        {
            await Task.Yield(); // Allow the collector's render batch to finish.
            _publishQueued = false;
            if (!_disposed && _binding is { } binding)
            {
                await binding.PublishAsync();
            }
        });
    }

    /// <inheritdoc />
    protected override Task OnParametersSetAsync()
    {
        if (_disposed || !RendererInfo.IsInteractive)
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
        if (_disposed || !RendererInfo.IsInteractive)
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
            var binding = new SelectBinding(this, baseline, library);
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

    private SelectParameters ReadParameters()
    {
        var expression = ReferenceEquals(ValueExpression, DefaultValueExpression) ? null : ValueExpression;
        return new(BindingKeys.From(expression, ControlIdentity.Id.ToString("N"), nameof(Value)),
            Value!, ValueChanged.InvokeAsync, EditContext, FieldIdentifier.Create(ValueExpression!));
    }

    private void UpdateValidation(SelectParameters parameters, string coreValue, SelectOptionCollection options)
    {
        var message = _parseMessage;
        if (message is null && coreValue.Length > 0 && !options.Options.Any(item => item.Data.Value == coreValue))
        {
            message = UnavailableOptionMessage;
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

    private void SetSelectedValue(TValue value) => Value = value;

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) => json.WriteString(name, value);

    private JsonElement BuildPresentation(SelectParameters parameters)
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
        var error = parameters.Form?.GetValidationMessages(parameters.Field).FirstOrDefault() ?? _validationMessage;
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
            WritePresentationSlots(json);
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return document.RootElement.Clone();
    }

    private Task DispatchCommand(CommandMessage command) => command.ChildKey is not null ? Task.CompletedTask : command.Name switch
    {
        "mdOpen" => OnMdOpen.InvokeAsync(new MdSelectOpenEventArgs()),
        "mdClose" => OnMdClose.InvokeAsync(new MdSelectCloseEventArgs()),
        _ => Task.CompletedTask,
    };

    private Task DispatchValidity(NotificationMessage notification)
    {
        if (notification.Name != "mdValidityChange" || notification.ChildKey is not null ||
            notification.Payload.ValueKind != JsonValueKind.Object ||
            !notification.Payload.TryGetProperty("detail", out var detail) || detail.ValueKind != JsonValueKind.Object ||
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

        return OnMdValidityChange.InvokeAsync(new() { Valid = valid.GetBoolean(), ValidationMessage = message.GetString()!, Flags = values });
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
            _prerenderPass?.TrySetCanceled();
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
    /// <remarks>A clear selection uses a null model for nullable value types or an empty string for a string model.</remarks>
    public Task ResetAsync(TValue value) => InvokeAsync(() =>
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        return (_binding ?? throw new InvalidOperationException("Reset requires an interactive MdSelect."))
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
            if (!RendererInfo.IsInteractive)
            {
                throw new InvalidOperationException("Core methods require an interactive MdSelect.");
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
                    methods = binding?.Methods ?? throw new ObjectDisposedException(nameof(MdSelect<TValue>));
                    channel = await methods.GetChannelAsync(activation.Token);
                }
                catch (OperationCanceledException) when (activation.IsCancellationRequested && !cancellationToken.IsCancellationRequested)
                {
                    throw new TimeoutException("The MdSelect connection did not complete its initial sends.");
                }
            }

            result = await methods.CallAsync(channel, name, args, transportGuard, cancellationToken);
        });
        return result;
    }

    private readonly record struct SelectParameters(
        BindingKey Key, TValue Value, Func<TValue, Task> Deliver, EditContext? Form, FieldIdentifier Field);

    private sealed class SelectBinding : IControlChannel, IControlChannelHandler, IBoundValueDelivery, IAsyncDisposable
    {
        private readonly MdSelect<TValue> _field;
        private readonly AwcLibraryModule _library;
        private readonly BoundValueDelivery<TValue> _value;
        private readonly ControlMessageHandler _handler;
        private readonly ValueMessage _baselineValue;
        private readonly SubmitBindingGate _submit;
        private SelectParameters _parameters;
        private SelectOptionCollection? _lastOptions;
        private JsonElement _lastPresentation;
        private ValueMessage? _pendingValue;
        private JsControlChannel? _channel;
        private long _lastEditSequence;
        private bool _ready;
        private bool _disposed;

        internal ControlMethodExchange Methods { get; } = new(nameof(MdSelect<TValue>));

        internal SelectBinding(MdSelect<TValue> field, SelectParameters baseline, AwcLibraryModule library)
        {
            _field = field;
            _library = library;
            _parameters = baseline;
            _value = new(this, MdValueConverter<TValue>.Instance, baseline.Key, baseline.Value, value => Deliver(value, baseline));
            _submit = new(field.Services, () => (_value.Generation, _value.Revision, _parameters.Form),
                SendAsync, () => _disposed, field.DispatchExceptionAsync);
            _handler = new(field.Diagnostics, field.DispatchExceptionAsync, this, field.DispatchCommand, field.DispatchValidity);
            _baselineValue = new(0, 0, MdValueConverter<TValue>.Instance.Write(baseline.Value), ValueDirective.Apply);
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

        internal async ValueTask ReceiveAsync(SelectParameters parameters)
        {
            if (_disposed)
            {
                return;
            }

            var coordinates = (_value.Generation, _value.Revision);
            _parameters = parameters;
            await _value.ReceiveAsync(parameters.Key, parameters.Value, value => Deliver(value, parameters));
            if (coordinates != (_value.Generation, _value.Revision))
            {
                _field._parseMessage = null;
            }
        }

        internal async Task ResetAsync(TValue value)
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            _ = MdValueConverter<TValue>.Format(value);
            var previous = _parameters;
            _field._parseMessage = null;
            _field.SetSelectedValue(value);
            _parameters = previous with { Value = value };
            var applied = _value.ResetAsync(value).AsTask();
            var change = EqualityComparer<TValue>.Default.Equals(previous.Value, value)
                ? Task.CompletedTask
                : previous.Deliver(value);
            await PublishAsync();
            await Task.WhenAll(applied, change);
        }

        private Task Deliver(TValue value, SelectParameters parameters)
        {
            var changed = !EqualityComparer<TValue>.Default.Equals(_field.Value, value);
            var recovering = _field._parseMessage is not null;
            _field._parseMessage = null;
            _field.SetSelectedValue(value);
            _parameters = parameters with { Value = value };
            var model = Task.CompletedTask;
            if (changed || recovering)
            {
                try
                {
                    model = parameters.Deliver(value);
                }
                catch (Exception error)
                {
                    model = Task.FromException(error);
                }

                parameters.Form?.NotifyFieldChanged(parameters.Field);
                _field.StateHasChanged();
            }

            Task callback;
            try
            {
                callback = _field.OnMdChange.InvokeAsync(new() { Value = MdValueConverter<TValue>.Format(value) });
            }
            catch (Exception error)
            {
                callback = Task.FromException(error);
            }

            return Task.WhenAll(model, callback);
        }

        EditDelivery? IBoundValueDelivery.Admit(EditMessage edit)
        {
            if (edit.BindingGeneration != _value.Generation || edit.BaseRevision != _value.Revision ||
                edit.Sequence <= _lastEditSequence)
            {
                return new(new OutcomeMessage(edit.Sequence, OutcomeKind.Superseded), Task.CompletedTask);
            }

            _lastEditSequence = edit.Sequence;
            if (!MdValueConverter<TValue>.Instance.TryRead(edit.Value, out _))
            {
                _field._parseMessage = $"The {_field.DisplayName ?? _parameters.Field.FieldName} field is not valid.";
                _field.UpdateValidation(_parameters, MdValueConverter<TValue>.Format(_parameters.Value), _field.CollectOptions());
                _parameters.Form?.NotifyFieldChanged(_parameters.Field);
                _field.StateHasChanged();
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
            new(_value.Generation, _value.Revision, _lastPresentation, _lastOptions!.ToSnapshotChildren());

        internal Task PublishAsync(bool force = false)
        {
            if (_disposed)
            {
                return Task.CompletedTask;
            }

            var options = _field.CollectOptions();
            var coreValue = MdValueConverter<TValue>.Format(_parameters.Value);
            _field.UpdateValidation(_parameters, coreValue, options);
            var presentation = _field.BuildPresentation(_parameters);
            if (!force && _lastOptions is { } last && last.Options.SequenceEqual(options.Options) &&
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
