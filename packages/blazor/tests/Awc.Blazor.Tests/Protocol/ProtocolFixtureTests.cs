using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;
using Awc.Blazor.Internal.Protocol;
using Xunit;

namespace Awc.Blazor.Tests.Protocol;

// Story 1.14 (AD-6, AD-22): the .NET side replays the golden fixtures that the
// script suite (tests/client/protocol-fixtures.test.mjs) replays too. They are the
// only thing that keeps the C# records and the TypeScript codec identical.
public sealed class ProtocolFixtureTests
{
    private static readonly JsonElement Catalog = ProtocolFixtures.Read("catalog.json");

    // Each C# enum, its ProtocolCatalog list, and its name in catalog.json.
    private static readonly (string Name, Type Enum, IReadOnlyList<string> Values)[] Enums =
    [
        ("verbosity", typeof(ScriptVerbosity), ProtocolCatalog.Verbosities),
        ("valueDirective", typeof(ValueDirective), ProtocolCatalog.ValueDirectives),
        ("outcomeKind", typeof(OutcomeKind), ProtocolCatalog.OutcomeKinds),
        ("submitDecision", typeof(SubmitDecision), ProtocolCatalog.SubmitDecisions),
        ("nonEditSource", typeof(NonEditSource), ProtocolCatalog.NonEditSources),
        ("methodResultStatus", typeof(MethodResultStatus), ProtocolCatalog.MethodResultStatuses),
        ("diagnosticScope", typeof(DiagnosticScope), ProtocolCatalog.DiagnosticScopes),
    ];

    private static void SameList(IEnumerable<string> actual, IEnumerable<string> expected, string label)
    {
        var actualList = actual.ToArray();
        var expectedList = expected.ToArray();
        var missing = expectedList.Except(actualList, StringComparer.Ordinal).ToArray();
        var extra = actualList.Except(expectedList, StringComparer.Ordinal).ToArray();
        Assert.True(
            actualList.SequenceEqual(expectedList, StringComparer.Ordinal),
            $"{label} differ from catalog.json (missing: {(missing.Length == 0 ? "none" : string.Join(", ", missing))}; extra: {(extra.Length == 0 ? "none" : string.Join(", ", extra))})");
    }

    private static string[] Discriminators(System.Text.Json.Serialization.Metadata.JsonTypeInfo typeInfo)
    {
        Assert.NotNull(typeInfo.PolymorphismOptions);
        Assert.Equal("type", typeInfo.PolymorphismOptions.TypeDiscriminatorPropertyName);
        return typeInfo.PolymorphismOptions.DerivedTypes.Select(derived => (string)derived.TypeDiscriminator!).ToArray();
    }

    private static string[] WireNames(Type enumType) =>
        enumType.GetFields(BindingFlags.Public | BindingFlags.Static)
            .OrderBy(field => Convert.ToInt32(field.GetValue(null), System.Globalization.CultureInfo.InvariantCulture))
            .Select(field => field.GetCustomAttribute<JsonStringEnumMemberNameAttribute>()?.Name ?? "(no wire name: " + field.Name + ")")
            .ToArray();

    private static ToScriptMessage ParseToScript(string json)
    {
        Assert.True(ProtocolCodec.TryParseToScript(json, out var message), "rejected: " + json);
        return message;
    }

    private static ToDotNetMessage ParseToDotNet(string json)
    {
        Assert.True(ProtocolCodec.TryParseToDotNet(json, out var message), "rejected: " + json);
        return message;
    }

    [Fact]
    public void ProtocolVersionKindListsAndEnumValuesEqualTheCatalog()
    {
        Assert.True(Catalog.GetProperty("protocol").GetInt32() == ProtocolCatalog.Version, "ProtocolCatalog.Version differs from catalog.json");
        SameList(ProtocolCatalog.ToScriptKinds, ProtocolFixtures.Strings(Catalog.GetProperty("toScript")), ".NET-to-script kinds");
        SameList(ProtocolCatalog.ToDotNetKinds, ProtocolFixtures.Strings(Catalog.GetProperty("toDotNet")), "script-to-.NET kinds");

        // The serializer's polymorphic registrations are the same lists.
        SameList(Discriminators(ProtocolJsonContext.Default.ToScriptMessage), ProtocolCatalog.ToScriptKinds, ".NET-to-script [JsonDerivedType] kinds");
        SameList(Discriminators(ProtocolJsonContext.Default.ToDotNetMessage), ProtocolCatalog.ToDotNetKinds, "script-to-.NET [JsonDerivedType] kinds");

        var catalogEnums = Catalog.GetProperty("enums");
        SameList(Enums.Select(item => item.Name), catalogEnums.EnumerateObject().Select(property => property.Name), "enum names");
        foreach (var (name, enumType, values) in Enums)
        {
            var expected = ProtocolFixtures.Strings(catalogEnums.GetProperty(name));
            SameList(values, expected, $"ProtocolCatalog values of enum {name}");
            SameList(WireNames(enumType), expected, $"wire names of {enumType.Name}");
        }
    }

