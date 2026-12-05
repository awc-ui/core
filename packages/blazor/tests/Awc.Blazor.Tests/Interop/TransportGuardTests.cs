using System.Text.RegularExpressions;
using Awc.Blazor.Tests.Binding;
using Xunit;

namespace Awc.Blazor.Tests.Interop;

// Story 1.15: the Library never changes the app's transport (the spine forbids touching HubOptions or
// any transport setting), so an oversized message is rejected instead (MessageTooLarge). AddAwcBlazor
// does not exist yet (Story 1.9), so this scan of packages/blazor/src/**/*.{cs,razor} and
// client/src/**/*.ts stands in for it. Comments are ignored; string literals (interpolation holes are
// lexed as code), Razor markup, and script text are scanned as written.
public sealed class TransportGuardTests
{
    [Fact]
    public void NoLibrarySourceNamesATransportSetting()
    {
        var root = Path.GetFullPath(Path.Combine(SourceGuards.LibraryRoot(), "..", ".."));
        var scan = TransportGuard.Scan(root);

        Assert.True(scan.Files > 30, $"scanned {scan.Files} files under {root}");
        Assert.Contains(scan.Scanned, file => file.EndsWith(".ts", StringComparison.Ordinal));
        Assert.Empty(scan.Violations);
    }

    [Fact]
    public void TheGuardFlagsEachTransportSettingInItsFixtureButNotInComments()
    {
        var root = Directory.CreateTempSubdirectory("awc-transport-guard-").FullName;
        try
        {
            Write(root, "src/Awc.Blazor/Setup.cs",
                "services.AddSignalR(o => o.MaximumReceiveMessageSize = 64 * 1024);\n" +
                "// HubOptions in a comment is not a use\n" +
                "/* CircuitOptions\n   AddServerSideBlazor */ var name = \"AddInteractiveServerComponents\";\n" +
                "var url = @\"http://example.test\"; services.AddServerSideBlazor();\n" +
                "var open = \"/*\"; services.Configure<HttpConnectionDispatcherOptions>(_ => { }); var close = \"*/\";\n" +
                "var raw = \"\"\"// AddHubOptions\"\"\"; char c = '/'; var MyHubOptionsFactory = 1;\n" +
                "var hole = $\"{Path(\"//\")}\"; app.MapBlazorHub(o => o.ApplicationMaxBufferSize = 1);\n" +
                "var verbatim = $@\"{Path(@\"//\")} \"\"q\"\"\"; o.TransportMaxBufferSize = 1;\n" +
                "var commented = $\"{x /* AddSignalR */} {{literal}}\"; var rawHole = $$\"\"\"{{M(\"//\")}}\"\"\"; services.AddInteractiveServerRenderMode(o => { });\n");
            Write(root, "src/Awc.Blazor.Ssr/Host.razor",
                "@* AddHubOptions *@\n" +
                "<!-- HttpConnectionDispatcherOptions -->\n" +
                "<p>https://example.test/HubOptions</p>\n" +
                "@code {\n" +
                "    // AddInteractiveServerComponents\n" +
                "    private void Configure() => Services.Configure<CircuitOptions>(_ => { });\n" +
                "}\n" +
                "@if (Show(\")\")) {\n" +
                "    // AddSignalR in a comment\n" +
                "    <p>@Value</p>\n" +
                "} else if (Other) {\n" +
                "    // HubOptions\n" +
                "} else {\n" +
                "    /* AddServerSideBlazor */\n" +
                "}\n" +
                "@foreach (var item in Items) { services.ConfigureWebSocketAcceptContext(); }\n" +
                "@try { Run(); } catch (Exception) { // TransportMaxBufferSize\n} finally { // CircuitOptions\n}\n" +
                "<script>Blazor.start({ configureSignalR: builder => builder })</script>\n");
            Write(root, "src/Awc.Blazor/Upper.CS", "builder.AddHubOptions<Hub>(_ => { });\n");
            Write(root, "src/Awc.Blazor/obj/Release/Generated.cs", "services.AddSignalR();\n");
            Write(root, "src/Awc.Blazor/bin/Release/Copied.razor", "@code { void M() => AddSignalR(); }\n");
            Write(root, "src/Awc.Blazor/Notes.md", "AddSignalR\n");
            Write(root, "client/src/start.ts",
                "// configureSignalR in a comment\n" +
                "const open = \"/*\"; Blazor.start({ configureSignalR: (b) => b.withServerTimeout(1) }); const close = '*/';\n" +
                "const pattern = /\\/\\//; withKeepAliveInterval(1);\n" +
                "const template = `${quote(\"//\")} and ${`${'//'}`}`; connection.withServerTimeout(2);\n" +
                "/* withKeepAliveInterval */ const ratio = total / count; // withServerTimeout\n");
            Write(root, "client/node_modules/signalr/index.ts", "withServerTimeout();\n");

            Assert.Equal(
                [
                    new("client/src/start.ts", 2, "configureSignalR"),
                    new("client/src/start.ts", 2, "withServerTimeout"),
                    new("client/src/start.ts", 3, "withKeepAliveInterval"),
                    new("client/src/start.ts", 4, "withServerTimeout"),
                    new("src/Awc.Blazor.Ssr/Host.razor", 3, "HubOptions"),
                    new("src/Awc.Blazor.Ssr/Host.razor", 6, "CircuitOptions"),
                    new("src/Awc.Blazor.Ssr/Host.razor", 16, "ConfigureWebSocketAcceptContext"),
                    new("src/Awc.Blazor.Ssr/Host.razor", 20, "configureSignalR"),
                    new("src/Awc.Blazor/Setup.cs", 1, "AddSignalR"),
                    new("src/Awc.Blazor/Setup.cs", 1, "MaximumReceiveMessageSize"),
                    new("src/Awc.Blazor/Setup.cs", 4, "AddInteractiveServerComponents"),
                    new("src/Awc.Blazor/Setup.cs", 5, "AddServerSideBlazor"),
                    new("src/Awc.Blazor/Setup.cs", 6, "HttpConnectionDispatcherOptions"),
                    new("src/Awc.Blazor/Setup.cs", 7, "AddHubOptions"),
                    new("src/Awc.Blazor/Setup.cs", 8, "ApplicationMaxBufferSize"),
                    new("src/Awc.Blazor/Setup.cs", 9, "TransportMaxBufferSize"),
                    new("src/Awc.Blazor/Setup.cs", 10, "AddInteractiveServerRenderMode"),
                    new("src/Awc.Blazor/Upper.CS", 1, "AddHubOptions"),
                ],
                TransportGuard.Scan(root).Violations);
        }
        finally
        {
            Directory.Delete(root, recursive: true);
        }
    }

