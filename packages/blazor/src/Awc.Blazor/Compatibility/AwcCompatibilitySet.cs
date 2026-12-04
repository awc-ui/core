using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using System.Reflection;
using System.Text.Json;

namespace Awc.Blazor.Internal.Compatibility;

/// <summary>
/// The Compatibility set (AD-10, FR-50): the Library, Core, and protocol versions that one
/// Awc.Blazor build ships together. Awc.Blazor.Assets.targets writes it as
/// <c>obj/awc-version.json</c> and embeds it as <see cref="ResourceName"/>.
/// </summary>
internal sealed class AwcCompatibilitySet
{
    /// <summary>The manifest resource name of the embedded version file.</summary>
    internal const string ResourceName = "Awc.Blazor.awc-version.json";

    internal const string LibraryMember = "library";
    internal const string CoreMember = "core";
    internal const string ProtocolMember = "protocol";

    // The file is one short line; anything larger is not a version file.
    private const int MaxFileLength = 1024;
    private const int MaxVersionLength = 128;
    private const string AssetBasePathPrefix = "_content/Awc.Blazor/v/";

    internal AwcCompatibilitySet(string library, string core, int protocol)
    {
        Library = library;
        Core = core;
        Protocol = protocol;
    }

    /// <summary>The Library version: SemVer 2.0 without build metadata.</summary>
    public string Library { get; }

    /// <summary>The Core version: SemVer 2.0 without build metadata, equal to <see cref="Library"/> (lockstep).</summary>
    public string Core { get; }

    /// <summary>The control-channel protocol version, a positive integer.</summary>
    public int Protocol { get; }

    /// <summary>
    /// The internal base path of the versioned assets, <c>_content/Awc.Blazor/v/&lt;library&gt;/</c>.
    /// It is relative, never root-absolute, so it resolves against the app's base URI.
    /// </summary>
    public string AssetBasePath => AssetBasePathPrefix + Library + "/";

    /// <summary>
    /// Parses a version file strictly: exactly one JSON object with exactly the keys
    /// <c>library</c> and <c>core</c> (SemVer strings without build metadata, at most 128
    /// characters) and <c>protocol</c> (an integer from 1 to <see cref="int.MaxValue"/>), each
    /// once, in any order; only JSON whitespace may come before or after it, and the whole
    /// input is at most 1024 bytes. No comments, trailing commas, or byte order mark.
    /// </summary>
    internal static bool TryParse(ReadOnlySpan<byte> utf8Json, [NotNullWhen(true)] out AwcCompatibilitySet? set)
    {
        set = null;
        if (utf8Json.IsEmpty || utf8Json.Length > MaxFileLength)
        {
            return false;
        }

        try
        {
            var reader = new Utf8JsonReader(utf8Json, new JsonReaderOptions { MaxDepth = 1 });
            if (!reader.Read() || reader.TokenType != JsonTokenType.StartObject)
            {
                return false;
            }

            string? library = null;
            string? core = null;
            int? protocol = null;
            while (reader.Read() && reader.TokenType == JsonTokenType.PropertyName)
            {
                if (reader.ValueTextEquals(LibraryMember))
                {
                    if (library is not null || !TryReadVersion(ref reader, out library))
                    {
                        return false;
                    }
                }
                else if (reader.ValueTextEquals(CoreMember))
                {
                    if (core is not null || !TryReadVersion(ref reader, out core))
                    {
                        return false;
                    }
                }
                else if (reader.ValueTextEquals(ProtocolMember))
                {
                    if (protocol is not null || !reader.Read() || reader.TokenType != JsonTokenType.Number ||
                        !reader.TryGetInt32(out var value) || value < 1)
                    {
                        return false;
                    }

                    protocol = value;
                }
                else
                {
                    return false;
                }
            }

            // The loop ends on the object's end, or on a token that is not a property name.
            if (reader.TokenType != JsonTokenType.EndObject || library is null || core is null || protocol is null)
            {
                return false;
            }

            // Trailing whitespace ends the input; any other trailing content throws below.
            if (reader.Read())
            {
                return false;
            }

            set = new AwcCompatibilitySet(library, core, protocol.Value);
            return true;
        }
        catch (Exception exception) when (exception is JsonException or InvalidOperationException)
        {
            // Malformed JSON, or a string that is not valid UTF-8.
            return false;
        }
    }

    /// <summary>
    /// The versions the running assembly was built as: its <c>AwcVersion</c> and
    /// <c>AwcProtocol</c> assembly metadata, which Awc.Blazor.Assets.targets embeds from
    /// <c>$(Version)</c> and <c>$(AwcProtocolVersion)</c>. Empty or 0 only in a broken build,
    /// which then reports a mismatch.
    /// </summary>
    internal static (string Library, int Protocol) Expected(Assembly assembly)
    {
        ArgumentNullException.ThrowIfNull(assembly);
        var library = string.Empty;
        var protocol = 0;
        foreach (var metadata in assembly.GetCustomAttributes<AssemblyMetadataAttribute>())
        {
            if (metadata.Key == "AwcVersion")
            {
                library = metadata.Value ?? string.Empty;
            }
            else if (metadata.Key == "AwcProtocol" &&
                int.TryParse(metadata.Value, NumberStyles.None, CultureInfo.InvariantCulture, out var value))
            {
                protocol = value;
            }
        }

        return (library, protocol);
    }

    /// <summary>SemVer 2.0 without build metadata, as Awc.Blazor.Assets.targets requires of <c>Version</c>.</summary>
    internal static bool IsVersion(ReadOnlySpan<char> text)
    {
        if (text.IsEmpty || text.Length > MaxVersionLength)
        {
            return false;
        }

        var dash = text.IndexOf('-');
        var release = dash < 0 ? text : text[..dash];
        var parts = 0;
        foreach (var range in release.Split('.'))
        {
            if (++parts > 3 || !IsNumericIdentifier(release[range]))
            {
                return false;
            }
        }

        if (parts != 3)
        {
            return false;
        }

        if (dash < 0)
        {
            return true;
        }

        var prerelease = text[(dash + 1)..];
        foreach (var range in prerelease.Split('.'))
        {
            var identifier = prerelease[range];
            if (identifier.IsEmpty)
            {
                return false;
            }

            foreach (var character in identifier)
            {
                if (!char.IsAsciiLetterOrDigit(character) && character != '-')
                {
                    return false;
                }
            }

            if (!identifier.ContainsAnyExceptInRange('0', '9') && !IsNumericIdentifier(identifier))
            {
                return false;
            }
        }

        return true;
    }

    private static bool IsNumericIdentifier(ReadOnlySpan<char> identifier) =>
        !identifier.IsEmpty &&
        !identifier.ContainsAnyExceptInRange('0', '9') &&
        (identifier.Length == 1 || identifier[0] != '0');

    private static bool TryReadVersion(ref Utf8JsonReader reader, [NotNullWhen(true)] out string? version)
    {
        version = null;
        if (!reader.Read() || reader.TokenType != JsonTokenType.String)
        {
            return false;
        }

        var text = reader.GetString();
        if (text is null || !IsVersion(text))
        {
            return false;
        }

        version = text;
        return true;
    }
}
