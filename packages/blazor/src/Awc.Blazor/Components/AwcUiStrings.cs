using System.Runtime.CompilerServices;

namespace Awc.Blazor.Components;

/// <summary>
/// The text the Library shows in the browser itself, the one resource table (AD-26), read as
/// <see cref="AwcBlazorOptions.Strings"/>. The defaults are English. <c>MdHead</c> writes every
/// string into its <c>awc-strings</c> meta, for the capture module.
/// </summary>
/// <remarks>
/// Each value is plain text, never markup: it is written as JSON text inside a meta element's
/// <c>content</c> attribute. Localization is not part of this release.
/// </remarks>
public sealed class AwcUiStrings
{
    private string _slow = "Still loading";
    private string _failed = "Could not load";
    private string _retry = "Retry";
    private string _unsavedInput = "Unsaved input";
    private string _editTooLarge = "This edit is too large to save. Shorten the text and try again.";
    private string _reloadWarning = "Retry reloads the page and may discard unsaved input.";
    private string _pending = "Pending";

    internal AwcUiStrings()
    {
    }

    /// <summary>Shown while a control is still loading. The default is "Still loading".</summary>
    /// <exception cref="ArgumentException">The value is <see langword="null"/>, empty, or only white space; the previous value is kept.</exception>
    public string Slow
    {
        get => _slow;
        set => _slow = Text(value);
    }

    /// <summary>Shown when a control could not load. The default is "Could not load".</summary>
    /// <exception cref="ArgumentException">The value is <see langword="null"/>, empty, or only white space; the previous value is kept.</exception>
    public string Failed
    {
        get => _failed;
        set => _failed = Text(value);
    }

    /// <summary>The label of the action that loads a failed control again. The default is "Retry".</summary>
    /// <exception cref="ArgumentException">The value is <see langword="null"/>, empty, or only white space; the previous value is kept.</exception>
    public string Retry
    {
        get => _retry;
        set => _retry = Text(value);
    }

    /// <summary>Marks input the user typed that has not reached the app yet. The default is "Unsaved input".</summary>
    /// <exception cref="ArgumentException">The value is <see langword="null"/>, empty, or only white space; the previous value is kept.</exception>
    public string UnsavedInput
    {
        get => _unsavedInput;
        set => _unsavedInput = Text(value);
    }

    /// <summary>Explains that a field edit exceeds the transport limit and needs a shorter value.</summary>
    /// <exception cref="ArgumentException">The value is <see langword="null"/>, empty, or only white space; the previous value is kept.</exception>
    public string EditTooLarge
    {
        get => _editTooLarge;
        set => _editTooLarge = Text(value);
    }

    /// <summary>Explains that retry reloads the page and can discard unsaved input.</summary>
    public string ReloadWarning
    {
        get => _reloadWarning;
        set => _reloadWarning = Text(value);
    }

    /// <summary>
    /// Announces a submit waiting for the app. The default is "Pending".
    /// </summary>
    /// <exception cref="ArgumentException">The value is <see langword="null"/>, empty, or only white space; the previous value is kept.</exception>
    public string Pending
    {
        get => _pending;
        set => _pending = Text(value);
    }

    // Validates before any assignment, so a rejected value leaves the previous one in place.
    private static string Text(string value, [CallerMemberName] string property = "")
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            throw new ArgumentException($"AwcUiStrings.{property} must be text that is not empty or only white space.", nameof(value));
        }

        return value;
    }
}
