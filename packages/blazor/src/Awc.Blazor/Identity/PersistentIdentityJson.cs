using System.Diagnostics.CodeAnalysis;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Components;

namespace Awc.Blazor.Internal.Identity;

// JsonElement is a JSON DOM with a built-in converter, not a reflected application model.
// The framework writes the element's object directly: no byte[] base64 or string envelope.
internal static class PersistentIdentityJson
{
    [UnconditionalSuppressMessage("Trimming", "IL2026", Justification = "JsonElement uses the built-in JSON DOM converter and requires no reflected application members.")]
    internal static void Persist(PersistentComponentState state, string key, byte[] bytes)
    {
        using var document = JsonDocument.Parse(bytes);
        state.PersistAsJson(key, document.RootElement);
    }

    [UnconditionalSuppressMessage("Trimming", "IL2026", Justification = "JsonElement uses the built-in JSON DOM converter and requires no reflected application members.")]
    internal static bool Take(PersistentComponentState state, string key, out byte[] bytes)
    {
        if (state.TryTakeFromJson<JsonElement>(key, out var element))
        {
            bytes = Encoding.UTF8.GetBytes(element.GetRawText());
            return true;
        }
        bytes = [];
        return false;
    }
}
