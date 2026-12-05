using System.Globalization;
using System.Linq.Expressions;
using System.Text;
using System.Security.Cryptography;
using System.Text.Json;
using Awc.Blazor.Binding;
using Awc.Blazor.Internal.Binding;
using Awc.Blazor.Internal.Forms;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;

namespace Awc.Blazor.Components;

/// <summary>When a text draft commits to the bound value.</summary>
public enum MdTextFieldUpdateOn
{
    /// <summary>Commit on Core's input event.</summary>
    Input,

    /// <summary>Commit on blur or eligible Enter.</summary>
    Change,
}

// The hand-written part of MdTextField; the generated part is Generated/MdTextField.g.cs.
public sealed partial class MdTextField : IAsyncDisposable
{
    private Expression<Func<string>>? _standaloneExpression;
    private BindingParameters? _baseline;
    private BindingSession? _binding;
    private Task? _bindingDisposal;
    private string? _attachId;
    private bool _shellRendered;
    private bool _retryAfterRender;
    private bool _disposed;

    [Inject]
    private IServiceProvider Services { get; set; } = default!;

    /// <summary>When to commit the browser draft. Defaults to input.</summary>
    [Parameter] public MdTextFieldUpdateOn UpdateOn { get; set; }

    /// <summary>Commit an empty draft as null. By default, clearing commits an empty string.</summary>
    [Parameter] public bool EmptyCommitsNull { get; set; }

    /// <summary>Opts into asynchronous acceptance and explicit authoritative resets.</summary>
    /// <remarks>The contract owns the committed value while supplied. Use its Outcome notification
    /// to observe edits. The ordinary Value and ValueChanged parameters are bypassed.</remarks>
    [Parameter] public MdValueContract<string?>? ValueContract { get; set; }

    internal override Expression<Func<string>> DefaultValueExpression => _standaloneExpression ??= () => Value!;

    internal override string? InteractiveAttachId =>
        ControlIdentity.Interactive ? _attachId ??= Guid.NewGuid().ToString("N") : null;

    /// <summary>Exclude this field's unsent drafts from browser recovery storage.</summary>
    [Parameter] public bool Sensitive { get; set; }

    /// <summary>
    /// Opt in to recovering unsent drafts after a startup retry. Supply an opaque scope that is
    /// stable across reloads and changes when the user session, record, or reset epoch changes.
    /// </summary>
    [Parameter] public string? DraftRecoveryScope { get; set; }

    internal override bool SupportsDraftRecovery => true;

    internal override string? DraftClaim => ControlIdentity.Key.Source == "id"
        ? string.Create(CultureInfo.InvariantCulture, $"{ControlIdentity.Key.Digest}.{ControlIdentity.Ordinal}")
        : null;

