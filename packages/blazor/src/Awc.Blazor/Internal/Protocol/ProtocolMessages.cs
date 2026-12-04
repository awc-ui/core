using System.Collections.Immutable;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Awc.Blazor.Internal.Protocol;

// The closed AD-22 control-channel catalog, .NET side (AD-6, AD-22).
//
// These records are written by hand and kept identical to the TypeScript types
// in client/src/protocol/messages.ts only by the golden fixtures in
// packages/blazor/protocol/fixtures/, which both test suites replay. Change the
// catalog only through a frozen-interface change (AD-20): edit both sides and the
// fixtures together. (De)serialize only through ProtocolCodec.
//
// Counters are safe integers (at most 2^53 - 1): StateVersion, Sequence and
// CorrelationId are at least 1; Generation, Revision, BindingGeneration and
// BaseRevision are at least 0. JSON-valued members are JsonElement; an absent
// optional one is default (ValueKind.Undefined), never null.

/// <summary>The protocol version and the closed kind and enum lists (equal to <c>protocol/fixtures/catalog.json</c>).</summary>
internal static class ProtocolCatalog
{
    internal static int Version { get; } =
        Compatibility.AwcCompatibilitySet.Expected(typeof(ProtocolCatalog).Assembly).Protocol;

    internal static ImmutableArray<string> ToScriptKinds { get; } =
        ["connected", "snapshot", "value", "outcome", "submitDecision", "methodCall"];

    internal static ImmutableArray<string> ToDotNetKinds { get; } =
        ["edit", "command", "notification", "nonEdit", "submitRequested", "submitAbandoned", "methodResult", "diagnostic"];

    internal static ImmutableArray<string> Verbosities { get; } = ["error", "warning", "information", "debug", "none"];

    internal static ImmutableArray<string> ValueDirectives { get; } = ["apply", "ackOnly"];

    internal static ImmutableArray<string> OutcomeKinds { get; } =
        ["accepted", "rejected", "superseded", "cancelled", "disposed", "retryable"];

    internal static ImmutableArray<string> SubmitDecisions { get; } = ["release", "hold"];

    internal static ImmutableArray<string> NonEditSources { get; } = ["formReset", "stateRestore", "coreMethod", "structure"];

    internal static ImmutableArray<string> MethodResultStatuses { get; } = ["ok", "notReady", "error"];

    internal static ImmutableArray<string> DiagnosticScopes { get; } = ["page"];
}

/// <summary>A message from .NET to the script. The channel stamps <see cref="StateVersion"/>.</summary>
[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(ConnectedMessage), "connected")]
[JsonDerivedType(typeof(SnapshotMessage), "snapshot")]
[JsonDerivedType(typeof(ValueMessage), "value")]
[JsonDerivedType(typeof(OutcomeMessage), "outcome")]
[JsonDerivedType(typeof(SubmitDecisionMessage), "submitDecision")]
[JsonDerivedType(typeof(MethodCallMessage), "methodCall")]
internal abstract record ToScriptMessage
{
    /// <summary>Per-control and monotonic; the script ignores a message at or below the last one it applied.</summary>
    public long StateVersion { get; init; }
}

/// <summary>A message from the script to .NET.</summary>
[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(EditMessage), "edit")]
[JsonDerivedType(typeof(CommandMessage), "command")]
[JsonDerivedType(typeof(NotificationMessage), "notification")]
[JsonDerivedType(typeof(NonEditMessage), "nonEdit")]
[JsonDerivedType(typeof(SubmitRequestedMessage), "submitRequested")]
[JsonDerivedType(typeof(SubmitAbandonedMessage), "submitAbandoned")]
[JsonDerivedType(typeof(MethodResultMessage), "methodResult")]
[JsonDerivedType(typeof(DiagnosticMessage), "diagnostic")]
internal abstract record ToDotNetMessage;

[JsonConverter(typeof(JsonStringEnumConverter<ScriptVerbosity>))]
internal enum ScriptVerbosity
{
    [JsonStringEnumMemberName("error")] Error,
    [JsonStringEnumMemberName("warning")] Warning,
    [JsonStringEnumMemberName("information")] Information,
    [JsonStringEnumMemberName("debug")] Debug,
    [JsonStringEnumMemberName("none")] None,
}

[JsonConverter(typeof(JsonStringEnumConverter<ValueDirective>))]
internal enum ValueDirective
{
    [JsonStringEnumMemberName("apply")] Apply,
    [JsonStringEnumMemberName("ackOnly")] AckOnly,
}

[JsonConverter(typeof(JsonStringEnumConverter<OutcomeKind>))]
internal enum OutcomeKind
{
    [JsonStringEnumMemberName("accepted")] Accepted,
    [JsonStringEnumMemberName("rejected")] Rejected,
    [JsonStringEnumMemberName("superseded")] Superseded,
    [JsonStringEnumMemberName("cancelled")] Cancelled,
    [JsonStringEnumMemberName("disposed")] Disposed,
    [JsonStringEnumMemberName("retryable")] Retryable,
}

