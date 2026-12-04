using Awc.Blazor.Internal.Diagnostics;
using Microsoft.AspNetCore.Components;

namespace Awc.Blazor.Internal.Components;

/// <summary>
/// Enforces a component's immutable parameters for both Md bases (FR-13). The baseline is the
/// first parameter set: a parameter present in it keeps the value it had there, and one absent
/// from it keeps the value the component had before that set. Later values compare with
/// <see cref="object.Equals(object?, object?)"/>; a parameter absent at first and present later
/// is a change. A parameter set that changes any immutable parameter reports
/// ImmutableParameterChanged once, naming the first changed parameter: in Development the
/// diagnostics port throws. In Production the base applies the whole set (cascading values
/// included) and then puts the baseline values back, so every other parameter still applies.
/// </summary>
internal sealed class ImmutableParameterGuard
{
    private Dictionary<string, object?>? _baseline;
    private HashSet<string>? _presentAtFirst;

    /// <summary>
    /// Returns null when <paramref name="parameters"/> changes no immutable parameter; otherwise
    /// reports the change and returns the baseline values to restore.
    /// </summary>
    /// <param name="parameters">The incoming parameter set.</param>
    /// <param name="immutable">Names of parameters frozen after initialization.</param>
    /// <param name="current">Reads a parameter's current value; called only on the first set, for absent parameters.</param>
    /// <param name="component">The component name used in diagnostics.</param>
    /// <param name="diagnostics">Reports a change to an immutable parameter.</param>
    public Dictionary<string, object?>? Check(
        ParameterView parameters,
        IReadOnlyList<string> immutable,
        Func<string, object?> current,
        string component,
        IAwcDiagnostics diagnostics)
    {
        if (immutable.Count == 0)
        {
            return null;
        }

        if (_baseline is null)
        {
            _baseline = new(StringComparer.Ordinal);
            _presentAtFirst = new(StringComparer.Ordinal);
            foreach (var name in immutable)
            {
                if (parameters.TryGetValue<object?>(name, out var value))
                {
                    _baseline[name] = value;
                    _presentAtFirst.Add(name);
                }
                else
                {
                    _baseline[name] = current(name);
                }
            }

            return null;
        }

        Dictionary<string, object?>? restore = null;
        string? first = null;
        foreach (var name in immutable)
        {
            if (!parameters.TryGetValue<object?>(name, out var value))
            {
                continue;
            }

            var baseline = _baseline[name];
            if (_presentAtFirst!.Contains(name) && Equals(baseline, value))
            {
                continue;
            }

            first ??= name;
            (restore ??= new(StringComparer.Ordinal))[name] = baseline;
        }

        if (first is not null)
        {
            diagnostics.ImmutableParameterChanged(component, first);
        }

        return restore;
    }
}