    [Fact]
    public void EveryCatalogKindHasAFixtureFileWithValidMessagesOfThatKind()
    {
        var kinds = ProtocolCatalog.ToScriptKinds.Select(kind => (Kind: kind, Direction: "toScript"))
            .Concat(ProtocolCatalog.ToDotNetKinds.Select(kind => (Kind: kind, Direction: "toDotNet")));
        foreach (var (kind, direction) in kinds)
        {
            Assert.True(File.Exists(Path.Combine(ProtocolFixtures.Root, "messages", kind + ".json")), $"kind {kind} has no fixture file messages/{kind}.json");
            var document = ProtocolFixtures.Read($"messages/{kind}.json");
            Assert.True(document.GetProperty("type").GetString() == kind, $"messages/{kind}.json declares another type");
            Assert.True(document.GetProperty("direction").GetString() == direction, $"kind {kind} is in the wrong direction");
            var valid = document.GetProperty("valid").EnumerateArray().ToArray();
            Assert.True(valid.Length > 0, $"kind {kind} has no valid fixture");
            Assert.All(valid, entry => Assert.Equal(kind, entry.GetProperty("message").GetProperty("type").GetString()));
            Assert.True(document.GetProperty("invalid").GetArrayLength() > 0, $"kind {kind} has no invalid fixture");
        }

        var expectedFiles = ProtocolCatalog.ToScriptKinds.Concat(ProtocolCatalog.ToDotNetKinds).Select(kind => kind + ".json").Append("envelope.json").ToHashSet(StringComparer.Ordinal);
        Assert.All(ProtocolFixtures.MessageFiles(), file => Assert.True(expectedFiles.Contains(file), $"messages/{file} names no catalog kind"));
    }

    [Fact]
    public void EveryValidFixtureParsesToItsRecordAndReserializesToStructurallyEqualJson()
    {
        var discriminators = ProtocolJsonContext.Default.ToScriptMessage.PolymorphismOptions!.DerivedTypes
            .Concat(ProtocolJsonContext.Default.ToDotNetMessage.PolymorphismOptions!.DerivedTypes)
            .ToDictionary(derived => (string)derived.TypeDiscriminator!, derived => derived.DerivedType, StringComparer.Ordinal);
        var failures = new List<string>();
        var entries = ProtocolFixtures.Valid();
        Assert.NotEmpty(entries);
        foreach (var entry in entries)
        {
            var json = entry.Message.GetRawText();
            object? record;
            string? output;
            if (entry.Direction == ProtocolDirection.ToScript)
            {
                record = ProtocolCodec.TryParseToScript(json, out var message) ? message : null;
                output = message is null ? null : ProtocolCodec.Serialize(message);
            }
            else
            {
                record = ProtocolCodec.TryParseToDotNet(json, out var message) ? message : null;
                output = message is null ? null : ProtocolCodec.Serialize(message);
            }

            if (record is null || output is null)
            {
                using var document = JsonDocument.Parse(json);
                failures.Add($"{entry}: rejected ({ProtocolValidator.Validate(document.RootElement, entry.Direction)?.ToString() ?? "by the serializer"})");
            }
            else if (record.GetType() != discriminators[entry.Message.GetProperty("type").GetString()!])
            {
                failures.Add($"{entry}: parsed to {record.GetType().Name}");
            }
            else if (!ProtocolFixtures.JsonEquals(output, entry.Expected))
            {
                failures.Add($"{entry}: re-serialized to {output}");
            }
        }

        Assert.Empty(failures);
    }

    [Fact]
    public void EveryInvalidFixtureIsRejectedWithoutThrowingAndNamesTheExpectedMember()
    {
        var failures = new List<string>();
        var entries = ProtocolFixtures.Invalid();
        Assert.NotEmpty(entries);
        Assert.Contains(entries, entry => entry.DotNetOnly);
        foreach (var entry in entries)
        {
            ProtocolProblem? problem;
            var parsed = entry.Direction == ProtocolDirection.ToScript
                ? ProtocolCodec.TryParseToScript(entry.Json, out var toScript, out problem) || toScript is not null
                : ProtocolCodec.TryParseToDotNet(entry.Json, out var toDotNet, out problem) || toDotNet is not null;
            if (entry.Member is null)
            {
                failures.Add($"{entry}: has no expected member");
            }
            else if (parsed)
            {
                failures.Add($"{entry}: accepted");
            }
            else if (problem!.Member != entry.Member)
            {
                failures.Add($"{entry}: named {problem.Member}, expected {entry.Member}");
            }
        }

        Assert.Empty(failures);
    }

