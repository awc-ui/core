using System.Globalization;
using Awc.Blazor.Internal.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace Awc.Blazor.Internal.Compatibility;

/// <summary>
/// The options type whose start-up validation (<c>ValidateOnStart</c>) runs the
/// Compatibility-set check. It carries no settings.
/// </summary>
internal sealed class AwcCompatibilityStartup
{
}

/// <summary>
/// Compares the embedded version file with the running assembly's own version metadata when
/// the host starts, before it serves its first response (AD-10, FR-50). It reports through
/// <see cref="IAwcDiagnostics"/> and always returns success: neither a mismatch nor a failure
/// of the diagnostics port or a logging provider throws or blocks start (AD-17).
/// </summary>
internal sealed class AwcCompatibilityStartupValidator(IServiceScopeFactory scopes, IAwcVersionFileSource source)
    : IValidateOptions<AwcCompatibilityStartup>
{
    public ValidateOptionsResult Validate(string? name, AwcCompatibilityStartup options)
    {
        // ValidateOnStart validates the default instance only; any other name is not this check's.
        if (name is not null && name != Options.DefaultName)
        {
            return ValidateOptionsResult.Skip;
        }

        try
        {
            Check();
        }
        catch (Exception)
        {
            // Resolving the diagnostics port, a report, or a logging provider failed. There is
            // nowhere left to report it, and start must go on.
        }

        return ValidateOptionsResult.Success;
    }

    private void Check()
    {
        var (library, protocol) = AwcCompatibilitySet.Expected(typeof(AwcCompatibilitySet).Assembly);
        IServiceScope? scope = null;
        try
        {
            // IAwcDiagnostics is scoped, and the validator runs from the root provider.
            IAwcDiagnostics Diagnostics() => (scope ??= scopes.CreateScope()).ServiceProvider.GetRequiredService<IAwcDiagnostics>();

            if (!TryRead(out var set))
            {
                Diagnostics().VersionFileInvalid();
                return;
            }

            if (!string.Equals(set.Library, library, StringComparison.Ordinal))
            {
                Diagnostics().CompatibilitySetMismatch(AwcCompatibilitySet.LibraryMember, set.Library, library);
            }

            // Library and Core release in lockstep, so Core's expected version is the Library's.
            if (!string.Equals(set.Core, library, StringComparison.Ordinal))
            {
                Diagnostics().CompatibilitySetMismatch(AwcCompatibilitySet.CoreMember, set.Core, library);
            }

            if (set.Protocol != protocol)
            {
                Diagnostics().CompatibilitySetMismatch(
                    AwcCompatibilitySet.ProtocolMember,
                    set.Protocol.ToString(CultureInfo.InvariantCulture),
                    protocol.ToString(CultureInfo.InvariantCulture));
            }
        }
        finally
        {
            scope?.Dispose();
        }
    }

    private bool TryRead([System.Diagnostics.CodeAnalysis.NotNullWhen(true)] out AwcCompatibilitySet? set)
    {
        byte[]? bytes;
        try
        {
            bytes = source.Read();
        }
        catch (Exception)
        {
            // A source that fails is reported as an invalid file; start goes on.
            bytes = null;
        }

        set = null;
        return bytes is not null && AwcCompatibilitySet.TryParse(bytes, out set);
    }
}
