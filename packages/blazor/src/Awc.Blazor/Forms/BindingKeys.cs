using System.Linq.Expressions;
using Awc.Blazor.Internal.Binding;
using Microsoft.AspNetCore.Components.Forms;

namespace Awc.Blazor.Internal.Forms;

/// <summary>
/// The Forms adapter's half of the AD-7 generation key (FR-16): it reads <c>XExpression</c> through
/// <see cref="FieldIdentifier"/> and hands the binding core an opaque <see cref="BindingKey"/>, so the core
/// never sees a Blazor type. The key depends on the model reference and field name only, never on the
/// expression or delegate instance a re-render passes.
/// </summary>
internal static class BindingKeys
{
    /// <summary>
    /// The key of the field <paramref name="expression"/> names, or, with no expression, of
    /// <paramref name="controlId"/> plus <paramref name="parameterName"/>.
    /// </summary>
    /// <exception cref="ArgumentException">
    /// <see cref="FieldIdentifier.Create{TField}(Expression{Func{TField}})"/> does not support the expression.
    /// </exception>
    public static BindingKey From<T>(Expression<Func<T>>? expression, string controlId, string parameterName)
    {
        ArgumentNullException.ThrowIfNull(controlId);
        ArgumentNullException.ThrowIfNull(parameterName);
        if (expression is null) return BindingKey.ForControl(controlId, parameterName);
        var field = FieldIdentifier.Create(expression);
        return BindingKey.ForField(field.Model, field.FieldName);
    }
}