    [Fact]
    public void EveryEnumValueHasAValidFixture()
    {
        var records = ProtocolFixtures.Valid()
            .Select(entry => entry.Direction == ProtocolDirection.ToScript
                ? (object)ParseToScript(entry.Message.GetRawText())
                : ParseToDotNet(entry.Message.GetRawText()))
            .ToArray();
        foreach (var (name, enumType, _) in Enums)
        {
            var seen = records
                .SelectMany(record => record.GetType().GetProperties()
                    .Where(property => (Nullable.GetUnderlyingType(property.PropertyType) ?? property.PropertyType) == enumType)
                    .Select(property => property.GetValue(record)))
                .ToHashSet();
            var missing = Enum.GetValues(enumType).Cast<object>().Where(value => !seen.Contains(value)).ToArray();
            Assert.True(missing.Length == 0, $"enum {name} has values without a valid fixture: {string.Join(", ", missing)}");
        }
    }

    [Fact]
    public void MemberOrderIsNeverSignificant()
    {
        foreach (var direction in new[] { ProtocolDirection.ToScript, ProtocolDirection.ToDotNet })
        {
            Assert.Contains(ProtocolFixtures.Valid(), entry =>
                entry.Direction == direction && entry.Message.EnumerateObject().Last().Name == "type");
        }
    }

    [Fact]
    public void AbsentOptionalMembersAreDefaultAndJsonNullStaysNull()
    {
        var notReady = Assert.IsType<MethodResultMessage>(ParseToDotNet("""{"type":"methodResult","correlationId":2,"status":"notReady"}"""));
        Assert.Equal(JsonValueKind.Undefined, notReady.Result.ValueKind);
        var voidResult = Assert.IsType<MethodResultMessage>(ParseToDotNet("""{"type":"methodResult","correlationId":1,"status":"ok","result":null}"""));
        Assert.Equal(JsonValueKind.Null, voidResult.Result.ValueKind);
        Assert.True(ProtocolFixtures.JsonEquals(ProtocolCodec.Serialize(voidResult), Json("""{"type":"methodResult","correlationId":1,"status":"ok","result":null}""")));

        var snapshot = Assert.IsType<SnapshotMessage>(ParseToScript("""{"type":"snapshot","stateVersion":2,"generation":0,"revision":0,"presentation":{},"children":null}"""));
        Assert.Null(snapshot.Children);
        var command = Assert.IsType<CommandMessage>(ParseToDotNet("""{"type":"command","name":"click","payload":null,"childKey":null}"""));
        Assert.Null(command.ChildKey);
        Assert.Equal(JsonValueKind.Null, command.Payload.ValueKind);
        var value = Assert.IsType<ValueMessage>(ParseToScript("""{"type":"value","stateVersion":3,"generation":0,"revision":0,"value":null,"directive":"apply","sequence":null}"""));
        Assert.Null(value.Sequence);
        Assert.Equal(JsonValueKind.Null, value.Value.ValueKind);
    }

    [Fact]
    public void ACounterReadsByItsNumericValueAsTheScriptDoes()
    {
        // JSON.parse cannot see a number's spelling, so .NET reads counters by value too.
        var outcome = Assert.IsType<OutcomeMessage>(ParseToScript("""{"type":"outcome","stateVersion":1.0,"sequence":1e0,"kind":"accepted"}"""));
        Assert.Equal((1L, 1L), (outcome.StateVersion, outcome.Sequence));
        var edit = Assert.IsType<EditMessage>(ParseToDotNet("""{"type":"edit","controlId":"0123456789abcdef0123456789abcdef","bindingGeneration":-0,"baseRevision":0,"sequence":10e-1,"value":"a"}"""));
        Assert.Equal((0L, 1L), (edit.BindingGeneration, edit.Sequence));
        Assert.True(ProtocolFixtures.JsonEquals(ProtocolCodec.Serialize(outcome), Json("""{"type":"outcome","stateVersion":1,"sequence":1,"kind":"accepted"}""")));
    }

