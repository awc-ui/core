namespace Awc.Blazor.Prerendering;

/// <summary>The kind of an <see cref="AwcPrerenderResult"/> (AD-12, FR-39).</summary>
public enum AwcPrerenderResultKind
{
    /// <summary>HTML of the Core host. The component renders it inside its Shell.</summary>
    Host,

    /// <summary>HTML of the Core host with its shadow root. Components do not render this kind yet: the Shell stays empty.</summary>
    ShadowRoot,

    /// <summary>HTML that stands in for the Core host until the script upgrades it. The component renders it inside its Shell.</summary>
    Placeholder,

    /// <summary>The request could not be rendered as given. There is no HTML, and the Shell stays empty.</summary>
    MalformedInput,

    /// <summary>The provider failed. There is no HTML, and the Shell stays empty.</summary>
    Internal,
}

/// <summary>What the prerender port returns for one request (AD-12): a kind and its HTML.</summary>
public sealed class AwcPrerenderResult
{
    private AwcPrerenderResult(AwcPrerenderResultKind kind, string html)
    {
        Kind = kind;
        Html = html;
    }

    /// <summary>The kind of result.</summary>
    public AwcPrerenderResultKind Kind { get; }

    /// <summary>
    /// The HTML, inserted into the page unchanged; empty for <see cref="AwcPrerenderResultKind.MalformedInput"/>
    /// and <see cref="AwcPrerenderResultKind.Internal"/>. Every request value in it must already be encoded (NFR-6).
    /// </summary>
    public string Html { get; }

    /// <summary>A <see cref="AwcPrerenderResultKind.Host"/> result.</summary>
    /// <param name="html">HTML of the Core host, with every request value encoded.</param>
    /// <returns>The result.</returns>
    /// <exception cref="ArgumentNullException"><paramref name="html"/> is <see langword="null"/>.</exception>
    public static AwcPrerenderResult Host(string html) => WithHtml(AwcPrerenderResultKind.Host, html);

    /// <summary>A <see cref="AwcPrerenderResultKind.ShadowRoot"/> result.</summary>
    /// <param name="html">HTML of the Core host with its shadow root, with every request value encoded.</param>
    /// <returns>The result.</returns>
    /// <exception cref="ArgumentNullException"><paramref name="html"/> is <see langword="null"/>.</exception>
    public static AwcPrerenderResult ShadowRoot(string html) => WithHtml(AwcPrerenderResultKind.ShadowRoot, html);

    /// <summary>A <see cref="AwcPrerenderResultKind.Placeholder"/> result.</summary>
    /// <param name="html">HTML that stands in for the Core host, with every request value encoded.</param>
    /// <returns>The result.</returns>
    /// <exception cref="ArgumentNullException"><paramref name="html"/> is <see langword="null"/>.</exception>
    public static AwcPrerenderResult Placeholder(string html) => WithHtml(AwcPrerenderResultKind.Placeholder, html);

    /// <summary>A result without HTML.</summary>
    /// <param name="kind"><see cref="AwcPrerenderResultKind.MalformedInput"/> or <see cref="AwcPrerenderResultKind.Internal"/>.</param>
    /// <returns>The result, whose <see cref="Html"/> is empty.</returns>
    /// <exception cref="ArgumentOutOfRangeException"><paramref name="kind"/> is any other value.</exception>
    public static AwcPrerenderResult Failure(AwcPrerenderResultKind kind) =>
        kind is AwcPrerenderResultKind.MalformedInput or AwcPrerenderResultKind.Internal
            ? new AwcPrerenderResult(kind, string.Empty)
            : throw new ArgumentOutOfRangeException(nameof(kind), kind, "Only MalformedInput and Internal results carry no HTML.");

    private static AwcPrerenderResult WithHtml(AwcPrerenderResultKind kind, string html)
    {
        ArgumentNullException.ThrowIfNull(html);
        return new AwcPrerenderResult(kind, html);
    }
}