[JsonConverter(typeof(JsonStringEnumConverter<SubmitDecision>))]
internal enum SubmitDecision
{
    [JsonStringEnumMemberName("release")] Release,
    [JsonStringEnumMemberName("hold")] Hold,
}

[JsonConverter(typeof(JsonStringEnumConverter<NonEditSource>))]
internal enum NonEditSource
{
    [JsonStringEnumMemberName("formReset")] FormReset,
    [JsonStringEnumMemberName("stateRestore")] StateRestore,
    [JsonStringEnumMemberName("coreMethod")] CoreMethod,
    [JsonStringEnumMemberName("structure")] Structure,
}

[JsonConverter(typeof(JsonStringEnumConverter<MethodResultStatus>))]
internal enum MethodResultStatus
{
    [JsonStringEnumMemberName("ok")] Ok,
    [JsonStringEnumMemberName("notReady")] NotReady,
    [JsonStringEnumMemberName("error")] Error,
}

[JsonConverter(typeof(JsonStringEnumConverter<DiagnosticScope>))]
internal enum DiagnosticScope
{
    [JsonStringEnumMemberName("page")] Page,
}

/// <summary>One registration-only child in a snapshot, in order (AD-4). <paramref name="Data"/> is a JSON object.</summary>
internal sealed record ChildEntry(string Key, JsonElement Data);

// .NET -> script.

/// <summary>Sent once, by <c>JsControlChannel.ConnectAsync</c>, with state version 1.</summary>
internal sealed record ConnectedMessage(string Environment, ScriptVerbosity Verbosity) : ToScriptMessage;

/// <summary><paramref name="Presentation"/> is a JSON object; <paramref name="Children"/> have unique keys.</summary>
internal sealed record SnapshotMessage(
    long Generation,
    long Revision,
    JsonElement Presentation,
    IReadOnlyList<ChildEntry>? Children = null) : ToScriptMessage;

/// <summary><paramref name="Sequence"/> is present exactly when <paramref name="Directive"/> is <see cref="ValueDirective.AckOnly"/>.</summary>
internal sealed record ValueMessage(
    long Generation,
    long Revision,
    JsonElement Value,
    ValueDirective Directive,
    long? Sequence = null) : ToScriptMessage;

/// <summary>Contract outcomes carry both edit coordinates. An accepted contract outcome can carry its normalized value.</summary>
internal sealed record OutcomeMessage(
    long Sequence, OutcomeKind Kind, string? Message = null, long? BindingGeneration = null, long? BaseRevision = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingDefault)] JsonElement Value = default) : ToScriptMessage;

internal sealed record SubmitDecisionMessage(string FormKey, SubmitDecision Decision) : ToScriptMessage;

/// <summary><paramref name="Args"/> is a JSON array.</summary>
internal sealed record MethodCallMessage(long CorrelationId, string Name, JsonElement Args) : ToScriptMessage;

// Script -> .NET.

/// <summary>The AD-6 Edit envelope. <paramref name="ControlId"/> is 32 lowercase hex digits.</summary>
internal sealed record EditMessage(
    string ControlId,
    long BindingGeneration,
    long BaseRevision,
    long Sequence,
    JsonElement Value,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Intent = null) : ToDotNetMessage;

internal sealed record CommandMessage(string Name, JsonElement Payload, string? ChildKey = null) : ToDotNetMessage;

internal sealed record NotificationMessage(string Name, JsonElement Payload, string? ChildKey = null) : ToDotNetMessage;

/// <summary><paramref name="Revision"/> is present exactly when <paramref name="Source"/> is <see cref="NonEditSource.Structure"/> (AD-7).</summary>
internal sealed record NonEditMessage(NonEditSource Source, JsonElement Value, long? Revision = null) : ToDotNetMessage;

/// <summary>The coordinates of the latest Edit issued before a control requested a submit.</summary>
internal sealed record SubmitWatermark(long BindingGeneration, long BaseRevision, long Sequence);

/// <summary><paramref name="Submitter"/> is the Control identity of the Md submitter, when there is one.</summary>
internal sealed record SubmitRequestedMessage(string FormKey, string? Submitter = null, SubmitWatermark? After = null)
    : ToDotNetMessage;

/// <summary>Cancels the matching submit attempt on the receiving control channel.</summary>
internal sealed record SubmitAbandonedMessage(string FormKey) : ToDotNetMessage;

/// <summary>
/// <paramref name="Result"/> is present exactly when <paramref name="Status"/> is <see cref="MethodResultStatus.Ok"/>
/// (JSON null for a void method); absent is <c>default</c>.
/// </summary>
internal sealed record MethodResultMessage(
    long CorrelationId,
    MethodResultStatus Status,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingDefault)] JsonElement Result = default) : ToDotNetMessage;

/// <summary>
/// A script diagnostic: its ID and its arguments in registry order, counts as decimal strings.
/// <paramref name="Scope"/> is <see cref="DiagnosticScope.Page"/> for one reported for no control (Story 1.15).
/// </summary>
internal sealed record DiagnosticMessage(string Id, IReadOnlyList<string> Args, DiagnosticScope? Scope = null) : ToDotNetMessage;
