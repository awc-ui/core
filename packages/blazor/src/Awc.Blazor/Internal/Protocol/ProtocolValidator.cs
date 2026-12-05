using System.Collections.Immutable;
using System.Globalization;
using System.Text.Json;

namespace Awc.Blazor.Internal.Protocol;

/// <summary>Which way a control-channel message travels.</summary>
internal enum ProtocolDirection
{
    ToScript,
    ToDotNet,
}

/// <summary>
/// Where a message broke the catalog. <see cref="Member"/> is <c>json</c>, <c>depth</c>, <c>message</c>,
/// <c>type</c>, <c>&lt;kind&gt;.&lt;member&gt;</c>, or <c>&lt;kind&gt;.*</c> for an unknown member, exactly as the
/// script's codec names it. Neither part ever carries a value.
/// </summary>
internal sealed record ProtocolProblem(string Member, string Text)
{
    public override string ToString() => Member + " " + Text;
}

/// <summary>
/// The catalog's wire rules (AD-22), applied to one JSON message. This mirrors the codec in
/// <c>client/src/protocol/codec.ts</c> rule for rule and check for check, so both name the same
/// member for the same input; the shared fixtures keep the two identical.
/// </summary>
/// <remarks>
/// The catalog is closed: an unknown <c>type</c>, an unknown member, or a missing member is rejected.
/// Member order is never significant. An optional member is absent, never null, and null reads as
/// absent; JSON-valued members and control values keep JSON null distinct from absent. Counters are
/// safe integers. Text members are non-empty. Every string, member names included, is well-formed
/// UTF-16. A member name may appear only once in any object (the script cannot see a duplicate after
/// <c>JSON.parse</c>, so only .NET checks it). Nesting is limited to <see cref="MaxDepth"/> by the
/// codec's <see cref="JsonDocumentOptions"/>.
/// </remarks>
internal static class ProtocolValidator
{
    /// <summary>The deepest a message may nest arrays and objects; the message object is level 1.</summary>
    internal const int MaxDepth = 32;

    /// <summary>Returns null when <paramref name="root"/> is a valid message for <paramref name="direction"/>; otherwise the first problem.</summary>
    internal static ProtocolProblem? Validate(JsonElement root, ProtocolDirection direction)
    {
        if (root.ValueKind != JsonValueKind.Object)
        {
            return new("message", "must be a JSON object");
        }

        var toScript = direction == ProtocolDirection.ToScript;
        var kinds = toScript ? ProtocolCatalog.ToScriptKinds : ProtocolCatalog.ToDotNetKinds;
        var named = MembersOf(root);
        if (!named.TryGetValue("type", out var typeElement) || !TryGetText(typeElement, out var type) || !kinds.Contains(type))
        {
            return new("type", toScript ? "must name a .NET-to-script message kind" : "must name a script-to-.NET message kind");
        }

        var members = new Members(type, root, named, "type");
        if (toScript)
        {
            ValidateToScript(type, members);
        }
        else
        {
            ValidateToDotNet(type, members);
        }

        members.End();
        return members.Error;
    }

    private static void ValidateToScript(string kind, Members m)
    {
        m.Counter("stateVersion", 1);
        switch (kind)
        {
            case "connected":
                m.Text("environment");
                m.Choice("verbosity", ProtocolCatalog.Verbosities);
                break;
            case "snapshot":
                m.Counter("generation", 0);
                m.Counter("revision", 0);
                m.Object("presentation");
                m.Children("children");
                break;
            case "value":
                m.Counter("generation", 0);
                m.Counter("revision", 0);
                m.WireValue("value");
                if (m.Choice("directive", ProtocolCatalog.ValueDirectives) == "ackOnly")
                {
                    m.Counter("sequence", 1);
                }
                else
                {
                    m.Forbid("sequence", "is allowed only with directive ackOnly");
                }

                break;
            case "outcome":
                m.Counter("sequence", 1);
                var outcome = m.Choice("kind", ProtocolCatalog.OutcomeKinds);
                if (outcome == "rejected")
                {
                    m.OptionalText("message");
                }
                else
                {
                    m.Forbid("message", "is allowed only with kind rejected");
                }

                var contract = m.OptionalCounter("bindingGeneration", 0);
                var revision = m.OptionalCounter("baseRevision", 0);
                if (contract != revision)
                {
                    m.Fail(contract ? "baseRevision" : "bindingGeneration", "is required with the other edit coordinate");
                }

                if (contract && revision && outcome == "accepted")
                {
                    m.OptionalWireValue("value");
                }
                else
                {
                    m.ForbidJson("value", "is allowed only with an accepted contract outcome");
                }

                break;
            case "submitDecision":
                m.Text("formKey");
                m.Choice("decision", ProtocolCatalog.SubmitDecisions);
                break;
            case "methodCall":
                m.Counter("correlationId", 1);
                m.Text("name");
                m.Array("args");
                break;
            default:
                throw new InvalidOperationException($"No validator for the .NET-to-script kind {kind}.");
        }
    }

