using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization.Metadata;

namespace Awc.Blazor.Internal.Protocol;

/// <summary>A control-channel message that breaks the catalog; <see cref="Problem"/> names where.</summary>
internal sealed class ProtocolViolationException : ArgumentException
{
    internal ProtocolViolationException(ProtocolProblem problem, Exception? innerException = null)
        : base("Invalid control-channel message: " + problem, "message", innerException) => Problem = problem;

    internal ProtocolProblem Problem { get; }
}

/// <summary>
/// The only way control-channel messages are (de)serialized (AD-6): through the source-generated
/// <see cref="ProtocolJsonContext"/>, with every message checked against the catalog's wire rules.
/// </summary>
internal static class ProtocolCodec
{
    /// <summary>Serializes a .NET-to-script message.</summary>
    /// <exception cref="ProtocolViolationException">The message breaks a catalog invariant.</exception>
    internal static string Serialize(ToScriptMessage message) =>
        Serialize(message, ProtocolJsonContext.Default.ToScriptMessage, ProtocolDirection.ToScript);

    /// <summary>Returns a validated object for Blazor interop, or JSON text when a member needs to bypass its reviver.</summary>
    internal static object SerializeInteropPayload(ToScriptMessage message)
    {
        using var document = SerializeDocument(message, ProtocolJsonContext.Default.ToScriptMessage,
            ProtocolDirection.ToScript, out var json);
        return RequiresJsonText(document.RootElement) ? json : document.RootElement.Clone();
    }

    private static bool RequiresJsonText(JsonElement value)
    {
        // Blazor's reviver calls hasOwnProperty and interprets its double-underscore keys.
        // Consumer attribute names and nested JSON data must remain ordinary data.
        if (value.ValueKind == JsonValueKind.Object)
        {
            foreach (var member in value.EnumerateObject())
            {
                if (member.NameEquals("hasOwnProperty") || member.Name.StartsWith("__", StringComparison.Ordinal) ||
                    RequiresJsonText(member.Value))
                {
                    return true;
                }
            }
        }

        if (value.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in value.EnumerateArray())
            {
                if (RequiresJsonText(item)) return true;
            }
        }

