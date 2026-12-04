using Microsoft.Extensions.Logging;

namespace Awc.Blazor.Internal.Diagnostics;

/// <summary>One declared message argument. Kinds name identifiers, never field values.</summary>
internal sealed record AwcDiagnosticArg(string Name, string Kind);

/// <summary>A diagnostic from the registry (AD-17): its ID, log category, level, and message template.</summary>
internal sealed class AwcDiagnosticDescriptor
{
    public AwcDiagnosticDescriptor(
        string id,
        string name,
        string area,
        LogLevel level,
        string message,
        IReadOnlyList<AwcDiagnosticArg> args,
        bool throwsInDevelopment)
    {
        Id = id;
        Name = name;
        Area = area;
        Category = "Awc.Blazor." + area;
        Level = level;
        Message = message;
        Args = args;
        ThrowsInDevelopment = throwsInDevelopment;
        EventId = new EventId(int.Parse(id.AsSpan(3), System.Globalization.CultureInfo.InvariantCulture), id);
    }

    public string Id { get; }

    public EventId EventId { get; }

    public string Name { get; }

    public string Area { get; }

    public string Category { get; }

    public LogLevel Level { get; }

    /// <summary>The message template, prefixed with the ID, with <c>{argName}</c> placeholders.</summary>
    public string Message { get; }

    public IReadOnlyList<AwcDiagnosticArg> Args { get; }

    /// <summary>Carried for Story 1.7; this story only logs.</summary>
    public bool ThrowsInDevelopment { get; }
}