    private static void Write(string root, string relativePath, string content)
    {
        var path = Path.Combine(root, relativePath);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, content);
    }
}

internal sealed record TransportViolation(string File, int Line, string Name)
{
    public override string ToString() => $"{File}:{Line}: {Name}";
}

internal sealed record TransportScan(IReadOnlyList<string> Scanned, IReadOnlyList<TransportViolation> Violations)
{
    public int Files => Scanned.Count;
}

internal static partial class TransportGuard
{
    private static readonly (string Directory, string[] Extensions)[] Roots =
    [
        ("src", [".cs", ".razor"]),
        ("client/src", [".ts"]),
    ];

    /// <summary>Scans the Library sources under <paramref name="packageRoot"/>, outside <c>bin</c>, <c>obj</c>, and <c>node_modules</c>, with comments blanked.</summary>
    internal static TransportScan Scan(string packageRoot)
    {
        var files = new List<string>();
        foreach (var (directory, extensions) in Roots)
        {
            var root = Path.Combine(packageRoot, directory);
            if (!Directory.Exists(root)) continue;
            files.AddRange(Directory.EnumerateFiles(root, "*", SearchOption.AllDirectories)
                .Select(path => Path.GetRelativePath(packageRoot, path).Replace('\\', '/'))
                .Where(path => extensions.Contains(Path.GetExtension(path), StringComparer.OrdinalIgnoreCase))
                .Where(path => !path.Split('/').SkipLast(1).Any(segment => segment is "bin" or "obj" or "node_modules" || segment.Equals("bin", StringComparison.OrdinalIgnoreCase) || segment.Equals("obj", StringComparison.OrdinalIgnoreCase))));
        }

        files.Sort(StringComparer.Ordinal);
        var violations = new List<TransportViolation>();
        foreach (var file in files)
        {
            var source = File.ReadAllText(Path.Combine(packageRoot, file));
            var text = Path.GetExtension(file).ToLowerInvariant() switch
            {
                ".razor" => StripRazorComments(source),
                ".ts" => StripScriptComments(source),
                _ => StripCSharpComments(source),
            };
            foreach (Match match in TransportName().Matches(text))
            {
                violations.Add(new TransportViolation(file, 1 + text.AsSpan(0, match.Index).Count('\n'), match.Value));
            }
        }

        return new TransportScan(
            files,
            violations.OrderBy(violation => violation.File, StringComparer.Ordinal)
                .ThenBy(violation => violation.Line)
                .ThenBy(violation => violation.Name, StringComparer.Ordinal)
                .ToArray());
    }

