using System.Buffers;
using System.Globalization;
using System.Linq.Expressions;
using System.Text.Json;
using System.Text.Json.Serialization;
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

/// <summary>One keyed item available to the transfer list.</summary>
/// <param name="Value">The unique, nonempty identifier.</param>
/// <param name="Label">Visible item text.</param>
/// <param name="Description">Optional secondary text.</param>
/// <param name="Disabled">Whether the user may move the item.</param>
public sealed record MdTransferListItem(string Value, string Label, string? Description = null, bool Disabled = false);

public sealed partial class MdTransferList : IAsyncDisposable
{
    private Expression<Func<string[]>>? _standaloneExpression;
    private TransferParameters? _baseline;
    private TransferBinding? _binding;
    private Task? _bindingDisposal;
    private string? _attachId;
    private bool _retryAfterRender;
    private bool _disposed;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>All available items. Keys identify rows across reorders and replacements.</summary>
    [Parameter] public IReadOnlyList<MdTransferListItem> Items { get; set; } = [];

    internal override Expression<Func<string[]>> DefaultValueExpression => _standaloneExpression ??= () => Value!;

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
            throw new InvalidOperationException("MdTransferList requires an active Interactive Server renderer.");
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
            var binding = new TransferBinding(this, baseline, library);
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

    private void SetValue(string[] selected) => Value = selected;

    private TransferParameters ReadParameters()
    {
        var expression = ReferenceEquals(ValueExpression, DefaultValueExpression) ? null : ValueExpression;
        var items = Items.ToArray();
        var itemKeys = new HashSet<string>(StringComparer.Ordinal);
        var enabled = new HashSet<string>(StringComparer.Ordinal);
        foreach (var item in items)
        {
            if (item is null || item.Label is null || !TryAddKey(itemKeys, item.Value))
            {
                throw new ArgumentException("Transfer list items need unique, nonempty keys and non-null labels.", nameof(Items));
            }

            if (!item.Disabled)
            {
                enabled.Add(item.Value);
            }
        }

        var selection = Value?.ToArray() ?? [];
        var selectedKeys = new HashSet<string>(StringComparer.Ordinal);
        if (selection.Any(key => !TryAddKey(selectedKeys, key)))
        {
            throw new ArgumentException("Transfer list values must be unique, nonempty keys.", nameof(Value));
        }

        return new(BindingKeys.From(expression, ControlIdentity.Id.ToString("N"), nameof(Value)),
            selection, ValueChanged.InvokeAsync, EditContext, FieldIdentifier.Create(ValueExpression!),
            enabled, Disabled, items);
    }

    private static bool TryAddKey(HashSet<string> keys, string? key) =>
        !string.IsNullOrEmpty(key) && ProtocolValidator.IsWellFormed(key) && keys.Add(key);

    private JsonElement BuildPresentation(TransferParameters parameters)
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
            json.WriteString("items", JsonSerializer.Serialize(parameters.Items, TransferListJsonContext.Default.MdTransferListItemArray));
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

    private readonly record struct TransferParameters(
        BindingKey Key, string[] Value, Func<string[], Task> Deliver, EditContext? Form, FieldIdentifier Field,
        HashSet<string> Enabled, bool Disabled, MdTransferListItem[] Items);

    private sealed class TransferBinding : IControlChannel, IControlChannelHandler, IBoundValueDelivery, IAsyncDisposable
    {
        private readonly MdTransferList _field;
        private readonly AwcLibraryModule _library;
        private readonly BoundValueDelivery<string[]> _value;
        private readonly ControlMessageHandler _handler;
        private readonly SubmitBindingGate _submit;
        private TransferParameters _parameters;
        private string[] _currentValue;
        private JsonElement _presentation;
        private JsControlChannel? _channel;
        private bool _ready;
        private bool _disposed;

        internal TransferBinding(MdTransferList field, TransferParameters baseline, AwcLibraryModule library)
        {
            _field = field;
            _library = library;
            _parameters = baseline;
            _currentValue = baseline.Value;
            _value = new(this, SelectionConverter.Instance, baseline.Key, baseline.Value, Deliver, SelectionComparer.Instance);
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
                return result;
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

        internal ValueTask ReceiveAsync(TransferParameters parameters)
        {
            if (_disposed)
            {
                return ValueTask.CompletedTask;
            }

            _parameters = parameters;
            return _value.ReceiveAsync(parameters.Key, parameters.Value, Deliver);
        }

        private async Task Deliver(string[] value)
        {
            if (_currentValue.AsSpan().SequenceEqual(value))
            {
                return;
            }

            _currentValue = value;
            _field.SetValue(value.ToArray());
            var parameters = _parameters;
            var callback = parameters.Deliver(value.ToArray());
            parameters.Form?.NotifyFieldChanged(parameters.Field);
            _field.StateHasChanged();
            await callback;
        }

        EditDelivery? IBoundValueDelivery.Admit(EditMessage edit)
        {
            if (edit.BindingGeneration == _value.Generation && edit.BaseRevision == _value.Revision)
            {
                if (!SelectionConverter.Instance.TryRead(edit.Value, out var next))
                {
                    return new(new OutcomeMessage(edit.Sequence, OutcomeKind.Rejected), Task.CompletedTask);
                }

                // Core only moves existing enabled items. Preserve the membership of
                // unavailable keys so a collection refresh cannot silently rewrite the model.
                var previous = _currentValue.ToHashSet(StringComparer.Ordinal);
                previous.SymmetricExceptWith(next);
                if (_parameters.Disabled || previous.Any(key => !_parameters.Enabled.Contains(key)))
                {
                    return new(new OutcomeMessage(edit.Sequence, OutcomeKind.Rejected), Task.CompletedTask);
                }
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
                SelectionConverter.Instance.TryRead(value.Value, out var selected))
            {
                _currentValue = selected;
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
            JsonSerializer.SerializeToElement(value, TransferListJsonContext.Default.StringArray);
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

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(MdTransferListItem[]))]
[JsonSerializable(typeof(string[]))]
internal sealed partial class TransferListJsonContext : JsonSerializerContext;
