using System.Linq.Expressions;
using System.Text.Json;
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

/// <remarks>Support is limited to Interactive Server rendering.</remarks>
public sealed partial class MdStepper : IAsyncDisposable
{
    private readonly OrderedChildCollector<StepRegistration> _steps;
    private Expression<Func<string?>>? _standaloneExpression;
    private SelectionBinding? _binding;
    private BindingParameters? _baseline;
    private Task? _bindingDisposal;
    private string? _attachId;
    private bool _retryAfterRender;
    private bool _publishQueued;
    private bool _disposed;

    /// <summary>Creates a stepper with its own step registrations.</summary>
    public MdStepper() => _steps = new(StepsChanged);

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>The items in display order.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    /// <summary>Optional key order. Unlisted registrations follow in declaration order.</summary>
    [Parameter] public IReadOnlyList<string>? StepOrder { get; set; }

    /// <summary>Reports a committed Core navigation using stable step keys.</summary>
    [Parameter] public EventCallback<MdStepperChangeEventArgs> OnStepChange { get; set; }

    private Task DispatchCommand(CommandMessage message)
    {
        if (message.ChildKey is not null)
        {
            return Task.CompletedTask;
        }

        if (message.Name == "mdComplete")
        {
            return OnMdComplete.InvokeAsync(new MdStepperCompleteEventArgs());
        }

        if (message.Name != "mdStepChange" || message.Payload.ValueKind != JsonValueKind.Object ||
            !message.Payload.TryGetProperty("detail", out var detail) || detail.ValueKind != JsonValueKind.Object ||
            !detail.TryGetProperty("key", out var keyElement) || keyElement.ValueKind != JsonValueKind.String ||
            keyElement.GetString() is not { Length: > 0 } key || !ProtocolValidator.IsWellFormed(key) ||
            !detail.TryGetProperty("previousKey", out var previousElement) || previousElement.ValueKind != JsonValueKind.String ||
            previousElement.GetString() is not { } previous || !ProtocolValidator.IsWellFormed(previous))
        {
            return Task.CompletedTask;
        }

        return OnStepChange.InvokeAsync(new MdStepperChangeEventArgs(key, previous));
    }

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);

    internal override Expression<Func<string?>> DefaultValueExpression => _standaloneExpression ??= () => Value!;

    private bool IsInteractiveServer => RendererInfo.IsInteractive && RendererInfo.Name == "Server";

    internal override string? InteractiveAttachId =>
        IsInteractiveServer && ControlIdentity.Interactive ? _attachId ??= Guid.NewGuid().ToString("N") : null;

    internal override RenderFragment? ComponentRegistrations => (IsInteractiveServer && ControlIdentity.Interactive) || _catalogRegistrationPass is not null
        ? _steps.RenderChildren<MdStep>(ChildContent, static child => child, () => _catalogRegistrationPass?.TrySetResult(), directOnly: true)
        : null;

    /// <summary>Applies the requested step key without navigating through intermediate steps.</summary>
    public Task ResetAsync(string key)
    {
        ArgumentNullException.ThrowIfNull(key);
        ValidateValue(key, nameof(key));
        return InvokeAsync(() =>
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            return (_binding ?? throw new InvalidOperationException("Reset requires an interactive MdStepper."))
                .ResetAsync(key);
        });
    }

    /// <inheritdoc />
    protected override Task OnParametersSetAsync()
    {
        if (_disposed || !ControlIdentity.Interactive)
        {
            return Task.CompletedTask;
        }

        if (!IsInteractiveServer)
        {
            throw new InvalidOperationException("MdStepper requires an active Interactive Server renderer.");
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
        if (_disposed || !ControlIdentity.Interactive || !IsInteractiveServer)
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

    private void StepsChanged()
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
            ReadActiveKey(), ValueChanged, EditContext, FieldIdentifier.Create(ValueExpression!));
    }

    private string ReadActiveKey()
    {
        var key = Value ?? "";
        ValidateValue(key, nameof(Value));
        return key;
    }

    private static void ValidateValue(string value, string parameter)
    {
        if (!ProtocolValidator.IsWellFormed(value))
        {
            throw new ArgumentException("The step key must be well-formed text.", parameter);
        }
    }

    private StepRegistration[] CollectSteps()
    {
        var items = _steps.DeclaredChildren.ToArray();
        var keys = new HashSet<string>(StringComparer.Ordinal);
        foreach (var item in items)
        {
            if (!TryAddKey(keys, item.Key))
            {
                throw new InvalidOperationException("Each MdStep must have a nonempty, well-formed, unique Key.");
            }

            if (string.IsNullOrWhiteSpace(item.Label))
            {
                throw new InvalidOperationException("Each MdStep must have a nonblank Label.");
            }
        }

        if (StepOrder is null)
        {
            return items;
        }

        ValidateKeys(StepOrder, nameof(StepOrder));
        var positions = StepOrder.Select((key, index) => (key, index))
            .ToDictionary(item => item.key, item => item.index, StringComparer.Ordinal);
        return items.OrderBy(item => positions.GetValueOrDefault(item.Key, int.MaxValue)).ToArray();
    }

    private JsonElement BuildPresentation(BindingParameters parameters)
    {
        IReadOnlyDictionary<string, object>? attributes = AdditionalAttributes;
        if (parameters.Form?.FieldCssClass(parameters.Field) is { Length: > 0 } fieldClass)
        {
            var merged = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
            if (attributes is not null)
            {
                foreach (var (name, value) in attributes)
                {
                    merged[name] = value;
                }
            }

            merged["class"] = merged.TryGetValue("class", out var existing) && existing is string { Length: > 0 } cssClass
                ? $"{cssClass} {fieldClass}"
                : fieldClass;
            attributes = merged;
        }

        return SnapshotActionChannel.CreatePresentation(attributes, false, null,
            json => WritePresentationProperties(json, false, ""), WritePresentationSlots);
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

    private void SetActiveKey(string value) => Value = value;

    private static void ValidateKeys(IEnumerable<string> value, string parameterName)
    {
        var keys = new HashSet<string>(StringComparer.Ordinal);
        foreach (var key in value)
        {
            if (!TryAddKey(keys, key))
            {
                throw new ArgumentException("Step order keys must be unique, nonempty, and well-formed.", parameterName);
            }
        }
    }

    private static bool TryAddKey(HashSet<string> keys, string? key) =>
        !string.IsNullOrEmpty(key) && ProtocolValidator.IsWellFormed(key) && keys.Add(key);

    private readonly record struct BindingParameters(BindingKey Key, string Value,
        EventCallback<string?> Callback, EditContext? Form, FieldIdentifier Field);

    private sealed class SelectionBinding : IControlChannel, IControlChannelHandler, IBoundValueDelivery, IAsyncDisposable
    {
        private readonly MdStepper _field;
        private readonly AwcLibraryModule _library;
        private readonly BoundValueDelivery<string> _value;
        private readonly ControlMessageHandler _handler;
        private readonly ValueMessage _baselineValue;
        private BindingParameters _parameters;
        private StepRegistration[] _steps = [];
        private ChildEntry[] _children = [];
        private JsonElement _presentation;
        private ValueMessage? _pendingValue;
        private JsControlChannel? _channel;
        private bool _ready;
        private bool _disposed;

        internal SelectionBinding(MdStepper field, BindingParameters baseline, AwcLibraryModule library)
        {
            _field = field;
            _library = library;
            _parameters = baseline;
            _value = new(this, StepKeyConverter.Instance, baseline.Key, baseline.Value, Deliver);
            _handler = new(field.Diagnostics, field.DispatchExceptionAsync, this, field.DispatchCommand);
            _baselineValue = new(0, 0, StepKeyConverter.Instance.Write(baseline.Value), ValueDirective.Apply);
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

        internal async Task ResetAsync(string value)
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            var parameters = _parameters;
            _field.SetActiveKey(value);
            _parameters = parameters with { Value = value };
            var apply = _value.ResetAsync(value).AsTask();
            var changed = string.Equals(parameters.Value, value, StringComparison.Ordinal)
                ? Task.CompletedTask
                : DeliverModel(parameters, value, notifyField: false);
            await Task.WhenAll(apply, changed);
        }

        private Task Deliver(string value)
        {
            var parameters = _parameters;
            var changed = !string.Equals(_field.Value ?? "", value, StringComparison.Ordinal);
            _field.SetActiveKey(value);
            _parameters = parameters with { Value = value };
            return changed ? DeliverModel(parameters, value, notifyField: true) : Task.CompletedTask;
        }

        private Task DeliverModel(BindingParameters parameters, string value, bool notifyField)
        {
            Task callback;
            try
            {
                callback = parameters.Callback.InvokeAsync(value);
            }
            catch (Exception exception)
            {
                callback = Task.FromException(exception);
            }

            if (notifyField)
            {
                parameters.Form?.NotifyFieldChanged(parameters.Field);
            }

            _field.StateHasChanged();
            return callback;
        }

        EditDelivery? IBoundValueDelivery.Admit(EditMessage edit) => _value.Admit(edit);

        private SnapshotMessage Snapshot() => new(_value.Generation, _value.Revision, _presentation, _children);

        internal Task PublishAsync()
        {
            if (_disposed)
            {
                return Task.CompletedTask;
            }

            var items = _field.CollectSteps();
            var presentation = _field.BuildPresentation(_parameters);
            var childrenChanged = !_steps.SequenceEqual(items);
            if (!childrenChanged && _presentation.ValueKind != JsonValueKind.Undefined &&
                JsonElement.DeepEquals(_presentation, presentation))
            {
                return Task.CompletedTask;
            }

            if (childrenChanged)
            {
                _steps = items;
                _children = items.Select(item => item.ToSnapshotChild()).ToArray();
            }

            _presentation = presentation;
            return _ready ? SendAsync(Snapshot()).AsTask() : Task.CompletedTask;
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

                reply = await _handler.HandleAsync(message);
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
            _pendingValue = null;
            if (_channel is { } channel)
            {
                await channel.DisposeAsync();
            }
        }
    }

    private sealed class StepKeyConverter : WireValueConverter<string>
    {
        internal static StepKeyConverter Instance { get; } = new();

        public override bool TryRead(JsonElement value, out string result)
        {
            result = value.ValueKind == JsonValueKind.String ? value.GetString()! : "";
            return value.ValueKind == JsonValueKind.String && ProtocolValidator.IsWellFormed(result);
        }

        public override JsonElement Write(string value) => StringWireValueConverter.Instance.Write(value);
    }
}