    // ---- C# and Razor -------------------------------------------------------------------------

    // Blanks // and /* */ comments, keeping line breaks and every string and character literal.
    internal static string StripCSharpComments(string source)
    {
        var text = source.ToCharArray();
        BlankComments(text, 0, untilClosingBrace: false);
        return new string(text);
    }

    // Razor: @* *@ comments everywhere, <!-- --> in markup, and C# comments only inside @code,
    // @functions, @{ }, and control-flow blocks (@if, @foreach, ... with their else, catch, and finally
    // blocks). Markup is scanned as written.
    internal static string StripRazorComments(string source)
    {
        var text = source.ToCharArray();
        for (var index = 0; index < text.Length;)
        {
            index = StartsWith(text, index, "@*") ? Blank(text, index, EndOf(text, index + 2, "*@")) : index + 1;
        }

        for (var index = 0; index < text.Length;)
        {
            if (StartsWith(text, index, "<!--"))
            {
                index = Blank(text, index, EndOf(text, index + 4, "-->"));
            }
            else if (text[index] == '@' && CodeBlockBrace(text, index + 1, Keywords) is { } brace)
            {
                index = BlankComments(text, brace + 1, untilClosingBrace: true) + 1;
                while (CodeBlockBrace(text, SkipSpace(text, index), Continuations) is { } next)
                {
                    index = BlankComments(text, next + 1, untilClosingBrace: true) + 1;
                }
            }
            else
            {
                index++;
            }
        }

        return new string(text);
    }

    private static readonly string[] Keywords = ["code", "functions", "if", "for", "foreach", "while", "switch", "using", "try", "lock", "do", ""];

    private static readonly string[] Continuations = ["else if", "else", "catch", "finally"];

    // The '{' that opens a block whose keyword starts at `index` (then an optional parenthesized
    // head), or null. The empty keyword is @{ }.
    private static int? CodeBlockBrace(char[] text, int index, string[] keywords)
    {
        foreach (var keyword in keywords)
        {
            if (!StartsWith(text, index, keyword) || (keyword.Length > 0 && IsIdentifierPart(At(text, index + keyword.Length)))) continue;
            var at = SkipSpace(text, index + keyword.Length);
            if (keyword.Length > 0 && At(text, at) == '(') at = SkipSpace(text, SkipParentheses(text, at));
            return At(text, at) == '{' ? at : null;
        }

        return null;
    }

    // The index after the ')' that closes the '(' at `open`; strings and comments inside are skipped.
    private static int SkipParentheses(char[] text, int open)
    {
        var depth = 0;
        for (var index = open; index < text.Length;)
        {
            var current = text[index];
            if (current == '"') index = StringEnd(text, index);
            else if (current == '\'' && CharLiteralEnd(text, index) is { } end) index = end;
            else if (current == '/' && At(text, index + 1) is '/' or '*') index = BlankComment(text, index);
            else
            {
                if (current == '(') depth++;
                else if (current == ')' && --depth == 0) return index + 1;
                index++;
            }
        }

        return text.Length;
    }