    internal override string? DraftIdentity =>
        DraftClaim is not null && ControlIdentity.AllowsDraftRecovery && ControlIdentity.IsUniqueInWindow && !Sensitive && !Disabled && !ReadOnly &&
        DraftRecoveryScope is { Length: > 0 and <= 512 } scope && !string.IsNullOrWhiteSpace(scope) &&
        string.Equals(Type, "text", StringComparison.OrdinalIgnoreCase) && !IsSensitiveAutocomplete(Autocomplete)
            ? Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(scope)))
            : null;

    private static bool IsSensitiveAutocomplete(string? autocomplete) =>
        autocomplete?.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).Any(token =>
            token.Equals("off", StringComparison.OrdinalIgnoreCase) ||
            token.Equals("one-time-code", StringComparison.OrdinalIgnoreCase) ||
            token.Equals("new-password", StringComparison.OrdinalIgnoreCase) ||
            token.Equals("current-password", StringComparison.OrdinalIgnoreCase) ||
            token.StartsWith("cc-", StringComparison.OrdinalIgnoreCase)) == true;

    private TextValueRule TextRule => new(EmptyCommitsNull);

    private partial string PrerenderValue() => TextRule.Render(ValueContract is { } contract ? contract.Value : Value);

    /// <inheritdoc />
    protected override Task OnParametersSetAsync()
    {
        if (!RendererInfo.IsInteractive || _disposed)
        {
            return Task.CompletedTask;
        }

        if (_binding is { } binding)
        {
            return binding.ReceiveAsync(ReadBindingParameters());
        }

        _baseline ??= ReadBindingParameters();
        return Task.CompletedTask;
    }

    /// <inheritdoc />
    protected override void OnAfterRender(bool firstRender)
    {
        base.OnAfterRender(firstRender);
        _shellRendered = RendererInfo.IsInteractive;
    }

    /// <inheritdoc />
    protected override Task OnAfterRenderAsync(bool firstRender)
    {
        if (_disposed || !_shellRendered)
        {
            return Task.CompletedTask;
        }

        if (_retryAfterRender)
        {
            _retryAfterRender = false;
            return RetryBindingAsync(_binding!);
        }

        if (_binding is { } binding)
        {
            return binding.PublishPresentationAsync();
        }

        if (firstRender && Services.GetService<AwcLibraryModule>() is { } library)
        {
            return ConnectLibraryAsync(library);
        }

        return Task.CompletedTask;
    }

    private async Task ConnectLibraryAsync(AwcLibraryModule library)
    {
        Exception? importFailure = null;

        async ValueTask<IJSObjectReference> ImportAsync()
        {
            try
            {
                return await library.GetAsync();
            }
            catch (Exception exception) when (exception is JSException or JSDisconnectedException or TaskCanceledException)
            {
                importFailure = exception;
                throw;
            }
        }

        try
        {
            await ConnectBindingAsync(ImportAsync, library.EnvironmentName, ScriptVerbosity.Warning);
        }
        catch (Exception exception) when (ReferenceEquals(exception, importFailure))
        {
            // The binding session has already closed. Early JS owns the asset diagnostic and retry.
        }
    }

    internal async Task ConnectBindingAsync(
        Func<ValueTask<IJSObjectReference>> getModule, string environment, ScriptVerbosity verbosity)
    {
        if (_disposed || _binding is not null)
        {
            return;
        }

        if (!_shellRendered || _baseline is not { } baseline)
        {
            throw new InvalidOperationException("Render the interactive MdTextField Shell before connecting.");
        }

        var binding = new BindingSession(this, baseline, BuildPresentation(), getModule, environment, verbosity);
        _binding = binding;
        _methodBinding?.TrySetResult(binding);
        _baseline = null;
        await binding.ReceiveAsync(ReadBindingParameters());
        if (await binding.OpenAsync() == ControlConnectResult.Duplicate && !_disposed)
        {
            ControlIdentity = IdentityAllocator.ReplaceRejected(ControlIdentity);
            await binding.ReceiveAsync(ReadBindingParameters());
            _retryAfterRender = true;
            StateHasChanged();
        }
    }

    private static async Task RetryBindingAsync(BindingSession binding)
    {
        await binding.PublishPresentationAsync();
        if (await binding.OpenAsync() == ControlConnectResult.Duplicate)
        {
            await binding.DisposeAsync();
        }
    }

    private BindingParameters ReadBindingParameters()
    {
        var expression = ReferenceEquals(ValueExpression, DefaultValueExpression) ? null : ValueExpression;
        var key = BindingKeys.From(expression, ControlIdentity.Id.ToString("N"), nameof(Value));
        var field = FieldIdentifier.Create(ValueExpression!);
        Func<string?, Task> change = ValueChanged.InvokeAsync;
        var contract = ValueContract;
        var contractBaseline = contract?.ReadBaseline();
        return new(key, Value, value => DeliverValue(value, field, change), contract,
            contractBaseline?.Value, contractBaseline?.Revision ?? 0, EditContext, expression is null ? null : field);
    }

    private Task DeliverValue(string? value, FieldIdentifier field, Func<string?, Task> change)
    {
        Value = value;
        try
        {
            return change(value);
        }
        finally
        {
            EditContext?.NotifyFieldChanged(field);
        }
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
        if (_bindingDisposal is { } disposal)
        {
            await disposal;
        }
    }

    private readonly record struct BindingParameters(
        BindingKey Key, string? Value, Func<string?, Task> Deliver, MdValueContract<string?>? Contract,
        string? ContractValue, long ContractRevision, EditContext? Form, FieldIdentifier? Field);

    private sealed class TextConverter(MdTextField field) : WireValueConverter<string?>
    {
        public override bool TryRead(JsonElement value, out string? result)
        {
            if (StringWireValueConverter.Instance.TryRead(value, out var draft))
            {
                result = field.TextRule.Commit(draft);
                return true;
            }

            result = null;
            return false;
        }

        public override JsonElement Write(string? value) =>
            StringWireValueConverter.Instance.Write(field.TextRule.Render(value));
    }
}