    private static void ValidateToDotNet(string kind, Members m)
    {
        switch (kind)
        {
            case "edit":
                m.ControlId("controlId");
                m.Counter("bindingGeneration", 0);
                m.Counter("baseRevision", 0);
                m.Counter("sequence", 1);
                m.WireValue("value");
                m.OptionalChoice("intent", ["retry"]);
                break;
            case "command":
            case "notification":
                m.Text("name");
                m.Json("payload");
                m.OptionalText("childKey");
                break;
            case "nonEdit":
                var source = m.Choice("source", ProtocolCatalog.NonEditSources);
                m.WireValue("value");
                if (source == "structure")
                {
                    m.Counter("revision", 0);
                }
                else
                {
                    m.Forbid("revision", "is allowed only with source structure");
                }

                break;
            case "submitRequested":
                m.Text("formKey");
                m.OptionalControlId("submitter");
                m.SubmitWatermark();
                break;
            case "submitAbandoned":
                m.Text("formKey");
                break;
            case "methodResult":
                m.Counter("correlationId", 1);
                if (m.Choice("status", ProtocolCatalog.MethodResultStatuses) == "ok")
                {
                    m.Json("result");
                }
                else
                {
                    m.ForbidJson("result", "is allowed only with status ok");
                }

                break;
            case "diagnostic":
                if (m.Text("id") is { } id && !IsScriptDiagnosticId(id))
                {
                    m.Fail("id", "must be a script diagnostic id");
                }

                m.Texts("args");
                m.OptionalChoice("scope", ProtocolCatalog.DiagnosticScopes);
                break;
            default:
                throw new InvalidOperationException($"No validator for the script-to-.NET kind {kind}.");
        }
    }

    /// <summary>
    /// Finds a text member that is not well-formed UTF-16 before <see cref="ProtocolCodec"/> serializes
    /// <paramref name="message"/>: the writer would silently replace a lone surrogate with U+FFFD, which
    /// the script's codec never does. Lists each record's text and JSON-valued members, in the order the
    /// validator reads them; a new member of either kind must be added here.
    /// </summary>
    internal static ProtocolProblem? FindIllFormedText(object message) => message switch
    {
        ConnectedMessage m => Text("connected", "environment", m.Environment),
        SnapshotMessage m => Json("snapshot", "presentation", m.Presentation) ?? ChildrenText(m.Children),
        ValueMessage m => Json("value", "value", m.Value),
        OutcomeMessage m => Text("outcome", "message", m.Message) ?? Json("outcome", "value", m.Value),
        SubmitDecisionMessage m => Text("submitDecision", "formKey", m.FormKey),
        MethodCallMessage m => Text("methodCall", "name", m.Name) ?? Json("methodCall", "args", m.Args),
        EditMessage m => Text("edit", "controlId", m.ControlId) ?? Json("edit", "value", m.Value),
        CommandMessage m => Text("command", "name", m.Name) ?? Json("command", "payload", m.Payload) ?? Text("command", "childKey", m.ChildKey),
        NotificationMessage m => Text("notification", "name", m.Name) ?? Json("notification", "payload", m.Payload) ?? Text("notification", "childKey", m.ChildKey),
        NonEditMessage m => Json("nonEdit", "value", m.Value),
        SubmitRequestedMessage m => Text("submitRequested", "formKey", m.FormKey) ?? Text("submitRequested", "submitter", m.Submitter),
        SubmitAbandonedMessage m => Text("submitAbandoned", "formKey", m.FormKey),
        MethodResultMessage m => Json("methodResult", "result", m.Result),
        DiagnosticMessage m => Text("diagnostic", "id", m.Id) ?? TextList("diagnostic", "args", m.Args),
        _ => null,
    };

    private static ProtocolProblem? Text(string kind, string member, string? text) =>
        text is null || IsWellFormed(text) ? null : new(kind + "." + member, "is not well-formed UTF-16");

