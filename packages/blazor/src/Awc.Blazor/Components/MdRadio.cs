using System.Linq.Expressions;
using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;

namespace Awc.Blazor.Components;


public sealed partial class MdRadio : IAsyncDisposable
{
    private const string StandaloneKey = "radio";
    private static readonly JsonElement NoMethodArgs = ControlMethodExchange.Arguments(null);
    private readonly string _instance = Guid.NewGuid().ToString("N");
    private readonly string _attachId = Guid.NewGuid().ToString("N");
    private Expression<Func<bool>>? _standaloneExpression;
    private MdRadioGroup.RadioCollector? _collector;
    private RadioPreviewSession? _session;
    private (EditContext? Context, FieldIdentifier? Field, string Name)? _binding;
    private string? _registeredKey;
    private Task? _disposal;
    private bool _ownershipSet;
    private bool _disposed;
    private bool _retryAttach;

    [Inject] private IServiceProvider Services { get; set; } = default!;
    [CascadingParameter] private OrderedChildCollector<RadioRegistration>.RenderPass? RadioPass { get; set; }

    /// <summary>A unique member key when declared directly in an MdRadioGroup.</summary>
    [Parameter] public string? Key { get; set; }

    internal override string? InteractiveAttachId => IsServer ? _attachId : null;
    internal override Expression<Func<bool>> DefaultValueExpression => _standaloneExpression ??= () => Value;
    private bool IsServer => RendererInfo is { IsInteractive: true, Name: "Server" };

    /// <inheritdoc />
    public override Task SetParametersAsync(ParameterView parameters)
    {
        var pass = parameters.TryGetValue<OrderedChildCollector<RadioRegistration>.RenderPass?>(nameof(RadioPass), out var incoming)
            ? incoming : RadioPass;
        var collector = pass?.Collector as MdRadioGroup.RadioCollector;
        if (_ownershipSet && !ReferenceEquals(collector, _collector))
            throw new InvalidOperationException("Recreate MdRadio when changing its group owner.");

        _ownershipSet = true;
        _collector = collector;
        if (collector is null) return base.SetParametersAsync(parameters);

        if (parameters.TryGetValue<bool>(nameof(Value), out _) ||
            parameters.TryGetValue<EventCallback<bool>>(nameof(ValueChanged), out _) ||
            parameters.TryGetValue<Expression<Func<bool>>>(nameof(ValueExpression), out _) ||
            parameters.TryGetValue<string>(nameof(Name), out _))
            throw new InvalidOperationException("MdRadioGroup owns the name and selection of its radio declarations.");

        // Group declarations have no InputBase identity, EditContext field, prerender, or channel.
        parameters.SetParameterProperties(this);
        ValidateConfiguration();
        if (string.IsNullOrWhiteSpace(Key) || !ProtocolValidator.IsWellFormed(Key))
            throw new InvalidOperationException("Every direct MdRadio declaration requires a well-formed nonempty Key.");
        StateHasChanged();
        return Task.CompletedTask;
    }

    /// <inheritdoc />
    protected override Task OnParametersSetAsync()
    {
        ValidateConfiguration();
        if (Key is not null) throw new InvalidOperationException("MdRadio.Key requires an MdRadioGroup.");
        if (RendererInfo.IsInteractive && !IsServer)
            throw new InvalidOperationException("MdRadio requires Interactive Server.");
        ReceiveBinding();
        return Task.CompletedTask;
    }

    internal override Awc.Blazor.Prerendering.AwcCatalogPrerenderRequest CreateCatalogPrerenderRequest()
    {
        ValidateConfiguration();
        return CatalogPrerender.Create("awc-radio", RadioPreviewSession.Presentation(Name, Value ? StandaloneKey : null),
            children: RadioPreviewSession.ProjectChildren([Registration(StandaloneKey)]));
    }

    private void ValidateConfiguration()
    {
        if (Density is < -4 or > 0) throw new ArgumentOutOfRangeException(nameof(Density));
        if (Name is null || !ProtocolValidator.IsWellFormed(Name) ||
            SubmissionValue is null || !ProtocolValidator.IsWellFormed(SubmissionValue) ||
            ValueMissingLabel is null || !ProtocolValidator.IsWellFormed(ValueMissingLabel))
            throw new InvalidOperationException("MdRadio text parameters must be well-formed strings.");
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (_collector is null)
        {
            if (IsServer || !RendererInfo.IsInteractive) base.BuildRenderTree(builder);
            return;
        }

        _registeredKey = Key!;
        RadioPass!.Register(this, Registration(_registeredKey));
    }

    /// <inheritdoc />
    protected override void OnAfterRender(bool firstRender)
    {
        if (_collector is null) base.OnAfterRender(firstRender);
    }

