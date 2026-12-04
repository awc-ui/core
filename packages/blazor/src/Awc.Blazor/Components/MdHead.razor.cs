using System.Buffers;
using System.Reflection;
using System.Text;
using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Compatibility;
using Awc.Blazor.Internal.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.Options;

namespace Awc.Blazor.Components
{
    /// <summary>
    /// The head component (FR-3, AD-8): place it in the document's <c>&lt;head&gt;</c>, after
    /// <c>&lt;base href&gt;</c> and <c>&lt;ImportMap /&gt;</c>, and before the app's own stylesheets
    /// and <c>&lt;HeadOutlet /&gt;</c>. It renders the Compatibility set, the wait ceilings, and the
    /// capture module's UI strings as the <c>awc-compat</c>, <c>awc-config</c>, and
    /// <c>awc-strings</c> metas; then links Core's token and theme stylesheet, the icon font, Core's
    /// pre-upgrade rules, and the Library stylesheet; and then loads the early module as an external
    /// <c>type="module"</c> script. A separate async module observes appearance asset failures.
    /// </summary>
    /// <remarks>
    /// <para>
    /// <c>&lt;ImportMap /&gt;</c> must come before <c>&lt;MdHead /&gt;</c>: a browser without support
    /// for multiple import maps rejects an import map that follows a module script. App stylesheets go
    /// after <c>&lt;MdHead /&gt;</c>, so they can override Core's tokens and the Library's rules.
    /// </para>
    /// <para>
    /// Every URL is resolved through <see cref="ComponentBase.Assets"/>, so it is fingerprinted when
    /// the app maps static assets, and it is relative, so it resolves against the app's base URI. It
    /// renders no inline script, no <c>&lt;style&gt;</c> element, and no <c>style</c> or event-handler
    /// attribute.
    /// </para>
    /// <para>
    /// It reads only <see cref="IOptions{TOptions}"/> of <see cref="AwcBlazorOptions"/>, which every
    /// Blazor host resolves, so it renders the defaults even before <c>AddAwcBlazor</c> is called.
    /// </para>
    /// </remarks>
    public sealed partial class MdHead : ComponentBase
    {
        private MdHeadModel _model = default!;
        private string _config = string.Empty;
        private string _strings = string.Empty;

        [Inject]
        internal IOptions<AwcBlazorOptions> Options { get; set; } = default!;

        /// <summary>
        /// The Content Security Policy nonce of this response. When it has any character other than
        /// white space, every <c>&lt;link&gt;</c> and <c>&lt;script&gt;</c> carry it as
        /// <c>nonce</c>; when it is <see langword="null"/>, empty, or only white space, none does. The
        /// metas never carry it.
        /// </summary>
        [Parameter]
        public string? Nonce { get; set; }

        // Null leaves the attribute out: a blank nonce matches no CSP nonce source.
        private string? NonceAttribute => string.IsNullOrWhiteSpace(Nonce) ? null : Nonce;

        /// <inheritdoc />
        protected override void OnInitialized()
        {
            _model = MdHeadModel.Embedded;
            var options = Options.Value;
            _config = MdHeadModel.ConfigJson(options);
            _strings = MdHeadModel.StringsJson(options.Strings);
        }
    }
}

namespace Awc.Blazor.Internal.Components
{
    /// <summary>
    /// What <c>MdHead</c> renders apart from the options (Story 1.11): the <c>awc-compat</c> meta from
    /// the version file, and the asset keys under the <see cref="AwcCompatibilitySet.AssetBasePath"/>
    /// of the running assembly's expected set, the version its assets are mapped under. Pure: the same
    /// bytes and assembly give the same model. The model of the embedded version file is built once
    /// per process.
    /// </summary>
    internal sealed class MdHeadModel
    {
        /// <summary>The stylesheets under the asset base path, in link order.</summary>
        internal static readonly IReadOnlyList<(string Kind, string File)> StylesheetFiles =
        [
            ("tokens", "core/md3/md3.css"),
            (IconFontKind, "awc-fonts.css"),
            ("pre-upgrade", "core/md3/pre-upgrade.css"),
            ("library", "awc-blazor.css"),
        ];

        internal const string IconFontKind = "icon-font-rules";
        internal const string IconFontFile = "fonts/material-symbols-outlined.woff2";

        /// <summary>The early module under the asset base path.</summary>
        internal const string EarlyModuleFile = "awc-early.js";
        internal const string AppearanceModuleFile = "awc-appearance-assets.js";

        private static readonly Lazy<MdHeadModel> s_embedded = new(
            () => Create(ReadEmbedded(), typeof(MdHeadModel).Assembly),
            LazyThreadSafetyMode.ExecutionAndPublication);

