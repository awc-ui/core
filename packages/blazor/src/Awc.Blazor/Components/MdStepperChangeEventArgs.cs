namespace Awc.Blazor.Components;

/// <summary>A committed Core navigation between registered steps.</summary>
/// <param name="Key">The active step key.</param>
/// <param name="PreviousKey">The preceding step key.</param>
public sealed record MdStepperChangeEventArgs(string Key, string PreviousKey);