    [Fact]
    public void TryParseNeverThrowsAndNamesWhereItFailed()
    {
        var deep = """{"type":"command","name":"x","payload":""" + new string('[', 200) + new string(']', 200) + "}";
        var cases = new (string? Json, string Member)[]
        {
            (null, "json"),
            ("", "json"),
            (deep, "depth"),
            ("[" + new string('[', 100000), "json"),
            ("{\"type\":\"command\",\"name\":\"\uD800\",\"payload\":1}", "command.name"),
            ("{\"type\":\"command\",\"name\":\"x\",\"payload\":\"\uDC00\"}", "command.payload"),
            ("{\"type\":\"command\",\"name\":\"x\",\"payload\":1,\"\\ud800\":1}", "command.*"),
            ("{\"type\":\"command\",\"name\":\"x\",\"payload\":1}\uD800", "json"),
        };
        foreach (var (json, member) in cases)
        {
            Assert.False(ProtocolCodec.TryParseToDotNet(json, out var toDotNet, out var problem));
            Assert.Null(toDotNet);
            Assert.Equal(member, problem.Member);
            Assert.False(ProtocolCodec.TryParseToScript(json, out var toScript));
            Assert.Null(toScript);
        }
    }

    [Fact]
    public void TheDepthLimitIsTheScriptsThirtyTwoLevels()
    {
        Assert.Equal(32, ProtocolValidator.MaxDepth);
        static string Payload(int levels) => """{"type":"command","name":"x","payload":""" + new string('[', levels) + new string(']', levels) + "}";
        Assert.True(ProtocolCodec.TryParseToDotNet(Payload(31), out _));
        Assert.False(ProtocolCodec.TryParseToDotNet(Payload(32), out _, out var problem));
        Assert.Equal("depth", problem.Member);

        var tooDeep = new SnapshotMessage(0, 0, Json(string.Concat(Enumerable.Repeat("{\"a\":", 31)) + "{}" + new string('}', 31))) { StateVersion = 1 };
        var exception = Assert.Throws<ProtocolViolationException>(() => ProtocolCodec.Serialize(tooDeep));
        Assert.Equal("depth", exception.Problem.Member);
    }

    private static readonly Dictionary<string, ToScriptMessage> InvalidToScript = new(StringComparer.Ordinal)
    {
        ["unstamped"] = new OutcomeMessage(1, OutcomeKind.Accepted),
        ["empty environment"] = new ConnectedMessage("", ScriptVerbosity.Debug) { StateVersion = 1 },
        ["null environment"] = new ConnectedMessage(null!, ScriptVerbosity.Debug) { StateVersion = 1 },
        ["undefined verbosity"] = new ConnectedMessage("Development", (ScriptVerbosity)42) { StateVersion = 1 },
        ["negative generation"] = new SnapshotMessage(-1, 0, Json("{}")) { StateVersion = 1 },
        ["counter above 2^53-1"] = new SnapshotMessage(9007199254740992, 0, Json("{}")) { StateVersion = 1 },
        ["unset presentation"] = new SnapshotMessage(0, 0, default) { StateVersion = 1 },
        ["array presentation"] = new SnapshotMessage(0, 0, Json("[]")) { StateVersion = 1 },
        ["duplicate child key"] = new SnapshotMessage(0, 0, Json("{}"), [new("a", Json("{}")), new("a", Json("{}"))]) { StateVersion = 1 },
        ["child data not an object"] = new SnapshotMessage(0, 0, Json("{}"), [new("a", Json("1"))]) { StateVersion = 1 },
        ["ackOnly without sequence"] = new ValueMessage(0, 0, Json("\"a\""), ValueDirective.AckOnly) { StateVersion = 1 },
        ["apply with sequence"] = new ValueMessage(0, 0, Json("\"a\""), ValueDirective.Apply, 1) { StateVersion = 1 },
        ["unset value"] = new ValueMessage(0, 0, default, ValueDirective.Apply) { StateVersion = 1 },
        ["object value"] = new ValueMessage(0, 0, Json("{}"), ValueDirective.Apply) { StateVersion = 1 },
        ["message with accepted"] = new OutcomeMessage(1, OutcomeKind.Accepted, "No.") { StateVersion = 1 },
        ["sequence 0"] = new OutcomeMessage(0, OutcomeKind.Accepted) { StateVersion = 1 },
        ["empty form key"] = new SubmitDecisionMessage("", SubmitDecision.Hold) { StateVersion = 1 },
        ["args not an array"] = new MethodCallMessage(1, "focus", Json("{}")) { StateVersion = 1 },
    };