    private static ProtocolProblem? TextList(string kind, string member, IReadOnlyList<string>? texts) =>
        texts is not null && texts.Any(text => text is not null && !IsWellFormed(text)) ? new(kind + "." + member, "is not well-formed UTF-16") : null;

    private static ProtocolProblem? Json(string kind, string member, JsonElement value) =>
        value.ValueKind == JsonValueKind.Undefined || IsWellFormedJson(value) ? null : new(kind + "." + member, "is not well-formed UTF-16");

    private static ProtocolProblem? ChildrenText(IReadOnlyList<ChildEntry>? children)
    {
        for (var index = 0; children is not null && index < children.Count; index++)
        {
            var where = "children[" + index.ToString(CultureInfo.InvariantCulture) + "]";
            if (children[index] is { } child && (Text("snapshot", where + ".key", child.Key) ?? Json("snapshot", where + ".data", child.Data)) is { } problem)
            {
                return problem;
            }
        }

        return null;
    }

    /// <summary>True when <paramref name="text"/> has no lone surrogate.</summary>
    internal static bool IsWellFormed(string text)
    {
        for (var index = 0; index < text.Length; index++)
        {
            if (char.IsHighSurrogate(text[index]))
            {
                if (index + 1 >= text.Length || !char.IsLowSurrogate(text[index + 1]))
                {
                    return false;
                }

                index++;
            }
            else if (char.IsLowSurrogate(text[index]))
            {
                return false;
            }
        }

        return true;
    }

    // Every string and member name in value reads as well-formed UTF-16 (GetString throws on a lone surrogate escape).
    private static bool IsWellFormedJson(JsonElement value)
    {
        switch (value.ValueKind)
        {
            case JsonValueKind.Object:
                foreach (var property in value.EnumerateObject())
                {
                    if (!TryGetName(property, out _) || !IsWellFormedJson(property.Value))
                    {
                        return false;
                    }
                }

                return true;
            case JsonValueKind.Array:
                foreach (var item in value.EnumerateArray())
                {
                    if (!IsWellFormedJson(item))
                    {
                        return false;
                    }
                }

                return true;
            case JsonValueKind.String:
                return IsWellFormedString(value);
            default:
                return true;
        }
    }

    /// <summary>True for a Control identity: a GUID in "N" format, 32 lowercase hex digits (AD-8).</summary>
    internal static bool IsControlId(string? value)
    {
        if (value is not { Length: 32 })
        {
            return false;
        }

        foreach (var c in value)
        {
            if (!char.IsAsciiDigit(c) && c is not (>= 'a' and <= 'f'))
            {
                return false;
            }
        }

        return true;
    }

    // "AWC2" and three digits: the script unit's range (AD-17).
    private static bool IsScriptDiagnosticId(string value) =>
        value.Length == 7 && value.StartsWith("AWC2", StringComparison.Ordinal) &&
        char.IsAsciiDigit(value[4]) && char.IsAsciiDigit(value[5]) && char.IsAsciiDigit(value[6]);

    private static bool IsWellFormedString(JsonElement value)
    {
        try
        {
            value.GetString();
            return true;
        }
        catch (InvalidOperationException)
        {
            return false;
        }
    }

    private static bool TryGetName(JsonProperty property, out string name)
    {
        try
        {
            name = property.Name;
            return true;
        }
        catch (InvalidOperationException)
        {
            name = string.Empty;
            return false;
        }
    }

    // A non-empty string that is well-formed UTF-16.
    private static bool TryGetText(JsonElement value, out string text)
    {
        text = string.Empty;
        if (value.ValueKind != JsonValueKind.String)
        {
            return false;
        }

        try
        {
            text = value.GetString() ?? string.Empty;
        }
        catch (InvalidOperationException)
        {
            return false;
        }

        return text.Length > 0;
    }

    // The members of an object by name, the last one winning as in JSON.parse. JsonElement.TryGetProperty
    // throws when any name holds a lone surrogate escape; such a name is left out here, and End rejects it.
    private static Dictionary<string, JsonElement> MembersOf(JsonElement source)
    {
        var members = new Dictionary<string, JsonElement>(StringComparer.Ordinal);
        foreach (var property in source.EnumerateObject())
        {
            if (TryGetName(property, out var name))
            {
                members[name] = property.Value;
            }
        }

        return members;
    }

