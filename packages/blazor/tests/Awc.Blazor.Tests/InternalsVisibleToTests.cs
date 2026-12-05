using System.Reflection;
using System.Runtime.CompilerServices;
using Xunit;

namespace Awc.Blazor.Tests;

// FR-5, AD-2: only the Library's own test assemblies may see its internals.
// The Laboratory app and every consumer use the public API alone.
public sealed class InternalsVisibleToTests
{
    [Fact]
    public void LibraryGrantsInternalsOnlyToItsTestAssemblies()
    {
        Assert.Equal(["Awc.Blazor.Testing", "Awc.Blazor.Tests"], Friends("Awc.Blazor"));
    }

    [Fact]
    public void SsrProviderGrantsNoInternals()
    {
        Assert.Empty(Friends("Awc.Blazor.Ssr"));
    }

    private static string[] Friends(string assemblyName) =>
        Assembly.Load(new AssemblyName(assemblyName))
            .GetCustomAttributes<InternalsVisibleToAttribute>()
            .Select(attribute => attribute.AssemblyName)
            .Order(StringComparer.Ordinal)
            .ToArray();
}
