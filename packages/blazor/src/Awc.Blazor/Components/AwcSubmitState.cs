using Microsoft.AspNetCore.Components.Forms;

namespace Awc.Blazor.Components;

/// <summary>Reads the submit flush state of an <see cref="EditContext"/>.</summary>
public static class AwcSubmitState
{
    private static readonly object PendingKey = new();

    /// <summary>Returns whether a submit has reached the flush ceiling and is waiting on a bound control.</summary>
    public static bool IsPending(EditContext editContext)
    {
        ArgumentNullException.ThrowIfNull(editContext);
        return editContext.Properties.TryGetValue(PendingKey, out _);
    }

    internal static void SetPending(EditContext? editContext, object attempt, bool pending)
    {
        if (editContext is null)
        {
            return;
        }

        if (pending)
        {
            if (!editContext.Properties.TryGetValue(PendingKey, out var state))
            {
                state = new HashSet<object>();
                editContext.Properties[PendingKey] = state;
            }

            ((HashSet<object>)state!).Add(attempt);
        }
        else if (editContext.Properties.TryGetValue(PendingKey, out var state))
        {
            var attempts = (HashSet<object>)state!;
            attempts.Remove(attempt);
            if (attempts.Count == 0)
            {
                editContext.Properties.Remove(PendingKey);
            }
        }
    }
}