    private static bool IsFiniteNumber(JsonElement value) => value.TryGetDouble(out var number) && double.IsFinite(number);

    // Any JSON value with finite numbers, well-formed strings and names, and no repeated name in an object.
    private static bool IsJsonValue(JsonElement value)
    {
        switch (value.ValueKind)
        {
            case JsonValueKind.Object:
                var names = new HashSet<string>(StringComparer.Ordinal);
                foreach (var property in value.EnumerateObject())
                {
                    if (!TryGetName(property, out var name) || !names.Add(name) || !IsJsonValue(property.Value))
                    {
                        return false;
                    }
                }

                return true;
            case JsonValueKind.Array:
                foreach (var item in value.EnumerateArray())
                {
                    if (!IsJsonValue(item))
                    {
                        return false;
                    }
                }

                return true;
            case JsonValueKind.Number:
                return IsFiniteNumber(value);
            case JsonValueKind.String:
                return IsWellFormedString(value);
            case JsonValueKind.True:
            case JsonValueKind.False:
            case JsonValueKind.Null:
                return true;
            default:
                return false;
        }
    }

    // A control value in Core's representation: a well-formed string, boolean, finite number, null, or string array (AD-6).
    private static bool IsWireValue(JsonElement value)
    {
        switch (value.ValueKind)
        {
            case JsonValueKind.String:
                return IsWellFormedString(value);
            case JsonValueKind.True:
            case JsonValueKind.False:
            case JsonValueKind.Null:
                return true;
            case JsonValueKind.Number:
                return IsFiniteNumber(value);
            case JsonValueKind.Array:
                foreach (var item in value.EnumerateArray())
                {
                    if (item.ValueKind != JsonValueKind.String || !IsWellFormedString(item))
                    {
                        return false;
                    }
                }

                return true;
            default:
                return false;
        }
    }

    // Reads the members of one object, remembering which it read so End can reject the rest.
    // Records only the first problem, as the script's codec throws at its first.
    private sealed class Members(string kind, JsonElement source, Dictionary<string, JsonElement> named, params string[] known)
    {
        private readonly HashSet<string> _used = new(known, StringComparer.Ordinal);

        internal ProtocolProblem? Error { get; private set; }

        internal void Fail(string name, string text) => Error ??= new(kind + "." + name, text);

        private bool Take(string name, bool nullIsAbsent, out JsonElement value)
        {
            _used.Add(name);
            if (!named.TryGetValue(name, out value))
            {
                return false;
            }

            return !(nullIsAbsent && value.ValueKind == JsonValueKind.Null);
        }

        private bool Present(string name, bool nullIsAbsent, out JsonElement value)
        {
            if (Take(name, nullIsAbsent, out value))
            {
                return true;
            }

            Fail(name, "is missing");
            return false;
        }

        private void CheckCounter(string name, JsonElement value, long minimum)
        {
            if (value.ValueKind != JsonValueKind.Number || !value.TryGetDouble(out var number) ||
                !SafeIntegerConverter.IsSafeInteger(number) || number < minimum)
            {
                Fail(name, "must be a safe integer of at least " + minimum.ToString(CultureInfo.InvariantCulture));
            }
        }

        internal void Counter(string name, long minimum)
        {
            if (Present(name, true, out var value))
            {
                CheckCounter(name, value, minimum);
            }
        }

        internal bool OptionalCounter(string name, long minimum)
        {
            if (!Take(name, true, out var value))
            {
                return false;
            }

            CheckCounter(name, value, minimum);
            return true;
        }

        internal string? Text(string name)
        {
            if (!Present(name, true, out var value))
            {
                return null;
            }

            if (TryGetText(value, out var text))
            {
                return text;
            }

            Fail(name, "must be a non-empty, well-formed string");
            return null;
        }

        internal void OptionalText(string name)
        {
            if (Take(name, true, out var value) && !TryGetText(value, out _))
            {
                Fail(name, "must be a non-empty, well-formed string");
            }
        }

        internal void ControlId(string name)
        {
            if (Present(name, true, out var value) && !(TryGetText(value, out var text) && IsControlId(text)))
            {
                Fail(name, "must be 32 lowercase hex digits");
            }
        }

        internal void SubmitWatermark()
        {
            if (!Take("after", true, out var value))
            {
                return;
            }

            if (value.ValueKind != JsonValueKind.Object)
            {
                Fail("after", "must be a JSON object");
                return;
            }

            var after = new Members(kind + ".after", value, MembersOf(value));
            after.Counter("bindingGeneration", 0);
            after.Counter("baseRevision", 0);
            after.Counter("sequence", 1);
            after.End();
            Error ??= after.Error;
        }

