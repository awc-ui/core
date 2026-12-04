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

/// <remarks>Support is limited to Interactive Server rendering.</remarks>
public sealed partial class MdSegmentedButtonSet : IAsyncDisposable
{
    private readonly OrderedChildCollector<SegmentedButtonData> _segments;
    private Expression<Func<string[]>>? _standaloneExpression;
    private SelectionBinding? _binding;
    private BindingParameters? _baseline;
    private Task? _bindingDisposal;
    private string? _attachId;
    private bool _retryAfterRender;
    private bool _publishQueued;
    private bool _disposed;

    /// <summary>Creates a set with its own segment registrations.</summary>
    public MdSegmentedButtonSet() => _segments = new(SegmentsChanged);

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>The segments in display order.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }

    internal override Expression<Func<string[]>> DefaultValueExpression => _standaloneExpression ??= () => Value!;

    internal override string? InteractiveAttachId =>
        ControlIdentity.Interactive ? _attachId ??= Guid.NewGuid().ToString("N") : null;

    internal override RenderFragment? ComponentRegistrations => ControlIdentity.Interactive || _catalogRegistrationPass is not null
        ? _segments.RenderChildren<MdSegmentedButton>(ChildContent, static child => child, () => _catalogRegistrationPass?.TrySetResult())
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
            return (_binding ?? throw new InvalidOperationException("Reset requires an interactive MdSegmentedButtonSet."))
                .ResetAsync(selection);
        });
    }

    /// <inheritdoc />
    public override Task SetParametersAsync(ParameterView parameters)
    {
        if (parameters.TryGetValue<string[]>(nameof(Value), out var value))
        {
            ArgumentNullException.ThrowIfNull(value, nameof(Value));
            ValidateKeys(value, nameof(Value));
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

    private void SegmentsChanged()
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

    private partial string[] PrerenderValue() => ReadSelection();

    private string[] ReadSelection()
    {
        var selection = Copy(Value);
        ValidateKeys(selection, nameof(Value));
        return selection;
    }

    private SegmentedButtonData[] CollectSegments()
    {
        var segments = _segments.DeclaredChildren.ToArray();
        var keys = new HashSet<string>(StringComparer.Ordinal);
        foreach (var segment in segments)
        {
            if (!TryAddKey(keys, segment.Value))
            {
                throw new InvalidOperationException("Each MdSegmentedButton must have a nonempty, well-formed, unique Value.");
            }

            if (string.IsNullOrWhiteSpace(segment.Label) && string.IsNullOrWhiteSpace(segment.AriaLabel))
            {
                throw new InvalidOperationException("Each MdSegmentedButton must have a Label or AriaLabel.");
            }
        }

        return segments;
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

    private void SetSelection(string[] value) => Value = Copy(value);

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
        private readonly MdSegmentedButtonSet _field;
        private readonly AwcLibraryModule _library;
        private readonly BoundValueDelivery<string[]> _value;
        private readonly ControlMessageHandler _handler;
        private readonly SubmitBindingGate _submit;
        private readonly ValueMessage _baselineValue;
        private BindingParameters _parameters;
        private SegmentedButtonData[] _segments = [];
        private ChildEntry[] _children = [];
        private JsonElement _presentation;
        private ValueMessage? _pendingValue;
        private JsControlChannel? _channel;
        private bool _ready;
        private bool _disposed;

        internal SelectionBinding(MdSegmentedButtonSet field, BindingParameters baseline, AwcLibraryModule library)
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

            var segments = _field.CollectSegments();
            var presentation = _field.BuildPresentation(_parameters);
            var childrenChanged = !_segments.SequenceEqual(segments);
            if (!childrenChanged && _presentation.ValueKind != JsonValueKind.Undefined &&
                JsonElement.DeepEquals(_presentation, presentation))
            {
                return Task.CompletedTask;
            }

            if (childrenChanged)
            {
                _segments = segments;
                _children = segments.Select(segment => segment.ToSnapshotChild()).ToArray();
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
            JsonSerializer.SerializeToElement(value, SegmentedSelectionJsonContext.Default.StringArray);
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
internal sealed partial class SegmentedSelectionJsonContext : JsonSerializerContext;
