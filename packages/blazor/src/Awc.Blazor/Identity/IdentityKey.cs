using System.Globalization;
using System.Linq.Expressions;
using System.Runtime.CompilerServices;
using System.Text;
using Microsoft.AspNetCore.Components;

namespace Awc.Blazor.Internal.Identity;

// Snapshot only the first ParameterView. Attribute spelling is case insensitive; values are not.
internal sealed class IdentityAttributes
{
    private bool _captured;
    internal string? Id { get; private set; }
    internal string? Name { get; private set; }
    internal void Capture(ParameterView parameters)
    {
        if (_captured) return;
        _captured = true;
        foreach (var parameter in parameters)
        {
            if (parameter.Value is IEnumerable<KeyValuePair<string, object>> attributes &&
                parameter.Name is "AdditionalAttributes" or "UnmatchedAttributes")
                foreach (var attribute in attributes) Set(attribute.Key, attribute.Value);
            Set(parameter.Name, parameter.Value);
        }
    }
    private void Set(string name, object? value)
    {
        var isId = name.Equals("id", StringComparison.OrdinalIgnoreCase);
        var isName = name.Equals("name", StringComparison.OrdinalIgnoreCase);
        if (!isId && !isName) return;
        var text = Convert.ToString(value, CultureInfo.InvariantCulture);
        if (string.IsNullOrEmpty(text)) return;
        if (isId) Id = text;
        if (isName) Name = text;
    }
}

internal sealed record IdentityKey(string Digest, string Component, string DeclaringType, string Source, string MemberPath, string? IdDigest)
{
    // Only the digest is retained: id/name text never leaves the synchronous key calculation.
    internal string CanonicalKey => Digest;
    internal static IdentityKey Create(Type component, IdentityAttributes attributes, LambdaExpression? expression)
    {
        var path = MemberIdentityPath.Read(expression);
        var type = MemberIdentityPath.TypeName(component);
        var source = attributes.Id is not null ? "id" : attributes.Name is not null ? "name" : path is not null ? "memberPath" : "type";
        var suffix = source switch
        {
            "id" => "id:" + attributes.Id,
            "name" => "name:" + attributes.Name,
            "memberPath" => "path:" + path!.Value.DeclaringType + ":" + path.Value.Chain,
            _ => "type",
        };
        return new(DigestOf((component.FullName ?? type) + "|" + suffix), component.Name.Split('`')[0], path?.DeclaringType ?? type,
            source, path?.Chain ?? "-", attributes.Id is null ? null : DigestOf(attributes.Id));
    }
    internal static string DigestOf(string value)
    {
        ulong hash = 14695981039346656037;
        foreach (var b in Encoding.UTF8.GetBytes(value)) hash = unchecked((hash ^ b) * 1099511628211);
        return hash.ToString("x16", CultureInfo.InvariantCulture);
    }
}

internal readonly record struct MemberIdentityPath(string DeclaringType, string Chain)
{
    internal static string TypeName(Type type)
    {
        while (type.IsDefined(typeof(CompilerGeneratedAttribute), false) || type.Name.Contains('<') || type.Name.Contains('$'))
        {
            if (type.DeclaringType is null) return "-";
            type = type.DeclaringType;
        }
        return (type.IsGenericType ? type.GetGenericTypeDefinition() : type).FullName ?? "-";
    }
    internal static MemberIdentityPath? Read(LambdaExpression? expression)
    {
        if (expression is null) return null;
        var parts = new List<string>();
        Type? root = null;
        bool Walk(Expression? node)
        {
            switch (node)
            {
                case UnaryExpression { NodeType: ExpressionType.Convert or ExpressionType.ConvertChecked } unary:
                    return Walk(unary.Operand);
                case MemberExpression member:
                    if (member.Expression is null) root = member.Member.DeclaringType;
                    else if (!Walk(member.Expression)) return false;
                    if (!member.Member.Name.Contains('<') && !member.Member.Name.Contains('$')) parts.Add(member.Member.Name);
                    return true;
                case ConstantExpression constant:
                    root = constant.Type;
                    return true;
                case BinaryExpression { NodeType: ExpressionType.ArrayIndex } array:
                    if (!Walk(array.Left)) return false;
                    parts.Add("[]"); return true;
                case IndexExpression index when index.Object is not null:
                    if (!Walk(index.Object)) return false;
                    parts.Add("[]"); return true;
                case MethodCallExpression call when call.Object is not null &&
                    (call.Method.Name == "get_Item" || call.Method.Name == "Get" && call.Object.Type.IsArray):
                    if (!Walk(call.Object)) return false;
                    parts.Add("[]"); return true;
                default: return false;
            }
        }
        if (!Walk(expression.Body) || root is null || parts.Count == 0) return null;
        return new(TypeName(root), string.Join('.', parts).Replace(".[]", "[]", StringComparison.Ordinal));
    }
}
