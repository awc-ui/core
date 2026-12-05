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

public sealed partial class MdColorPicker : IAsyncDisposable
{
    private static readonly WireValueConverter<string> Converter = MdValueConverter<string>.Instance;

    private Expression<Func<string>>? _standaloneExpression;
    private ColorPickerBinding? _binding;
    private BindingParameters? _baseline;
    private Task? _bindingDisposal;
    private string? _attachId;
    private bool _retryAfterRender;
    private bool _disposed;

    /// <summary>Swatches in display order. Each is a six- or eight-digit hex color.</summary>
    [Parameter] public IReadOnlyList<string> Presets { get; set; } = [];

    [Inject] private IServiceProvider Services { get; set; } = default!;

    internal override Expression<Func<string>> DefaultValueExpression => _standaloneExpression ??= () => Value!;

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
            throw new InvalidOperationException("MdColorPicker requires Interactive Server.");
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
            var binding = new ColorPickerBinding(this, baseline, library);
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

    /// <summary>Applies an authoritative color and discards an active drag or editor draft.</summary>
    /// <remarks>An equal reset still advances the model revision. Call after interactive attachment.</remarks>
    public Task ResetAsync(string value) => InvokeAsync(() =>
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        var binding = _binding ?? throw new InvalidOperationException("Reset requires an interactive MdColorPicker.");
        return binding.ResetAsync(Normalize(value, nameof(value)));
    });

    private void PrepareCatalogParameters()
    {
        Value = Normalize(Value ?? "#6750A4", nameof(Value));
        if (Density is < -4 or > 0) throw new ArgumentOutOfRangeException(nameof(Density));
        ArgumentNullException.ThrowIfNull(Presets);
        foreach (var preset in Presets) _ = Normalize(preset, nameof(Presets));
    }

    private BindingParameters ReadParameters()
    {
        var expression = ReferenceEquals(ValueExpression, DefaultValueExpression) ? null : ValueExpression;
        return new(BindingKeys.From(expression, ControlIdentity.Id.ToString("N"), nameof(Value)),
            Value!, ValueChanged.InvokeAsync, EditContext, FieldIdentifier.Create(ValueExpression!));
    }

    private static bool IsHex(string? value)
    {
        if (value is not { Length: 7 or 9 } || value[0] != '#') return false;
        foreach (var digit in value.AsSpan(1))
        {
            if (!char.IsAsciiHexDigit(digit)) return false;
        }
        return true;
    }

    private static string Normalize(string? value, string parameter)
    {
        if (!IsHex(value)) throw new ArgumentException("Use a color in #RRGGBB or #RRGGBBAA format.", parameter);
        var hex = value!.ToUpperInvariant();
        return hex.Length == 9 && hex.EndsWith("FF", StringComparison.Ordinal) ? hex[..7] : hex;
    }

    private void SetValue(string value) => Value = value;

    private JsonElement BuildPresentation(BindingParameters parameters)
    {
        var attributes = new SortedDictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        string? cssClass = null, style = null;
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
                    // Keep the bound value, typed presets and inline configuration under wrapper ownership.
                    case "value":
                    case "presets":
                    case "format":
                    case "variant":
                    case "open":
                    case "dismiss-on-outside-click":
                    case "awc-managed-value": break;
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
            json.WriteStartArray("presets");
            foreach (var preset in Presets.Select(value => Normalize(value, nameof(Presets))).Distinct(StringComparer.Ordinal))
            {
                json.WriteStringValue(preset);
            }
            json.WriteEndArray();
            json.WriteEndObject();
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return document.RootElement.Clone();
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
    public async ValueTask DisposeAsync()
    {
        ((IDisposable)this).Dispose();
        if (_bindingDisposal is { } pending)
        {
            await pending;
        }
    }

    private readonly record struct BindingParameters(
        BindingKey Key, string Value, Func<string, Task> Deliver, EditContext? Form, FieldIdentifier Field);

    private sealed class ColorPickerBinding : IControlChannel, IControlChannelHandler, IBoundValueDelivery, IAsyncDisposable
    {
        private readonly MdColorPicker _field;
        private readonly AwcLibraryModule _library;
        private readonly BoundValueDelivery<string> _value;
        private readonly ControlMessageHandler _handler;
        private readonly SubmitBindingGate _submit;
        private BindingParameters _parameters;
        private string _currentValue;
        private JsonElement _presentation;
        private JsControlChannel? _channel;
        private bool _ready;
        private long _lastEditSequence;
        private bool _disposed;

        internal ColorPickerBinding(MdColorPicker field, BindingParameters baseline, AwcLibraryModule library)
        {
            _field = field;
            _library = library;
            _parameters = baseline;
            _currentValue = baseline.Value;
            _value = new(this, Converter, baseline.Key, baseline.Value, Deliver);
            _submit = new(field.Services, () => (_value.Generation, _value.Revision, _parameters.Form),
                SendAsync, () => _disposed, field.DispatchExceptionAsync);
            _handler = new(field.Diagnostics, field.DispatchExceptionAsync, this);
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

            _parameters = parameters;
            return _value.ReceiveAsync(parameters.Key, parameters.Value, Deliver);
        }

        internal async Task ResetAsync(string value)
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            var changed = !string.Equals(_currentValue, value, StringComparison.Ordinal);
            var parameters = _parameters;
            _currentValue = value;
            _field.SetValue(value);
            var applied = _value.ResetAsync(value).AsTask();
            var change = changed ? InvokeValueChanged(parameters, value) : Task.CompletedTask;
            _field.StateHasChanged();
            await Task.WhenAll(applied, change);
        }

        private Task Deliver(string value)
        {
            var changed = !string.Equals(_currentValue, value, StringComparison.Ordinal);
            var parameters = _parameters;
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

        private static Task InvokeValueChanged(BindingParameters parameters, string value) => parameters.Deliver(value);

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
            if (edit.Value.ValueKind != JsonValueKind.String || edit.Value.GetString() is not { } value ||
                !IsHex(value) || !string.Equals(value, Normalize(value, nameof(Value)), StringComparison.Ordinal))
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