        private MdHeadModel(AwcCompatibilitySet compatibility, AwcCompatibilitySet expected)
        {
            Compatibility = compatibility;
            CompatJson = Json(writer =>
            {
                // The canonical key order, the one the build writes.
                writer.WriteString(AwcCompatibilitySet.LibraryMember, compatibility.Library);
                writer.WriteString(AwcCompatibilitySet.CoreMember, compatibility.Core);
                writer.WriteNumber(AwcCompatibilitySet.ProtocolMember, compatibility.Protocol);
            });
            AssetBasePath = expected.AssetBasePath;
            Stylesheets = [.. StylesheetFiles.Select(asset => (asset.Kind, AssetBasePath + asset.File))];
            IconFontKey = AssetBasePath + IconFontFile;
            EarlyModuleKey = AssetBasePath + EarlyModuleFile;
            AppearanceModuleKey = AssetBasePath + AppearanceModuleFile;
        }

        /// <summary>The model of the version file embedded in Awc.Blazor.dll, built on first use.</summary>
        internal static MdHeadModel Embedded => s_embedded.Value;

        /// <summary>The set <see cref="CompatJson"/> carries: the version file's, or the assembly's when the file is unusable.</summary>
        internal AwcCompatibilitySet Compatibility { get; }

        /// <summary>The base path of every asset key: the running assembly's, whatever the version file says.</summary>
        internal string AssetBasePath { get; }

        /// <summary>The <c>awc-compat</c> meta's content: the version file's values in canonical order (library, core, protocol).</summary>
        internal string CompatJson { get; }

        /// <summary>The <see cref="StylesheetFiles"/> as asset keys, in link order.</summary>
        internal IReadOnlyList<(string Kind, string Key)> Stylesheets { get; }

        internal string IconFontKey { get; }

        internal string EarlyModuleKey { get; }

        internal string AppearanceModuleKey { get; }

        /// <summary>
        /// The model of a version file. The asset keys always come from the running assembly's
        /// expected set, with Core's version equal to the Library's (lockstep), since the assets are
        /// mapped under that version. The meta carries the file's values; a file that is missing or
        /// fails <see cref="AwcCompatibilitySet.TryParse"/> carries the expected set instead. When
        /// <c>AddAwcBlazor</c> registered the startup check, it reports such a file, and a file whose
        /// values differ from the expected set. Never throws.
        /// </summary>
        internal static MdHeadModel Create(byte[]? versionFile, Assembly assembly)
        {
            var (library, protocol) = AwcCompatibilitySet.Expected(assembly);
            var expected = new AwcCompatibilitySet(library, library, protocol);
            var meta = versionFile is not null && AwcCompatibilitySet.TryParse(versionFile, out var set) ? set : expected;
            return new MdHeadModel(meta, expected);
        }

        /// <summary>The <c>awc-config</c> meta's content: each wait ceiling in whole milliseconds, truncated.</summary>
        internal static string ConfigJson(AwcBlazorOptions options)
        {
            ArgumentNullException.ThrowIfNull(options);
            return Json(writer =>
            {
                writer.WriteNumber("submitFlushMs", Milliseconds(options.SubmitFlushCeiling));
                writer.WriteNumber("assetFailureMs", Milliseconds(options.AssetFailureCeiling));
                writer.WriteNumber("assetSlowMs", Milliseconds(options.AssetSlowThreshold));
                writer.WriteNumber("abandonmentMs", Milliseconds(options.AbandonmentCeiling));
                writer.WriteNumber("serverRenderMs", Milliseconds(options.ServerRenderCeiling));
            });
        }

        /// <summary>The <c>awc-strings</c> meta's content: the strings the capture module shows.</summary>
        internal static string StringsJson(AwcUiStrings strings)
        {
            ArgumentNullException.ThrowIfNull(strings);
            return Json(writer =>
            {
                writer.WriteString("slow", strings.Slow);
                writer.WriteString("failed", strings.Failed);
                writer.WriteString("retry", strings.Retry);
                writer.WriteString("unsavedInput", strings.UnsavedInput);
                writer.WriteString("editTooLarge", strings.EditTooLarge);
                writer.WriteString("reloadWarning", strings.ReloadWarning);
                writer.WriteString("pending", strings.Pending);
            });
        }

        // The options keep every ceiling within 1 ms to int.MaxValue ms, so the count fits.
        private static int Milliseconds(TimeSpan ceiling) => checked((int)(ceiling.Ticks / TimeSpan.TicksPerMillisecond));

        // One compact object, with Utf8JsonWriter's default escaping: markup characters in a string
        // are written as \u escapes, so the content can never close the attribute or open an element.
        private static string Json(Action<Utf8JsonWriter> members)
        {
            var buffer = new ArrayBufferWriter<byte>();
            using (var writer = new Utf8JsonWriter(buffer))
            {
                writer.WriteStartObject();
                members(writer);
                writer.WriteEndObject();
            }

            return Encoding.UTF8.GetString(buffer.WrittenSpan);
        }

        private static byte[]? ReadEmbedded()
        {
            try
            {
                return new EmbeddedAwcVersionFileSource().Read();
            }
            catch (Exception)
            {
                // An unreadable resource is an unusable file: the assembly's own set is used.
                return null;
            }
        }
    }
}