    private static readonly Dictionary<string, ToDotNetMessage> InvalidToDotNet = new(StringComparer.Ordinal)
    {
        ["uppercase controlId"] = new EditMessage("0123456789ABCDEF0123456789ABCDEF", 0, 0, 1, Json("\"a\"")),
        ["sequence 0"] = new EditMessage("0123456789abcdef0123456789abcdef", 0, 0, 0, Json("\"a\"")),
        ["unset payload"] = new CommandMessage("click", default),
        ["empty childKey"] = new NotificationMessage("mdFocus", Json("null"), ""),
        ["structure without revision"] = new NonEditMessage(NonEditSource.Structure, Json("1")),
        ["formReset with revision"] = new NonEditMessage(NonEditSource.FormReset, Json("\"\""), 1),
        ["GUID D submitter"] = new SubmitRequestedMessage("checkout", "fedcba98-7654-3210-fedc-ba9876543210"),
        ["ok without result"] = new MethodResultMessage(1, MethodResultStatus.Ok),
        ["error with result"] = new MethodResultMessage(1, MethodResultStatus.Error, Json("null")),
        ["library diagnostic id"] = new DiagnosticMessage("AWC1001", []),
        ["null args"] = new DiagnosticMessage("AWC2001", null!),
    };

    public static TheoryData<string> InvalidToScriptReasons => new(InvalidToScript.Keys);

    public static TheoryData<string> InvalidToDotNetReasons => new(InvalidToDotNet.Keys);

    [Theory]
    [MemberData(nameof(InvalidToScriptReasons))]
    public void SerializeRejectsABrokenToScriptInvariant(string reason)
    {
        var exception = Assert.Throws<ProtocolViolationException>(() => ProtocolCodec.Serialize(InvalidToScript[reason]));
        Assert.StartsWith("Invalid control-channel message", exception.Message);
    }

    [Theory]
    [MemberData(nameof(InvalidToDotNetReasons))]
    public void SerializeRejectsABrokenToDotNetInvariant(string reason)
    {
        var exception = Assert.Throws<ProtocolViolationException>(() => ProtocolCodec.Serialize(InvalidToDotNet[reason]));
        Assert.StartsWith("Invalid control-channel message", exception.Message);
    }

    [Fact]
    public void SerializeRejectsIllFormedTextInsteadOfRepairingIt()
    {
        // The writer would replace a lone surrogate with U+FFFD; the script's serialize rejects it, and so does .NET.
        var lone = Json("\"a\\ud800\"");
        var cases = new (object Message, string Member)[]
        {
            (new CommandMessage("\uD800", Json("1")), "command.name"),
            (new NotificationMessage("x", Json("{\"a\":\"\\udc00\"}")), "notification.payload"),
            (new NotificationMessage("x", Json("{\"\\udc00\":1}")), "notification.payload"),
            (new EditMessage("0123456789abcdef0123456789abcdef", 0, 0, 1, lone), "edit.value"),
            (new DiagnosticMessage("AWC2001", ["\uDC00"]), "diagnostic.args"),
            (new ValueMessage(0, 0, lone, ValueDirective.Apply) { StateVersion = 1 }, "value.value"),
            (new SnapshotMessage(0, 0, Json("{}"), [new("\uD800", Json("{}"))]) { StateVersion = 1 }, "snapshot.children[0].key"),
            (new OutcomeMessage(1, OutcomeKind.Rejected, "\uDC00") { StateVersion = 1 }, "outcome.message"),
        };
        foreach (var (message, member) in cases)
        {
            var exception = Assert.Throws<ProtocolViolationException>(() => message is ToScriptMessage toScript
                ? ProtocolCodec.Serialize(toScript)
                : ProtocolCodec.Serialize((ToDotNetMessage)message));
            Assert.Equal(member, exception.Problem.Member);
        }

        var astral = Assert.IsType<EditMessage>(ParseToDotNet(ProtocolCodec.Serialize(new EditMessage("0123456789abcdef0123456789abcdef", 0, 0, 1, Json("\"\uD83D\uDE00\"")))));
        Assert.Equal("\uD83D\uDE00", astral.Value.GetString());
    }

    [Fact]
    public void SerializeRejectsNull()
    {
        Assert.Throws<ArgumentNullException>(() => ProtocolCodec.Serialize((ToScriptMessage)null!));
        Assert.Throws<ArgumentNullException>(() => ProtocolCodec.Serialize((ToDotNetMessage)null!));
    }

    private static JsonElement Json(string json)
    {
        using var document = JsonDocument.Parse(json);
        return document.RootElement.Clone();
    }
}