    /// <inheritdoc />
    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (_disposed || _collector is not null || !IsServer) return;

        if (_session is null && Services.GetService<AwcLibraryModule>() is not null)
            _session = new("MdRadio", Diagnostics, work => InvokeAsync(work), SelectAsync);

        if (_session is not { } session) return;
        ReceiveBinding();
        await session.PublishAsync(Name, [Registration(StandaloneKey)]);

        if ((!firstRender && !_retryAttach) || Services.GetService<AwcLibraryModule>() is not { } library) return;
        var retry = _retryAttach;
        _retryAttach = false;
        var module = await library.GetAsync();
        if (await session.ConnectAsync(module, ControlIdentity.Id.ToString("N"), library.EnvironmentName, _attachId)
            == ControlConnectResult.Duplicate && !retry && !_disposed)
        {
            ControlIdentity = IdentityAllocator.ReplaceRejected(ControlIdentity);
            _retryAttach = true;
            StateHasChanged();
        }
    }

    private void ReceiveBinding()
    {
        if (_session is not { } session) return;

        var binding = (EditContext,
            ValueExpression == DefaultValueExpression ? (FieldIdentifier?)null : FieldIdentifier.Create(ValueExpression!), Name);
        var rebound = _binding is { } previous && !previous.Equals(binding);
        _binding = binding;
        session.ReceiveParameter(Value ? StandaloneKey : null, rebound);
    }

    private async Task SelectAsync(string? key)
    {
        var selected = key is not null;
        if (selected == Value)
        {
            return;
        }

        Value = selected;
        Func<bool, Task> deliver = ValueChanged.InvokeAsync;
        var callback = deliver(selected);
        if (_binding is { Context: { } form, Field: { } field })
        {
            form.NotifyFieldChanged(field);
        }

        await callback;
    }

    private RadioRegistration Registration(string key) => new(key, _instance, RadioPreviewSession.Object(json =>
    {
        json.WriteString("instance", _instance);
        WritePresentationProperties(json, false, "");
        RadioPreviewSession.WriteAttributes(json, AdditionalAttributes);
    }), () => !_disposed && (_collector is null || Key == key), NotifyAsync);

    private Task NotifyAsync(string name, JsonElement detail) => name switch
    {
        "mdChange" when detail.ValueKind == JsonValueKind.String =>
            OnMdChange.InvokeAsync(new() { Checked = true, Value = detail.GetString()! }),
        "mdFocus" => OnMdFocus.InvokeAsync(),
        "mdBlur" => OnMdBlur.InvokeAsync(),
        "mdValidityChange" when detail.ValueKind == JsonValueKind.Object &&
                                detail.TryGetProperty("valid", out var valid) && valid.ValueKind is JsonValueKind.True or JsonValueKind.False &&
                                detail.TryGetProperty("flags", out var flags) && flags.ValueKind == JsonValueKind.Object =>
            OnMdValidityChange.InvokeAsync(new()
            {
                Valid = valid.GetBoolean(),
                ValidationMessage = RadioPreviewSession.ReadString(detail, "validationMessage") ?? "",
                Flags = flags.EnumerateObject().Where(flag => flag.Value.ValueKind is JsonValueKind.True or JsonValueKind.False)
                    .ToDictionary(flag => flag.Name, flag => flag.Value.GetBoolean()),
            }),
        _ => Task.CompletedTask,
    };

    private static JsonElement MethodArguments(string message) => ControlMethodExchange.Arguments(message);

    private async Task CallVoidMethodAsync(string name, JsonElement arguments, CancellationToken token) =>
        _ = await CallCoreAsync(name, arguments, token);

    private async Task<bool> CallBooleanMethodAsync(string name, CancellationToken token) =>
        (await CallCoreAsync(name, NoMethodArgs, token)).GetBoolean();

    private async Task<JsonElement> CallCoreAsync(string name, JsonElement arguments, CancellationToken token)
    {
        JsonElement result = default;
        await InvokeAsync(async () =>
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            var session = _collector?.Session ?? _session ?? throw new AwcMethodNotReadyException(name);
            var key = _collector is null ? StandaloneKey : _registeredKey ?? throw new AwcMethodNotReadyException(name);
            result = await session.CallAsync(name, key, _instance, arguments, token);
        });
        return result;
    }

    /// <inheritdoc />
    protected override void Dispose(bool disposing)
    {
        if (disposing && !_disposed)
        {
            _disposed = true;
            _collector?.Unregister(this);
            _disposal = _session?.DisposeAsync().AsTask();
        }
        base.Dispose(disposing);
    }

    /// <inheritdoc />
    public async ValueTask DisposeAsync()
    {
        ((IDisposable)this).Dispose();
        if (_disposal is { } pending) await pending;
    }
}
