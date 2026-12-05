using System.Buffers.Binary;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Awc.Blazor.Ssr;

internal enum SsrOutcome { Host, Malformed, TooLarge, Internal, Unavailable, Overloaded, Timeout, Cancelled }

internal readonly record struct SsrReply(SsrOutcome Outcome, string? Html = null);
internal sealed record RenderMessage<T>(string Type, long Id, SsrRequest<T> Request);
internal sealed record SsrRequest<T>(string Kind, T Props);
internal interface ISsrProps
{
    bool Fits { get; }
}
internal sealed record TextProps(
    string Label, string Value, string Placeholder, bool Disabled, bool Required, string SupportingText, string Variant,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? LeadingIcon = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? TrailingIcon = null) : ISsrProps
{
    bool ISsrProps.Fits => Label is { Length: <= 8192 } && Value is { Length: <= 8192 }
        && Placeholder is { Length: <= 8192 } && SupportingText is { Length: <= 8192 }
        && LeadingIcon is null or { Length: <= 512 } && TrailingIcon is null or { Length: <= 512 };
}

internal sealed record CheckboxProps(bool Checked, bool Indeterminate, string Label, string SubmissionValue) : ISsrProps
{
    bool ISsrProps.Fits => Label is { Length: <= 8192 } && SubmissionValue is { Length: <= 8192 };
}

internal sealed record ButtonProps(
    string Text, string Variant, string Size, int Density, bool FullWidth, bool Disabled) : ISsrProps
{
    bool ISsrProps.Fits => Text is { Length: <= 8192 };
}

[JsonSerializable(typeof(RenderMessage<TextProps>), TypeInfoPropertyName = "TextRender")]
[JsonSerializable(typeof(RenderMessage<CheckboxProps>), TypeInfoPropertyName = "CheckboxRender")]
[JsonSerializable(typeof(RenderMessage<SelectProps>), TypeInfoPropertyName = "SelectRender")]
[JsonSerializable(typeof(RenderMessage<ButtonProps>), TypeInfoPropertyName = "ButtonRender")]
[JsonSerializable(typeof(RenderMessage<CatalogProps>), TypeInfoPropertyName = "CatalogRender")]
[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
internal sealed partial class SsrJsonContext : JsonSerializerContext;

internal static class SsrProtocol
{
    internal const int RequestLimit = 64 * 1024;
    private const int ResponseLimit = 1024 * 1024;
    private const int Version = 1;
    private static readonly UTF8Encoding StrictUtf8 = new(false, true);

    internal static byte[] Encode(long id, TextProps props) =>
        JsonSerializer.SerializeToUtf8Bytes(new RenderMessage<TextProps>("render", id, new("text", props)),
            SsrJsonContext.Default.TextRender);

    internal static byte[] Encode(long id, CheckboxProps props) =>
        JsonSerializer.SerializeToUtf8Bytes(new RenderMessage<CheckboxProps>("render", id, new("checkbox", props)),
            SsrJsonContext.Default.CheckboxRender);

    internal static byte[] Encode(long id, SelectProps props) =>
        JsonSerializer.SerializeToUtf8Bytes(new RenderMessage<SelectProps>("render", id, new("select", props)),
            SsrJsonContext.Default.SelectRender);

    internal static byte[] Encode(long id, ButtonProps props) =>
        JsonSerializer.SerializeToUtf8Bytes(new RenderMessage<ButtonProps>("render", id, new("button", props)),
            SsrJsonContext.Default.ButtonRender);

    internal static byte[] Encode(long id, CatalogProps props) =>
        JsonSerializer.SerializeToUtf8Bytes(new RenderMessage<CatalogProps>("render", id, new("catalog", props)),
            SsrJsonContext.Default.CatalogRender);

    internal static async Task WriteAsync(Stream stream, byte[] payload, CancellationToken cancellationToken)
    {
        var header = new byte[4];
        BinaryPrimitives.WriteUInt32BigEndian(header, (uint)payload.Length);
        await stream.WriteAsync(header, cancellationToken);
        await stream.WriteAsync(payload, cancellationToken);
        await stream.FlushAsync(cancellationToken);
    }

    internal static async Task ReadHelloAsync(Stream stream, string expectedCore, CancellationToken cancellationToken)
    {
        using var json = await ReadAsync(stream, 1024, cancellationToken);
        var root = json.RootElement;
        if (root.ValueKind != JsonValueKind.Object || root.EnumerateObject().Count() != 4 ||
            ReadString(root, "type") != "hello" ||
            !root.TryGetProperty("protocol", out var protocol) || !protocol.TryGetInt32(out var number) || number != Version)
            throw new SsrCompatibilityException("protocol");

        var node = ReadString(root, "nodeVersion");
        if (node is null || !IsSupportedNode(node))
            throw new SsrCompatibilityException("node");
        if (ReadString(root, "coreVersion") != expectedCore)
            throw new SsrCompatibilityException("core");
    }

    internal static async Task<SsrReply> ReadReplyAsync(Stream stream, long expectedId, CancellationToken cancellationToken)
    {
        using var json = await ReadAsync(stream, ResponseLimit, cancellationToken);
        var root = json.RootElement;
        if (root.ValueKind != JsonValueKind.Object || ReadString(root, "type") != "result" ||
            !root.TryGetProperty("id", out var id) || !id.TryGetInt64(out var number) || number != expectedId)
            throw new InvalidDataException("Invalid SSR response envelope.");

        var members = root.EnumerateObject().Count();
        return ReadString(root, "outcome") switch
        {
            "host" when members == 4 && ReadString(root, "html") is { Length: > 0 } html => new(SsrOutcome.Host, html),
            "malformed" when members == 3 => new(SsrOutcome.Malformed),
            "too_large" when members == 3 => new(SsrOutcome.TooLarge),
            "internal" when members == 3 => new(SsrOutcome.Internal),
            _ => throw new InvalidDataException("Invalid SSR response outcome."),
        };
    }

    internal static string? ReadString(JsonElement root, string name) =>
        root.TryGetProperty(name, out var element) && element.ValueKind == JsonValueKind.String ? element.GetString() : null;

    private static bool IsSupportedNode(string version)
    {
        var parts = version.Split('.');
        return parts.Length == 3 &&
            parts.All(part => part.Length > 0 && part.All(char.IsAsciiDigit) && (part.Length == 1 || part[0] != '0')) &&
            int.TryParse(parts[0], out var major) && int.TryParse(parts[1], out var minor) &&
            (major is 24 or 26 || (major == 22 && minor >= 13));
    }

    private static async Task<JsonDocument> ReadAsync(Stream stream, int limit, CancellationToken cancellationToken)
    {
        var header = new byte[4];
        await stream.ReadExactlyAsync(header, cancellationToken);
        var length = BinaryPrimitives.ReadUInt32BigEndian(header);
        if (length == 0 || length > limit)
            throw new InvalidDataException("Invalid SSR frame length.");

        var bytes = new byte[(int)length];
        await stream.ReadExactlyAsync(bytes, cancellationToken);
        StrictUtf8.GetCharCount(bytes);
        return JsonDocument.Parse(bytes, new JsonDocumentOptions { MaxDepth = 8 });
    }
}

internal sealed class SsrCompatibilityException(string member) : Exception
{
    internal string Member { get; } = member;
}
