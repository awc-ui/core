using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using System.Text.RegularExpressions;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Protocol;

namespace Awc.Blazor.Internal.Interop;

/// <summary>
/// Replays script diagnostics into <see cref="IAwcDiagnostics"/> (AD-17, FR-64). The arguments come
/// from the browser, so they are untrusted (Server mode): a diagnostic is replayed only when the
/// registry knows its ID, it has the registry's number of arguments, and each argument is at most
/// <see cref="MaxArgLength"/> characters and matches its kind. Counts are reported as <see cref="int"/>.
/// At most <see cref="MaxReplays"/> diagnostics are replayed for the control and as many page-level
/// ones (<c>scope: "page"</c>, reported for no control), so a client cannot drive log volume and the
/// page's entries cannot use up the control's budget. The rules equal
/// <c>protocol/fixtures/diagnostic-args.json</c>, which the script reporter applies before sending.
/// </summary>
/// <remarks>One instance per control handler. Not thread-safe; used on the renderer's dispatcher.</remarks>
internal sealed partial class ScriptDiagnosticReplay
{
    internal const int MaxReplays = 32;
    internal const int MaxArgLength = 64;

    private readonly IAwcDiagnostics _diagnostics;
    private int _replayed;
    private int _pageReplayed;

    public ScriptDiagnosticReplay(IAwcDiagnostics diagnostics)
    {
        ArgumentNullException.ThrowIfNull(diagnostics);
        _diagnostics = diagnostics;
    }

    /// <summary>
    /// Reports <paramref name="message"/> through its registry descriptor, or drops it.
    /// <paramref name="member"/> names where a dropped message failed, never a value.
    /// </summary>
    public bool TryReplay(DiagnosticMessage message, [NotNullWhen(false)] out string? member)
    {
        ArgumentNullException.ThrowIfNull(message);
        var descriptor = AwcDiagnosticDescriptors.Find(message.Id);
        if (descriptor is null)
        {
            member = "diagnostic.id";
            return false;
        }

        if (message.Args.Count != descriptor.Args.Count)
        {
            member = "diagnostic.args";
            return false;
        }

        var args = new object[message.Args.Count];
        for (var index = 0; index < args.Length; index++)
        {
            var declared = descriptor.Args[index];
            if (!TryReadArg(declared.Kind, message.Args[index], out var arg))
            {
                member = "diagnostic.args." + declared.Name;
                return false;
            }

            args[index] = arg;
        }

        var page = message.Scope == DiagnosticScope.Page;
        if ((page ? _pageReplayed : _replayed) >= MaxReplays)
        {
            member = "diagnostic";
            return false;
        }

        if (page)
        {
            _pageReplayed++;
        }
        else
        {
            _replayed++;
        }

        _diagnostics.Report(descriptor, args);
        member = null;
        return true;
    }

    /// <summary>
    /// Checks one argument against its kind from the registry's closed list (anything else is never
    /// replayed) and returns it as reported: a <see cref="string"/>, or an <see cref="int"/> for a count.
    /// </summary>
    internal static bool TryReadArg(string kind, string? text, [NotNullWhen(true)] out object? arg)
    {
        arg = null;
        if (text is null || text.Length == 0 || text.Length > MaxArgLength)
        {
            return false;
        }

        if (PatternFor(kind) is not { } pattern || !pattern.IsMatch(text))
        {
            return false;
        }

        if (kind != "count")
        {
            arg = text;
            return true;
        }

        if (!int.TryParse(text, NumberStyles.None, CultureInfo.InvariantCulture, out var count))
        {
            return false;
        }

        arg = count;
        return true;
    }

    /// <summary>The pattern of an argument kind, anchored to the whole text; null for an unknown kind.</summary>
    internal static Regex? PatternFor(string kind) => kind switch
    {
        "component" => ComponentPattern(),
        "parameter" or "member" => IdentifierPattern(),
        "tag" => TagPattern(),
        "version" => VersionPattern(),
        "count" => CountPattern(),
        _ => null,
    };

    // \z, not $: $ also matches before a final newline.
    [GeneratedRegex(@"^Md[A-Z][A-Za-z0-9]*\z", RegexOptions.CultureInvariant)]
    private static partial Regex ComponentPattern();

    [GeneratedRegex(@"^[A-Za-z_][A-Za-z0-9_.]*\z", RegexOptions.CultureInvariant)]
    private static partial Regex IdentifierPattern();

    [GeneratedRegex(@"^[a-z][a-z0-9]*(-[a-z0-9]+)+\z", RegexOptions.CultureInvariant)]
    private static partial Regex TagPattern();

    [GeneratedRegex(@"^[0-9A-Za-z][0-9A-Za-z.+-]*\z", RegexOptions.CultureInvariant)]
    private static partial Regex VersionPattern();

    [GeneratedRegex(@"^(0|[1-9][0-9]{0,9})\z", RegexOptions.CultureInvariant)]
    private static partial Regex CountPattern();
}
