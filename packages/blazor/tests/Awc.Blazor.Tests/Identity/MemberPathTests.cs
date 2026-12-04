using System.Globalization;
using System.Linq.Expressions;
using System.Text.Json;
using Awc.Blazor.Internal.Identity;
using Microsoft.AspNetCore.Components;
using Xunit;
namespace Awc.Blazor.Tests.Identity;

public sealed class MemberPathTests
{
    private sealed class ThrowingText
    {
        public override string ToString() => throw new InvalidOperationException("Unrelated parameter must not be formatted");
    }
    [Fact] public void UnrelatedParametersAndAttributesAreNeverFormatted()
    {
        var attributes = new IdentityAttributes();
        attributes.Capture(ParameterView.FromDictionary(new Dictionary<string, object?>
        {
            ["Value"] = new ThrowingText(),
            ["AdditionalAttributes"] = new Dictionary<string, object> { ["data-custom"] = new ThrowingText(), ["ID"] = 42 },
        }));
        Assert.Equal("42", attributes.Id);
    }
    private sealed class Model { public string Name { get; set; } = ""; public string Text { get; set; } = ""; public string Title { get; set; } = ""; public int Count { get; set; } public string Theme { get; set; } = ""; }
    private readonly Model _model = new();
    private static class Settings { public static Model Current { get; } = new(); }
    private Model GetModel() => _model;
    private sealed class Editor<T> { }
    [Theory]
    [InlineData("type")]
    [InlineData("id")]
    [InlineData("name")]
    [InlineData("memberPath")]
    public void ClosedGenericComponentTypesHaveDistinctKeysAndNormalizedDiagnostics(string source)
    {
        var attributes = new IdentityAttributes();
        if (source is "id" or "name")
            attributes.Capture(ParameterView.FromDictionary(new Dictionary<string, object?> { [source] = "same" }));
        Expression<Func<string>>? path = source == "memberPath" ? () => _model.Name : null;
        var integer = IdentityKey.Create(typeof(Editor<int>), attributes, path);
        var text = IdentityKey.Create(typeof(Editor<string>), attributes, path);
        Assert.NotEqual(integer.Digest, text.Digest);
        Assert.Equal(integer.DeclaringType, text.DeclaringType);
        Assert.Equal(integer.MemberPath, text.MemberPath);
        Assert.Equal(integer.Component, text.Component);
        Assert.DoesNotContain("System.Int32", integer.DeclaringType);
        if (source == "type")
            Assert.Equal(IdentityKey.DigestOf(typeof(Editor<int>).FullName + "|type"), integer.Digest);
    }
    [Fact] public void FixturePinsEveryExpressionCase()
    {
        var item=new Model(); var group=new Model(); var Items=new List<Model>{item}; var rows=new[]{item};var matrix=new Model[,]{{item}};var m=item;int index=0,i=0;
        Expression<Func<string>> captured=()=>_model.Name;
        var cases=new Dictionary<string,LambdaExpression> {
            ["model"]=(Expression<Func<string>>)(()=>_model.Name),["item"]=(Expression<Func<string>>)(()=>item.Text),
            ["nested"]=(Expression<Func<string>>)(()=>group.Title),["closure-this"]=captured,
            ["indexer"]=(Expression<Func<string>>)(()=>Items[index].Text),["array"]=(Expression<Func<string>>)(()=>rows[i].Text),
            ["array-get"]=(Expression<Func<string>>)(()=>matrix[i,index].Text),
            ["static"]=(Expression<Func<string>>)(()=>Settings.Current.Theme),["convert"]=(Expression<Func<object>>)(()=> (object)m.Count),
            ["call"]=(Expression<Func<string>>)(()=>GetModel().Name),
        };
        var root=Path.GetFullPath(Path.Combine(AppContext.BaseDirectory,"../../../../../protocol/fixtures/identity/member-paths.json"));
        using var doc=JsonDocument.Parse(File.ReadAllText(root));
        foreach(var test in doc.RootElement.GetProperty("cases").EnumerateArray())
        {
            var path=MemberIdentityPath.Read(cases[test.GetProperty("case").GetString()!]);
            Assert.Equal(test.GetProperty("chain").ValueKind==JsonValueKind.Null?null:test.GetProperty("chain").GetString(),path?.Chain);
            Assert.Equal(test.GetProperty("declaringType").ValueKind == JsonValueKind.Null ? null : test.GetProperty("declaringType").GetString(), path?.DeclaringType);
            if(path is not null) Assert.DoesNotContain("DisplayClass",path.Value.DeclaringType);
        }
        Assert.Equal(doc.RootElement.GetProperty("genericDeclaringType").GetString(), MemberIdentityPath.TypeName(typeof(Editor<int>)));
    }
    [Fact] public void AttributeSnapshotIsCaseInsensitiveInvariantAndFirstOnly()
    {
        var before=CultureInfo.CurrentCulture;
        try {
            CultureInfo.CurrentCulture=CultureInfo.GetCultureInfo("de-DE");var attrs=new IdentityAttributes();
            attrs.Capture(ParameterView.FromDictionary(new Dictionary<string,object?> { ["ID"]=12.5m,["name"]="secret-name" }));
            attrs.Capture(ParameterView.FromDictionary(new Dictionary<string,object?> { ["id"]="changed" }));
            var key=IdentityKey.Create(GetType(),attrs,null);Assert.Equal("id",key.Source);
            Assert.Equal(IdentityKey.DigestOf(GetType().FullName+"|id:12.5"),key.Digest);
            Assert.DoesNotContain("secret",key.ToString());
        } finally {CultureInfo.CurrentCulture=before;}
    }
    [Fact] public void EmptyIdFallsBackToNameThenPathThenType()
    {
        var attrs=new IdentityAttributes();attrs.Capture(ParameterView.FromDictionary(new Dictionary<string,object?> { ["AdditionalAttributes"]=new Dictionary<string,object>{{"ID",""},{"NAME","n"}} }));
        Assert.Equal("name",IdentityKey.Create(GetType(),attrs,null).Source);
        Assert.Equal("memberPath",IdentityKey.Create(GetType(),new(),(Expression<Func<string>>)(()=>_model.Name)).Source);
        Assert.Equal("type",IdentityKey.Create(GetType(),new(),null).Source);
        Assert.Equal("a430d84680aabd0b",IdentityKey.DigestOf("hello"));
    }
}
