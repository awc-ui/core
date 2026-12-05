using System.Buffers;
using System.Globalization;
using System.Linq.Expressions;
using System.Text.Json;
using Awc.Blazor.Internal.Binding;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Forms;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.JSInterop;

namespace Awc.Blazor.Components;

public sealed partial class MdSearch : IAsyncDisposable
{
    private static readonly JsonElement NoMethodArgs = ControlMethodExchange.Arguments(null);
    private readonly ControlMethodExchange _methods = new(nameof(MdSearch));
    private Expression<Func<string>>? _standaloneExpression;
    private SearchBinding? _binding;
    private SearchParameters? _baseline;
    private Task? _bindingDisposal;
    private string? _attachId;
    private bool _retryAfterRender;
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
            var binding = new SearchBinding(this, baseline, library);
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

    private SearchParameters ReadParameters()
    {
        var expression = ReferenceEquals(ValueExpression, DefaultValueExpression) ? null : ValueExpression;
        return new(BindingKeys.From(expression, ControlIdentity.Id.ToString("N"), nameof(Value)),
            Value ?? "", ValueChanged.InvokeAsync, EditContext, FieldIdentifier.Create(ValueExpression!));
    }

    private void SetValue(string value) => Value = value;

    private JsonElement BuildPresentation(SearchParameters parameters)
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
            json.WriteEndObject();
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return document.RootElement.Clone();
    }

    private Task DispatchCommand(CommandMessage command)
    {
        if (command.ChildKey is not null || ReadEventValue(command.Payload) is not { } value)
        {
            return Task.CompletedTask;
        }

        return command.Name switch
        {
            "mdSubmit" => OnMdSubmit.InvokeAsync(new() { Value = value }),
            "mdChange" => OnMdChange.InvokeAsync(new() { Value = value }),
            _ => Task.CompletedTask,
        };
    }

    private Task DispatchNotification(NotificationMessage notification) =>
        notification.Name == "mdSearch" && notification.ChildKey is null && ReadEventValue(notification.Payload) is { } value
            ? OnMdSearch.InvokeAsync(new() { Value = value })
            : Task.CompletedTask;

    private static string? ReadEventValue(JsonElement payload) =>
        payload.ValueKind == JsonValueKind.Object &&
        payload.TryGetProperty("detail", out var detail) && detail.ValueKind == JsonValueKind.Object &&
        detail.TryGetProperty("value", out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;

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

    /// <summary>Resets the search text authoritatively, including when the supplied value is unchanged.</summary>
    /// <remarks>Pass an empty string to clear the search text.</remarks>
    public Task ResetAsync(string value) => InvokeAsync(() =>
    {
        ArgumentNullException.ThrowIfNull(value);
        ObjectDisposedException.ThrowIf(_disposed, this);
        return (_binding ?? throw new InvalidOperationException("Reset requires MdSearch in Interactive Server mode."))
            .ResetAsync(value);
    });

    private Task CallVoidMethodAsync(string name, JsonElement args, CancellationToken cancellationToken) =>
        InvokeAsync(async () =>
        {
            cancellationToken.ThrowIfCancellationRequested();
            ObjectDisposedException.ThrowIf(_disposed, this);
            if (!IsInteractiveServer)
            {
                throw new InvalidOperationException("Core methods require MdSearch in Interactive Server mode.");
            }

            var ceiling = Services.GetService<IOptions<AwcBlazorOptions>>()?.Value.AssetFailureCeiling
                ?? new AwcBlazorOptions().AssetFailureCeiling;
            var transportGuard = ceiling + TimeSpan.FromSeconds(5);
            JsControlChannel channel;
            using (var activation = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken))
            {
                activation.CancelAfter(transportGuard);
                try
                {
                    channel = await _methods.GetChannelAsync(activation.Token);
                }
                catch (OperationCanceledException) when (activation.IsCancellationRequested && !cancellationToken.IsCancellationRequested)
                {
                    throw new TimeoutException("The MdSearch connection did not complete its initial sends.");
                }
            }

            if ((await _methods.CallAsync(channel, name, args, transportGuard, cancellationToken)).ValueKind != JsonValueKind.Null)
            {
                throw new JSException($"Core returned an invalid result for '{name}'.");
            }
        });

    private readonly record struct SearchParameters(
        BindingKey Key, string Value, Func<string, Task> Deliver, EditContext? Form, FieldIdentifier Field);

    private sealed class SearchBinding : IControlChannel, IControlChannelHandler, IBoundValueDelivery, IAsyncDisposable
    {
        private readonly MdSearch _field;
        private readonly AwcLibraryModule _library;
        private readonly BoundValueDelivery<string> _value;
        private readonly ControlMessageHandler _handler;
        private readonly ValueMessage _baselineValue;
        private readonly SubmitBindingGate _submit;
        private SearchParameters _parameters;
        private JsonElement _lastPresentation;
        private ValueMessage? _pendingValue;
        private JsControlChannel? _channel;
        private bool _ready;
        private bool _disposed;

        internal SearchBinding(MdSearch field, SearchParameters baseline, AwcLibraryModule library)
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

        internal async ValueTask ReceiveAsync(SearchParameters parameters)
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
            _field.SetValue(value);
            _parameters = previous with { Value = value };
            var applied = _value.ResetAsync(value).AsTask();
            var change = Task.CompletedTask;
            if (previous.Value != value)
            {
                try
                {
                    change = previous.Deliver(value);
                }
                catch (Exception error)
                {
                    change = Task.FromException(error);
                }
            }

            await Task.WhenAll(applied, change, PublishAsync());
        }

        private Task Deliver(string value, SearchParameters parameters)
        {
            var changed = _field.Value != value;
            _field.SetValue(value);
            _parameters = parameters with { Value = value };
            if (!changed)
            {
                return Task.CompletedTask;
            }

            try
            {
                return parameters.Deliver(value);
            }
            finally
            {
                parameters.Form?.NotifyFieldChanged(parameters.Field);
                _field.StateHasChanged();
            }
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
            new(_value.Generation, _value.Revision, _lastPresentation);

        internal Task PublishAsync(bool force = false)
        {
            if (_disposed)
            {
                return Task.CompletedTask;
            }

            var presentation = _field.BuildPresentation(_parameters);
            if (!force && _lastPresentation.ValueKind != JsonValueKind.Undefined &&
                JsonElement.DeepEquals(_lastPresentation, presentation))
            {
                return Task.CompletedTask;
            }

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
                        _field._methods.Receive(result);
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
            _field._methods.Close();
            _pendingValue = null;
            if (_channel is { } channel)
            {
                await channel.DisposeAsync();
            }
        }
    }
}
