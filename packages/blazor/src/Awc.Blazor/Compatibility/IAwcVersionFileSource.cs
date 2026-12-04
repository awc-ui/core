namespace Awc.Blazor.Internal.Compatibility;

/// <summary>
/// Supplies the Compatibility-set version file that the startup check reads. The default is
/// the file embedded in Awc.Blazor.dll; tests replace it through DI.
/// </summary>
internal interface IAwcVersionFileSource
{
    /// <summary>The file's bytes, or null when there is no file.</summary>
    byte[]? Read();
}

/// <summary>Reads <see cref="AwcCompatibilitySet.ResourceName"/> from Awc.Blazor.dll.</summary>
internal sealed class EmbeddedAwcVersionFileSource : IAwcVersionFileSource
{
    public byte[]? Read()
    {
        using var stream = typeof(EmbeddedAwcVersionFileSource).Assembly.GetManifestResourceStream(AwcCompatibilitySet.ResourceName);
        if (stream is null)
        {
            return null;
        }

        using var buffer = new MemoryStream();
        stream.CopyTo(buffer);
        return buffer.ToArray();
    }
}
