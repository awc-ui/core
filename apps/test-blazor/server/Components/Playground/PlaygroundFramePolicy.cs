namespace Awc.Blazor.Prototype.Components.Playground;

// ASP.NET's default Interactive Server CSP allows only same-origin framing.
// This lab intentionally embeds previews from a distinct, exact loopback origin.
public static class PlaygroundFramePolicy
{
    public static async Task AllowValidatedParent(HttpContext context, Func<Task> next)
    {
        if (context.Request.Path.StartsWithSegments("/playground") &&
            ValidateOrigin(context.Request.Query["parentOrigin"].ToString()) is { } origin)
        {
            context.Response.OnStarting(() =>
            {
                // Preserve all other policy directives and the defaults for every other route.
                var policies = context.Response.Headers.ContentSecurityPolicy
                    .Select(policy => string.Join("; ", (policy ?? "").Split(';', StringSplitOptions.RemoveEmptyEntries)
                        .Select(directive => directive.Trim())
                        .Where(directive => directive.Length > 0 && !string.Equals(
                            directive.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault(),
                            "frame-ancestors", StringComparison.OrdinalIgnoreCase))
                        .Append($"frame-ancestors 'self' {origin}")))
                    .ToArray();
                context.Response.Headers.ContentSecurityPolicy = policies.Length > 0
                    ? policies : [$"frame-ancestors 'self' {origin}"];
                context.Response.Headers.Remove("X-Frame-Options");
                return Task.CompletedTask;
            });
        }
        await next();
    }

    private static string? ValidateOrigin(string value)
    {
        if (value.Length is 0 or > 256 || !Uri.TryCreate(value, UriKind.Absolute, out var uri) ||
            uri.Scheme is not ("http" or "https") ||
            uri.Host is not ("localhost" or "127.0.0.1" or "[::1]") ||
            uri.UserInfo.Length != 0 || uri.AbsolutePath != "/" || uri.Query.Length != 0 || uri.Fragment.Length != 0 ||
            uri.GetComponents(UriComponents.SchemeAndServer, UriFormat.UriEscaped) != value) return null;
        return value;
    }
}
