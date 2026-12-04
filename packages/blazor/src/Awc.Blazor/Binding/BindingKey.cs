using System.Runtime.CompilerServices;

namespace Awc.Blazor.Internal.Binding;

/// <summary>
/// The opaque Binding generation key of one bound pair <c>X</c>/<c>XChanged</c> (AD-7).
/// A field key is a model reference plus a field name, compared as <c>FieldIdentifier</c> compares them:
/// the model by reference, the name ordinally. A control key is Control identity plus the parameter name.
/// A field key never equals a control key.
/// </summary>
internal sealed class BindingKey : IEquatable<BindingKey>
{
    private readonly object? _model;
    private readonly string? _controlId;
    private readonly string _name;

    private BindingKey(object? model, string? controlId, string name)
    {
        _model = model;
        _controlId = controlId;
        _name = name;
    }

    /// <summary>The key of a field of <paramref name="model"/>, as the Forms adapter reads it from <c>XExpression</c>.</summary>
    /// <exception cref="ArgumentException"><paramref name="model"/> is a boxed value type, which has no stable reference.</exception>
    public static BindingKey ForField(object model, string fieldName)
    {
        ArgumentNullException.ThrowIfNull(model);
        ArgumentNullException.ThrowIfNull(fieldName);
        if (model.GetType().IsValueType)
        {
            throw new ArgumentException("A field key's model must be a reference-typed object.", nameof(model));
        }

        return new BindingKey(model, null, fieldName);
    }

    /// <summary>The key of a binding with no <c>XExpression</c>: Control identity plus the parameter name.</summary>
    public static BindingKey ForControl(string controlId, string parameterName)
    {
        ArgumentNullException.ThrowIfNull(controlId);
        ArgumentNullException.ThrowIfNull(parameterName);
        return new BindingKey(null, controlId, parameterName);
    }

    public bool Equals(BindingKey? other)
    {
        if (other is null) return false;
        if (ReferenceEquals(this, other)) return true;
        return _model is not null
            ? ReferenceEquals(_model, other._model) && string.Equals(_name, other._name, StringComparison.Ordinal)
            : other._model is null
                && string.Equals(_controlId, other._controlId, StringComparison.Ordinal)
                && string.Equals(_name, other._name, StringComparison.Ordinal);
    }

    public override bool Equals(object? obj) => Equals(obj as BindingKey);

    public override int GetHashCode() => _model is not null
        ? HashCode.Combine(0, RuntimeHelpers.GetHashCode(_model), StringComparer.Ordinal.GetHashCode(_name))
        : HashCode.Combine(1, StringComparer.Ordinal.GetHashCode(_controlId!), StringComparer.Ordinal.GetHashCode(_name));

    public static bool operator ==(BindingKey? left, BindingKey? right) => left is null ? right is null : left.Equals(right);

    public static bool operator !=(BindingKey? left, BindingKey? right) => !(left == right);

    // Names identifiers only, never the model's contents.
    public override string ToString() => _model is not null
        ? $"field {_model.GetType().Name}.{_name}"
        : $"control {_controlId}.{_name}";
}
