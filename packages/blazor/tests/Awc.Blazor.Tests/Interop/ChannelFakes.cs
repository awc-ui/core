using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Interop;

/// <summary>Stands in for the Library script module: records every call with its runtime arguments.</summary>
internal sealed class RecordingModule : IJSObjectReference
{
    internal List<(string Identifier, object?[] Args)> Calls { get; } = [];

    internal string? ProductConnectResult { get; set; } = "connected";

    internal Func<object?[], string?>? AnswerProductConnect { get; set; }

    internal Func<object?[], CancellationToken, ValueTask<string?>>? AwaitProductConnect { get; set; }

    internal Task? PendingReceive { get; set; }

    internal Task? PendingDisconnect { get; set; }

    internal int DisposeCalls { get; private set; }

    internal TaskCompletionSource? DisposedSignal { get; set; }

    /// <summary>Returns the exception the call with this identifier throws, or null.</summary>
    internal Func<string, Exception?> Fail { get; set; } = _ => null;

    public ValueTask<TValue> InvokeAsync<TValue>(string identifier, object?[]? args) =>
        InvokeAsync<TValue>(identifier, CancellationToken.None, args);

    public ValueTask<TValue> InvokeAsync<TValue>(string identifier, CancellationToken cancellationToken, object?[]? args)
    {
        Calls.Add((identifier, args ?? []));
        var failure = Fail(identifier);
        if (failure is not null)
        {
            return ValueTask.FromException<TValue>(failure);
        }

        if (identifier == "connect" && typeof(TValue) == typeof(string))
        {
            if (AwaitProductConnect is { } pending)
            {
                return CastProductResult<TValue>(pending(args ?? [], cancellationToken));
            }

            return ValueTask.FromResult((TValue)(object)(AnswerProductConnect is { } answer ? answer(args ?? []) : ProductConnectResult)!);
        }

        var pendingReply = identifier switch
        {
            "receive" => PendingReceive,
            "disconnect" => PendingDisconnect,
            _ => null,
        };
        return pendingReply is null ? ValueTask.FromResult(default(TValue)!) : CompleteCall<TValue>(pendingReply);
    }

    private static async ValueTask<TValue> CompleteCall<TValue>(Task pending)
    {
        await pending;
        return default!;
    }

    private static async ValueTask<TValue> CastProductResult<TValue>(ValueTask<string?> pending) =>
        (TValue)(object)(await pending)!;

    public ValueTask<IJSObjectReference> InvokeConstructorAsync(string identifier, object?[]? args) => throw new NotSupportedException();

    public ValueTask<IJSObjectReference> InvokeConstructorAsync(string identifier, CancellationToken cancellationToken, object?[]? args) =>
        throw new NotSupportedException();

    public ValueTask<TValue> GetValueAsync<TValue>(string identifier) => throw new NotSupportedException();

    public ValueTask<TValue> GetValueAsync<TValue>(string identifier, CancellationToken cancellationToken) => throw new NotSupportedException();

    public ValueTask SetValueAsync<TValue>(string identifier, TValue value) => throw new NotSupportedException();

    public ValueTask SetValueAsync<TValue>(string identifier, TValue value, CancellationToken cancellationToken) =>
        throw new NotSupportedException();

    public ValueTask DisposeAsync()
    {
        DisposeCalls++;
        DisposedSignal?.TrySetResult();
        return Fail("dispose") is { } failure ? ValueTask.FromException(failure) : ValueTask.CompletedTask;
    }

    /// <summary>The interop.json kind of one runtime argument.</summary>
    internal static string KindOf(object? argument) => argument switch
    {
        string => "string",
        bool => "boolean",
        System.Text.Json.JsonElement { ValueKind: System.Text.Json.JsonValueKind.Object } => "object",
        int or long or double => "number",
        DotNetObjectReference<JsControlChannel> => "dotNetObjectReference",
        _ => "unsupported " + (argument?.GetType().Name ?? "null"),
    };
}

/// <summary>Records each message and answers with the queued reply, or null.</summary>
internal sealed class ScriptedHandler : IControlChannelHandler
{
    internal List<ToDotNetMessage> Received { get; } = [];

    internal Queue<ToScriptMessage?> Replies { get; } = new();

    internal Func<ToDotNetMessage, ValueTask<ToScriptMessage?>>? Respond { get; set; }

    public ValueTask<ToScriptMessage?> HandleAsync(ToDotNetMessage message)
    {
        Received.Add(message);
        if (Respond is not null)
        {
            return Respond(message);
        }

        return ValueTask.FromResult(Replies.TryDequeue(out var reply) ? reply : null);
    }
}

internal sealed class RecordingDiagnostics : IAwcDiagnostics
{
    internal List<(AwcDiagnosticDescriptor Descriptor, object[] Args)> Reports { get; } = [];

    internal Action<AwcDiagnosticDescriptor>? BeforeReport { get; init; }

    public void Report(AwcDiagnosticDescriptor descriptor, params object[] args)
    {
        BeforeReport?.Invoke(descriptor);
        Reports.Add((descriptor, args));
    }
}

internal sealed class RecordingLibraryRuntime(IJSObjectReference module) : IJSRuntime
{
    public List<string> Imports { get; } = [];

    public ValueTask<T> InvokeAsync<T>(string identifier, object?[]? args)
    {
        Assert.Equal("import", identifier);
        Imports.Add(Assert.IsType<string>(Assert.Single(args!)));
        return ValueTask.FromResult(Assert.IsAssignableFrom<T>(module));
    }

    public ValueTask<T> InvokeAsync<T>(string identifier, CancellationToken cancellationToken, object?[]? args) =>
        InvokeAsync<T>(identifier, args);
}