        internal void OptionalControlId(string name)
        {
            if (Take(name, true, out var value) && !(TryGetText(value, out var text) && IsControlId(text)))
            {
                Fail(name, "must be 32 lowercase hex digits");
            }
        }

        internal string? Choice(string name, ImmutableArray<string> values)
        {
            if (!Present(name, true, out var value))
            {
                return null;
            }

            if (TryGetText(value, out var text) && values.Contains(text))
            {
                return text;
            }

            Fail(name, "must be one of " + string.Join(", ", values));
            return null;
        }

        internal void OptionalChoice(string name, ImmutableArray<string> values)
        {
            if (Take(name, true, out var value) && !(TryGetText(value, out var text) && values.Contains(text)))
            {
                Fail(name, "must be one of " + string.Join(", ", values));
            }
        }

        internal void Json(string name)
        {
            if (Present(name, false, out var value) && !IsJsonValue(value))
            {
                Fail(name, "must be a JSON value");
            }
        }

        internal void Object(string name)
        {
            if (Present(name, false, out var value) && !(value.ValueKind == JsonValueKind.Object && IsJsonValue(value)))
            {
                Fail(name, "must be a JSON object");
            }
        }

        internal void Array(string name)
        {
            if (Present(name, false, out var value) && !(value.ValueKind == JsonValueKind.Array && IsJsonValue(value)))
            {
                Fail(name, "must be a JSON array");
            }
        }

        internal void WireValue(string name)
        {
            if (Present(name, false, out var value) && !IsWireValue(value))
            {
                Fail(name, "must be a well-formed string, boolean, finite number, null, or array of strings");
            }
        }

        internal void OptionalWireValue(string name)
        {
            if (Take(name, false, out var value) && !IsWireValue(value))
            {
                Fail(name, "must be a well-formed string, boolean, finite number, null, or array of strings");
            }
        }

        internal void Texts(string name)
        {
            if (!Present(name, true, out var value))
            {
                return;
            }

            if (value.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in value.EnumerateArray())
                {
                    if (!TryGetText(item, out _))
                    {
                        Fail(name, "must be an array of non-empty strings");
                        return;
                    }
                }

                return;
            }

            Fail(name, "must be an array of non-empty strings");
        }

        internal void Children(string name)
        {
            if (!Take(name, true, out var value))
            {
                return;
            }

            if (value.ValueKind != JsonValueKind.Array)
            {
                Fail(name, "must be an array");
                return;
            }

            var keys = new HashSet<string>(StringComparer.Ordinal);
            var index = 0;
            foreach (var item in value.EnumerateArray())
            {
                var where = name + "[" + index.ToString(CultureInfo.InvariantCulture) + "]";
                index++;
                if (item.ValueKind != JsonValueKind.Object)
                {
                    Fail(where, "must be an object");
                    return;
                }

                var child = new Members(kind + "." + where, item, MembersOf(item));
                var key = child.Text("key");
                if (child.Error is null && key is not null && !keys.Add(key))
                {
                    Fail(name, "has a duplicate child key");
                    return;
                }

                child.Object("data");
                child.End();
                if (child.Error is not null)
                {
                    Error ??= child.Error;
                    return;
                }
            }
        }

        /// <summary>Rejects the member unless it is absent; null reads as absent.</summary>
        internal void Forbid(string name, string reason)
        {
            if (Take(name, true, out _))
            {
                Fail(name, reason);
            }
        }

        /// <summary>Rejects a JSON-valued member unless it is absent; null is a present value.</summary>
        internal void ForbidJson(string name, string reason)
        {
            if (Take(name, false, out _))
            {
                Fail(name, reason);
            }
        }

        /// <summary>Rejects an unknown member, then a repeated one, in document order.</summary>
        internal void End()
        {
            var seen = new HashSet<string>(StringComparer.Ordinal);
            foreach (var property in source.EnumerateObject())
            {
                if (!TryGetName(property, out var name) || !_used.Contains(name))
                {
                    Error ??= new(kind + ".*", "is an unknown member");
                    return;
                }

                if (!seen.Add(name))
                {
                    Error ??= new(name == "type" ? "type" : kind + "." + name, "appears more than once");
                    return;
                }
            }
        }
    }
}