        return false;
    }

    /// <summary>Serializes a script-to-.NET message.</summary>
    /// <exception cref="ProtocolViolationException">The message breaks a catalog invariant.</exception>
    internal static string Serialize(ToDotNetMessage message) =>
        Serialize(message, ProtocolJsonContext.Default.ToDotNetMessage, ProtocolDirection.ToDotNet);

    /// <summary>Parses a .NET-to-script message. Never throws; false for anything outside the catalog.</summary>
    internal static bool TryParseToScript(string? json, [NotNullWhen(true)] out ToScriptMessage? message) =>
        TryParse(json, ProtocolJsonContext.Default.ToScriptMessage, ProtocolDirection.ToScript, out message, out _);

    /// <summary>Parses a .NET-to-script message; <paramref name="problem"/> names where it failed.</summary>
    internal static bool TryParseToScript(string? json, [NotNullWhen(true)] out ToScriptMessage? message, [NotNullWhen(false)] out ProtocolProblem? problem) =>
        TryParse(json, ProtocolJsonContext.Default.ToScriptMessage, ProtocolDirection.ToScript, out message, out problem);

    /// <summary>Parses a script-to-.NET message. Never throws; false for anything outside the catalog.</summary>
    internal static bool TryParseToDotNet(string? json, [NotNullWhen(true)] out ToDotNetMessage? message) =>
        TryParse(json, ProtocolJsonContext.Default.ToDotNetMessage, ProtocolDirection.ToDotNet, out message, out _);

    /// <summary>Parses a script-to-.NET message; <paramref name="problem"/> names where it failed.</summary>
    internal static bool TryParseToDotNet(string? json, [NotNullWhen(true)] out ToDotNetMessage? message, [NotNullWhen(false)] out ProtocolProblem? problem) =>
        TryParse(json, ProtocolJsonContext.Default.ToDotNetMessage, ProtocolDirection.ToDotNet, out message, out problem);

    private static string Serialize<T>(T message, JsonTypeInfo<T> typeInfo, ProtocolDirection direction)
        where T : class
    {
        using var document = SerializeDocument(message, typeInfo, direction, out var json);
        return json;
    }

    private static JsonDocument SerializeDocument<T>(
        T message, JsonTypeInfo<T> typeInfo, ProtocolDirection direction, out string json)
        where T : class
    {
        ArgumentNullException.ThrowIfNull(message);
        if (ProtocolValidator.FindIllFormedText(message) is { } illFormed)
        {
            throw new ProtocolViolationException(illFormed);
        }

        try
        {
            json = JsonSerializer.Serialize(message, typeInfo);
        }
        catch (Exception exception) when (exception is InvalidOperationException or JsonException or NotSupportedException or ArgumentException)
        {
            // For example a default JsonElement in a required member.
            throw new ProtocolViolationException(new("message", "has a member that is unset or cannot be written as JSON"), exception);
        }

        var problem = Read(json, direction, out var document);
        if (problem is null) return document!;
        document?.Dispose();
        throw new ProtocolViolationException(problem);
    }

    private static bool TryParse<T>(
        string? json,
        JsonTypeInfo<T> typeInfo,
        ProtocolDirection direction,
        [NotNullWhen(true)] out T? message,
        [NotNullWhen(false)] out ProtocolProblem? problem)
        where T : class
    {
        message = null;
        problem = Read(json, direction, out var document);
        if (problem is not null)
        {
            return false;
        }

        using (document)
        {
            try
            {
                // The validated element is read again through the source-generated context. JsonElement
                // members are copied out of the document, so they outlive it.
                message = document!.RootElement.Deserialize(typeInfo);
            }
            catch (Exception exception) when (exception is JsonException or InvalidOperationException or NotSupportedException or ArgumentException or FormatException)
            {
                message = null;
            }
        }

        if (message is null)
        {
            problem = new("message", "could not be read");
            return false;
        }

        return true;
    }

    // Parses and validates. On success returns null and the document, which the caller disposes.
    private static ProtocolProblem? Read(string? json, ProtocolDirection direction, out JsonDocument? document)
    {
        document = null;
        if (json is null)
        {
            return new("json", "must be JSON text");
        }

        var text = EscapeLoneSurrogates(json);
        try
        {
            document = JsonDocument.Parse(text, new JsonDocumentOptions { MaxDepth = ProtocolValidator.MaxDepth });
        }
        catch (JsonException)
        {
            return IsJsonText(text)
                ? new("depth", "nests deeper than " + ProtocolValidator.MaxDepth.ToString(CultureInfo.InvariantCulture) + " levels")
                : new("json", "is not valid JSON text");
        }
        catch (ArgumentException)
        {
            return new("json", "is not valid JSON text");
        }

        ProtocolProblem? problem;
        try
        {
            problem = ProtocolValidator.Validate(document.RootElement, direction);
        }
        catch (InvalidOperationException)
        {
            problem = new("type", "has no validator");
        }

        if (problem is not null)
        {
            document.Dispose();
            document = null;
        }

        return problem;
    }

    // Whether text is JSON at any depth; tells a depth failure from a syntax failure.
    private static bool IsJsonText(string text)
    {
        var reader = new Utf8JsonReader(Encoding.UTF8.GetBytes(text), new JsonReaderOptions { MaxDepth = int.MaxValue });
        try
        {
            while (reader.Read())
            {
            }

            return true;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    // A raw lone surrogate cannot be transcoded to UTF-8. Written as an escape, the text reads the way
    // the script's JSON.parse reads it, so the member that holds it is rejected by name, as there.
    private static string EscapeLoneSurrogates(string json)
    {
        StringBuilder? escaped = null;
        for (var index = 0; index < json.Length; index++)
        {
            var c = json[index];
            if (char.IsHighSurrogate(c) && index + 1 < json.Length && char.IsLowSurrogate(json[index + 1]))
            {
                escaped?.Append(c).Append(json[index + 1]);
                index++;
            }
            else if (char.IsSurrogate(c))
            {
                escaped ??= new StringBuilder(json.Length + 16).Append(json, 0, index);
                escaped.Append("\\u").Append(((int)c).ToString("x4", CultureInfo.InvariantCulture));
            }
            else
            {
                escaped?.Append(c);
            }
        }

        return escaped?.ToString() ?? json;
    }
}