    // Returns the index of the '}' that closes the block when untilClosingBrace, otherwise the length.
    private static int BlankComments(char[] text, int start, bool untilClosingBrace)
    {
        var depth = 0;
        for (var index = start; index < text.Length;)
        {
            var current = text[index];
            if (current == '/' && At(text, index + 1) is '/' or '*') index = BlankComment(text, index);
            else if (current == '"') index = StringEnd(text, index);
            else if (current == '\'' && CharLiteralEnd(text, index) is { } end) index = end;
            else
            {
                if (untilClosingBrace && current == '{') depth++;
                else if (untilClosingBrace && current == '}' && depth-- == 0) return index;
                index++;
            }
        }

        return text.Length;
    }

    private static int BlankComment(char[] text, int start) =>
        At(text, start + 1) == '/' ? Blank(text, start, LineEnd(text, start)) : Blank(text, start, EndOf(text, start + 2, "*/"));

    // The index after a regular, verbatim, raw, or interpolated string literal that starts at the
    // quote. Interpolation holes are lexed as code, so their comments are blanked and their strings skipped.
    private static int StringEnd(char[] text, int quote)
    {
        var (dollars, verbatim) = (0, false);
        for (var before = quote - 1; before >= 0 && text[before] is '$' or '@'; before--)
        {
            if (text[before] == '$') dollars++;
            else verbatim = true;
        }

        var quotes = 0;
        while (At(text, quote + quotes) == '"') quotes++;
        if (quotes >= 3)
        {
            for (var index = quote + quotes; index < text.Length;)
            {
                if (StartsWith(text, index, new string('"', quotes))) return index + quotes;
                index = dollars > 0 && StartsWith(text, index, new string('{', dollars)) ? Hole(text, index, dollars) : index + 1;
            }

            return text.Length;
        }

        for (var index = quote + 1; index < text.Length;)
        {
            var current = text[index];
            if (current == '"')
            {
                if (verbatim && At(text, index + 1) == '"') index += 2;
                else return index + 1;
            }
            else if (!verbatim && current == '\\') index += 2;
            else if (!verbatim && current == '\n') return index;
            else if (dollars > 0 && current == '{') index = At(text, index + 1) == '{' ? index + 2 : Hole(text, index, 1);
            else index++;
        }

        return text.Length;
    }

    // Lexes the hole opened by `braces` '{' at `index` as code; returns the index after its closing braces.
    private static int Hole(char[] text, int index, int braces)
    {
        var close = BlankComments(text, index + braces, untilClosingBrace: true);
        var end = close;
        while (end < text.Length && end < close + braces && text[end] == '}') end++;
        return end;
    }

    // 'x' or an escape such as '\n'; an apostrophe that starts neither is plain text.
    private static int? CharLiteralEnd(char[] text, int quote)
    {
        if (At(text, quote + 1) == '\\')
        {
            for (var index = quote + 3; index <= quote + 11 && index < text.Length && text[index] != '\n'; index++)
            {
                if (text[index] == '\'') return index + 1;
            }

            return null;
        }

        return At(text, quote + 1) is not ('\'' or '\n' or '\0') && At(text, quote + 2) == '\'' ? quote + 3 : null;
    }

    // ---- TypeScript ---------------------------------------------------------------------------

    // Blanks // and /* */ comments, keeping strings, template literals (holes lexed as code), and
    // regular expression literals.
    internal static string StripScriptComments(string source)
    {
        var text = source.ToCharArray();
        BlankScriptComments(text, 0, untilClosingBrace: false);
        return new string(text);
    }

    private static int BlankScriptComments(char[] text, int start, bool untilClosingBrace)
    {
        var depth = 0;
        var previous = '\0'; // the last significant character, to tell a regex literal from division
        for (var index = start; index < text.Length;)
        {
            var current = text[index];
            if (current == '/' && At(text, index + 1) is '/' or '*')
            {
                index = BlankComment(text, index);
                continue;
            }

            if (current is '"' or '\'') index = QuotedEnd(text, index);
            else if (current == '`') index = TemplateEnd(text, index);
            else if (current == '/' && StartsRegex(text, index, previous)) index = RegexEnd(text, index);
            else
            {
                if (untilClosingBrace && current == '{') depth++;
                else if (untilClosingBrace && current == '}' && depth-- == 0) return index;
                index++;
            }

            if (!char.IsWhiteSpace(current)) previous = text[index - 1];
        }

        return text.Length;
    }

    private static int QuotedEnd(char[] text, int quote)
    {
        for (var index = quote + 1; index < text.Length;)
        {
            if (text[index] == '\\') index += 2;
            else if (text[index] == text[quote] || text[index] == '\n') return index + 1;
            else index++;
        }

        return text.Length;
    }

    private static int TemplateEnd(char[] text, int tick)
    {
        for (var index = tick + 1; index < text.Length;)
        {
            if (text[index] == '\\') index += 2;
            else if (text[index] == '`') return index + 1;
            else if (text[index] == '$' && At(text, index + 1) == '{') index = BlankScriptComments(text, index + 2, untilClosingBrace: true) + 1;
            else index++;
        }

        return text.Length;
    }

    // A '/' starts a regular expression where an operand is expected: at the start, after an
    // operator or opening punctuation, or after a keyword such as return.
    private static bool StartsRegex(char[] text, int slash, char previous)
    {
        if (previous == '\0' || "(,=:[!&|?{};+-*%<>~^".Contains(previous, StringComparison.Ordinal)) return true;
        if (!IsIdentifierPart(previous)) return false;
        var end = slash;
        while (end > 0 && char.IsWhiteSpace(text[end - 1])) end--;
        var begin = end;
        while (begin > 0 && IsIdentifierPart(text[begin - 1])) begin--;
        return new string(text, begin, end - begin) is "return" or "typeof" or "case" or "do" or "else" or "in" or "of" or "void" or "yield" or "await" or "delete" or "new" or "throw";
    }

    private static int RegexEnd(char[] text, int slash)
    {
        var inClass = false;
        for (var index = slash + 1; index < text.Length && text[index] != '\n'; index++)
        {
            if (text[index] == '\\') index++;
            else if (text[index] == '[') inClass = true;
            else if (text[index] == ']') inClass = false;
            else if (text[index] == '/' && !inClass)
            {
                index++;
                while (index < text.Length && IsIdentifierPart(text[index])) index++;
                return index;
            }
        }

        return slash + 1; // not a regular expression after all: a lone '/'
    }

    // ---- Shared -------------------------------------------------------------------------------

    private static bool IsIdentifierPart(char c) => char.IsLetterOrDigit(c) || c is '_' or '$';

    private static int SkipSpace(char[] text, int index)
    {
        while (index < text.Length && char.IsWhiteSpace(text[index])) index++;
        return index;
    }

    private static int LineEnd(char[] text, int start)
    {
        var end = start;
        while (end < text.Length && text[end] != '\n') end++;
        return end;
    }

    private static int EndOf(char[] text, int start, string terminator)
    {
        var found = IndexOf(text, terminator, start);
        return found < 0 ? text.Length : found + terminator.Length;
    }

    private static int Blank(char[] text, int start, int end)
    {
        for (var index = start; index < end; index++)
        {
            if (text[index] is not ('\n' or '\r')) text[index] = ' ';
        }

        return end;
    }

    private static char At(char[] text, int index) => index >= 0 && index < text.Length ? text[index] : '\0';

    private static bool StartsWith(char[] text, int index, string value) =>
        index >= 0 && index + value.Length <= text.Length && text.AsSpan(index, value.Length).SequenceEqual(value);

    private static int IndexOf(char[] text, string value, int start) =>
        start >= text.Length ? -1 : text.AsSpan(start).IndexOf(value.AsSpan()) is var found and >= 0 ? start + found : -1;

    [GeneratedRegex(@"\b(?:HubOptions|AddHubOptions|MaximumReceiveMessageSize|HttpConnectionDispatcherOptions|ApplicationMaxBufferSize|TransportMaxBufferSize|AddSignalR|CircuitOptions|AddServerSideBlazor|AddInteractiveServerComponents|AddInteractiveServerRenderMode|ConfigureWebSocketAcceptContext|configureSignalR|withServerTimeout|withKeepAliveInterval)\b")]
    private static partial Regex TransportName();
}
