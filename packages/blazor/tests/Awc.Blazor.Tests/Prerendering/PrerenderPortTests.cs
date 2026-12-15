using System.Reflection;
using System.Runtime.CompilerServices;
using AngleSharp.Html.Parser;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Prerendering;
using Awc.Blazor.Prerendering;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Awc.Blazor.Tests.Prerendering;

// Story 1.9 (AD-12, NFR-6): the port's request records, its result, and the Browser-only default.
public sealed class PrerenderPortTests
{
    private const BindingFlags Declared = BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly;

    private static readonly string[] RequestBaseMembers = ["Tag", "Children", "EqualityContract"];

    // A request copies declared Core parameters; callbacks and binding policy are interactive only.
    private static PropertyInfo[] CopiedParameters() =>
        [.. typeof(MdTextField).GetProperties(Declared)
            .Where(property => property.IsDefined(typeof(ParameterAttribute)))
            .Where(property => property.Name is not (nameof(MdTextField.UpdateOn) or nameof(MdTextField.EmptyCommitsNull) or nameof(MdTextField.Sensitive) or nameof(MdTextField.DraftRecoveryScope) or nameof(MdTextField.ValueContract)))
            .Where(property => !property.PropertyType.IsGenericType || property.PropertyType.GetGenericTypeDefinition() != typeof(EventCallback<>))];

    private static PropertyInfo[] RequestMembers() =>
        [.. typeof(MdTextFieldPrerenderRequest).GetProperties(Declared).Where(property => !RequestBaseMembers.Contains(property.Name))];

    [Fact]
    public void ThePortTypesArePublicInThePrerenderingNamespaceAndTheDefaultIsInternal()
    {
        foreach (var type in new[] { typeof(IAwcPrerenderer), typeof(AwcPrerenderRequest), typeof(AwcPrerenderChild), typeof(AwcPrerenderResult), typeof(AwcPrerenderResultKind), typeof(MdTextFieldPrerenderRequest) })
        {
            Assert.True(type.IsPublic, $"{type.Name} is public");
            Assert.Equal("Awc.Blazor.Prerendering", type.Namespace);
        }

        Assert.True(typeof(AwcPrerenderRequest).IsAbstract);
        var constructor = Assert.Single(typeof(AwcPrerenderRequest).GetConstructors(BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic), each => each.GetParameters().Length == 0);
        Assert.True(constructor.IsFamilyAndAssembly, "the parameterless constructor is private protected");
        Assert.True(typeof(MdTextFieldPrerenderRequest).IsSealed && typeof(AwcPrerenderResult).IsSealed && typeof(AwcPrerenderChild).IsSealed);
        Assert.Equal(typeof(AwcPrerenderRequest), typeof(MdTextFieldPrerenderRequest).BaseType);
        Assert.False(typeof(BrowserOnlyPrerenderer).IsVisible);
        Assert.True(typeof(BrowserOnlyPrerenderer).IsSealed);
        Assert.Equal(
            ["Host", "ShadowRoot", "Placeholder", "MalformedInput", "Internal"],
            Enum.GetNames<AwcPrerenderResultKind>());
    }

    [Fact]
    public void TheRecordHasValueThenMdTextFieldsParametersAndSlotsWithTheirTypesDefaultsAndDeprecation()
    {
        var parameters = CopiedParameters();
        var members = RequestMembers();
        string[] expected = ["Value", .. parameters.Select(property => property.Name)];
        Assert.Equal(expected, members.Select(property => property.Name));
        Assert.Contains(members, member => member.Name == "LeadingIcon");
        Assert.DoesNotContain(members, member => member.Name is "Name" or "Formatter" or "Chips" or "OnMdInput" or nameof(MdTextField.UpdateOn) or nameof(MdTextField.EmptyCommitsNull) or nameof(MdTextField.Sensitive) or nameof(MdTextField.DraftRecoveryScope) or nameof(MdTextField.ValueContract));

        var component = new MdTextField();
        var request = new MdTextFieldPrerenderRequest();
        var nullability = new NullabilityInfoContext();
        foreach (var parameter in parameters)
        {
            var member = members.Single(each => each.Name == parameter.Name);
            Assert.True(parameter.PropertyType == member.PropertyType, $"{member.Name} is {member.PropertyType}, expected {parameter.PropertyType}");
            Assert.True(Equals(parameter.GetValue(component), member.GetValue(request)), $"{member.Name} defaults to {member.GetValue(request) ?? "null"}");
            Assert.Equal(parameter.IsDefined(typeof(ObsoleteAttribute)), member.IsDefined(typeof(ObsoleteAttribute)));
            if (!member.PropertyType.IsValueType) Assert.Equal(nullability.Create(parameter).WriteState, nullability.Create(member).WriteState);
            Assert.Contains(typeof(IsExternalInit), member.SetMethod!.ReturnParameter.GetRequiredCustomModifiers());
        }

        var value = members[0];
        Assert.Equal(typeof(string), value.PropertyType);
        Assert.Equal(NullabilityState.NotNull, nullability.Create(value).WriteState);
        Assert.Equal("", request.Value);
    }

    [Fact]
    public void TheBuilderCopiesEachParameterIntoItsOwnMember()
    {
        // Parameters are set by reflection, as the renderer sets them.
        var component = new MdTextField();
        var value = typeof(MdTextField).GetProperty(nameof(MdTextField.Value))!;
        value.SetValue(component, "Ada");
        var parameters = CopiedParameters();
        foreach (var (parameter, index) in parameters.Select((each, index) => (each, index)))
        {
            parameter.SetValue(component, Sample(parameter.PropertyType, parameter.GetValue(component), index));
        }

        var request = Assert.IsType<MdTextFieldPrerenderRequest>(component.CreatePrerenderRequest());

        Assert.Equal("Ada", request.Value);
        foreach (var parameter in parameters)
        {
            Assert.True(
                Equals(parameter.GetValue(component), typeof(MdTextFieldPrerenderRequest).GetProperty(parameter.Name)!.GetValue(request)),
                $"{parameter.Name} is not copied");
        }

        value.SetValue(component, null);
        Assert.Equal("", Assert.IsType<MdTextFieldPrerenderRequest>(component.CreatePrerenderRequest()).Value);
    }

    // A value distinct from the default and, for strings and numbers, from every other parameter's.
    private static object Sample(Type type, object? current, int index)
    {
        var target = Nullable.GetUnderlyingType(type) ?? type;
        if (target == typeof(bool)) return !(bool)(current ?? false);
        if (target == typeof(string)) return $"sample-{index}";
        if (target == typeof(int)) return 100 + index;
        if (target == typeof(double)) return 0.5 + index;
        if (target.IsEnum) return Enum.GetValues(target).Cast<object>().Last(each => !Equals(each, current));
        throw new InvalidOperationException($"no sample for {type}");
    }

    [Fact]
    public void ToStringNamesOnlyTheTypeAndTheTag()
    {
        var request = new MdTextFieldPrerenderRequest { Value = "secret value", Label = "Name", Placeholder = "hint", LeadingIcon = "search" };

        Assert.Equal("MdTextFieldPrerenderRequest { Tag = awc-text-field }", request.ToString());
        Assert.Equal($"{request}", request.ToString());
        Assert.Equal("ProbeRequest { Tag = md-probe }", new ProbeRequest("md-probe", "secret").ToString());
        // A child names its type and its request, never its key, which can be a child's value (NFR-6).
        var child = new AwcPrerenderChild("secret-key", new ProbeRequest("md-probe", "secret"));
        Assert.Equal("AwcPrerenderChild { Data = ProbeRequest { Tag = md-probe } }", child.ToString());
        Assert.DoesNotContain("secret", child.ToString(), StringComparison.Ordinal);
        Assert.True(typeof(AwcPrerenderRequest).GetMethod(nameof(ToString), Type.EmptyTypes)!.IsFinal, "ToString is sealed");
        Assert.Empty(request.Children);
    }

    [Fact]
    public void ChildrenCompareElementByElement()
    {
        AwcPrerenderChild Child(string key, string tone) => new(key, new ProbeRequest("md-probe", tone));
        var first = new ProbeRequest("awc-select", "x") { Children = new List<AwcPrerenderChild> { Child("k0", "a"), Child("k1", "b") } };
        var second = new ProbeRequest("awc-select", "x") { Children = [Child("k0", "a"), Child("k1", "b")] };

        Assert.NotSame(first.Children, second.Children);
        Assert.Equal(first, second);
        Assert.Equal(first.GetHashCode(), second.GetHashCode());
        Assert.NotEqual(first, second with { Children = [Child("k1", "b"), Child("k0", "a")] });
        Assert.NotEqual(first, second with { Children = [Child("k0", "a")] });
        Assert.NotEqual(first, second with { Tone = "y" });
        Assert.NotEqual<AwcPrerenderRequest>(first, new MdTextFieldPrerenderRequest());
        Assert.Equal(new MdTextFieldPrerenderRequest { Label = "Name" }, new MdTextFieldPrerenderRequest { Label = "Name" });
        Assert.NotEqual(new MdTextFieldPrerenderRequest { Label = "Name" }, new MdTextFieldPrerenderRequest { Label = "Other" });
    }

    [Fact]
    public void NullChildrenKeysAndDataAreRejected()
    {
        var data = new ProbeRequest("md-probe", "x");

        Assert.Throws<ArgumentNullException>(() => new ProbeRequest("awc-select", "x") { Children = null! });
        Assert.Throws<ArgumentNullException>("Key", () => new AwcPrerenderChild(null!, data));
        Assert.Throws<ArgumentNullException>("Data", () => new AwcPrerenderChild("k0", null!));
        Assert.Throws<ArgumentNullException>(() => new AwcPrerenderChild("k0", data) with { Key = null! });
        Assert.Throws<ArgumentNullException>(() => new AwcPrerenderChild("k0", data) with { Data = null! });
    }

    [Fact]
    public void ResultsCarryTheirHtmlAndFailuresCarryNone()
    {
        const string Html = "<awc-text-field></awc-text-field>";
        Assert.Equal((AwcPrerenderResultKind.Host, Html), (AwcPrerenderResult.Host(Html).Kind, AwcPrerenderResult.Host(Html).Html));
        Assert.Equal((AwcPrerenderResultKind.ShadowRoot, Html), (AwcPrerenderResult.ShadowRoot(Html).Kind, AwcPrerenderResult.ShadowRoot(Html).Html));
        Assert.Equal((AwcPrerenderResultKind.Placeholder, Html), (AwcPrerenderResult.Placeholder(Html).Kind, AwcPrerenderResult.Placeholder(Html).Html));
        foreach (var kind in new[] { AwcPrerenderResultKind.MalformedInput, AwcPrerenderResultKind.Internal })
        {
            var failure = AwcPrerenderResult.Failure(kind);
            Assert.Equal((kind, ""), (failure.Kind, failure.Html));
        }

        foreach (var kind in new[] { AwcPrerenderResultKind.Host, AwcPrerenderResultKind.ShadowRoot, AwcPrerenderResultKind.Placeholder, (AwcPrerenderResultKind)99 })
        {
            Assert.Throws<ArgumentOutOfRangeException>("kind", () => AwcPrerenderResult.Failure(kind));
        }

        Assert.Throws<ArgumentNullException>("html", () => AwcPrerenderResult.Host(null!));
        Assert.Throws<ArgumentNullException>("html", () => AwcPrerenderResult.ShadowRoot(null!));
        Assert.Throws<ArgumentNullException>("html", () => AwcPrerenderResult.Placeholder(null!));
    }

    [Fact]
    public async Task TheDefaultCompletesSynchronouslyWithAnEncodedNonEditableTextFieldReadout()
    {
        var cancellation = TestContext.Current.CancellationToken;
        const string label = "Name & contact";
        const string value = "<input autofocus> & Ada";
        var renderer = new BrowserOnlyPrerenderer();
        var pending = renderer.RenderAsync(new MdTextFieldPrerenderRequest
        {
            Value = value,
            Label = label,
            SupportingText = "Hint <details>",
            Variant = MdTextFieldVariant.Outlined,
            Density = -2,
            MaxLength = 128
        }, cancellation);

        Assert.True(pending.IsCompletedSuccessfully);
        var result = await pending;
        Assert.Equal(AwcPrerenderResultKind.Placeholder, result.Kind);
        var document = new HtmlParser().ParseDocument(result.Html);
        Assert.NotNull(document.QuerySelector("awc-text-field[variant=outlined][data-awc-browser-pending]"));
        var host = document.QuerySelector("[data-awc-browser-early]");
        Assert.Equal(label, host?.GetAttribute("label"));
        Assert.Equal(value, host?.GetAttribute("value"));
        Assert.NotNull(document.QuerySelector("[slot=awc-browser-placeholder][aria-busy=true][data-awc-placeholder-density='-2']"));
        Assert.Equal(label, document.QuerySelector("[data-awc-placeholder-label]")?.TextContent);
        Assert.Equal(value, document.QuerySelector("[data-awc-placeholder-value]")?.TextContent);
        Assert.Equal($"Hint <details>{value.Length}/128", document.QuerySelector("[data-awc-placeholder-support]")?.TextContent);
        Assert.Null(document.QuerySelector("input, textarea, button, [contenteditable], [tabindex], [style]"));
        Assert.Throws<ArgumentNullException>("request", () => { _ = renderer.RenderAsync(null!, cancellation); });
    }

    [Theory]
    [InlineData("", "", false, "", false)]
    [InlineData("", "e.g. <Ada>", false, "e.g. <Ada>", true)]
    [InlineData("", "", true, "", true)]
    [InlineData("Ada", "e.g. <Ada>", false, "Ada", true)]
    public async Task ReadoutShowsTheHintForAnEmptyValueAndMatchesTheFloatingState(
        string value, string placeholder, bool appearFocused, string expected, bool floating)
    {
        var result = await new BrowserOnlyPrerenderer().RenderAsync(new MdTextFieldPrerenderRequest
        {
            Label = "Name",
            Value = value,
            Placeholder = placeholder,
            AppearFocused = appearFocused,
            MaxLength = 75
        }, TestContext.Current.CancellationToken);

        var document = new HtmlParser().ParseDocument(result.Html);
        Assert.Equal(floating, document.QuerySelector("[slot=awc-browser-placeholder]")!
            .HasAttribute("data-awc-placeholder-floating"));
        var display = document.QuerySelector("[data-awc-placeholder-value]")!;
        Assert.Equal(expected, display.TextContent);
        Assert.Empty(display.Children);
        Assert.Equal($"{value.Length}/75", document.QuerySelector("[data-awc-placeholder-support]")?.TextContent);
    }

    [Fact]
    public async Task PasswordValueAndLengthAreAbsentFromTheReadout()
    {
        var result = await new BrowserOnlyPrerenderer().RenderAsync(new MdTextFieldPrerenderRequest
        {
            Type = "PASSWORD", Value = "do not put this in page source", Label = "Password",
            Placeholder = "Enter password", MaxLength = 75
        }, TestContext.Current.CancellationToken);

        Assert.DoesNotContain("do not put this in page source", result.Html, StringComparison.Ordinal);
        var document = new HtmlParser().ParseDocument(result.Html);
        Assert.Equal("", document.QuerySelector("[data-awc-placeholder-value]")?.TextContent);
        Assert.Null(document.QuerySelector("[data-awc-browser-early]"));
        Assert.Null(document.QuerySelector("awc-text-field")?.GetAttribute("value"));
        Assert.Equal("0/75", document.QuerySelector("[data-awc-placeholder-support]")?.TextContent);
        Assert.NotNull(document.QuerySelector("[slot=awc-browser-placeholder][data-awc-placeholder-floating]"));
    }

    [Theory]
    [InlineData("")]
    [InlineData("md")]
    [InlineData("Md-Field")]
    [InlineData("1-field")]
    [InlineData("md-field onload=x")]
    [InlineData("md-field\"><script>x</script><md-field")]
    public async Task TheDefaultNeverWritesATagThatIsNotACoreTag(string tag)
    {
        var result = await new BrowserOnlyPrerenderer().RenderAsync(new ProbeRequest(tag, "x"), TestContext.Current.CancellationToken);

        Assert.Equal((AwcPrerenderResultKind.MalformedInput, ""), (result.Kind, result.Html));
    }

    [Fact]
    public async Task TheDefaultIsTheRegisteredPortAndAcceptsAnyCoreTag()
    {
        using var services = new ServiceCollection().AddLogging().AddAwcBlazor().BuildServiceProvider();
        using var scope = services.CreateScope();

        var port = Assert.IsType<BrowserOnlyPrerenderer>(scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>());

        var result = await port.RenderAsync(new ProbeRequest("md-date-picker2", "x"), TestContext.Current.CancellationToken);
        Assert.Equal("<md-date-picker2></md-date-picker2>", result.Html);
    }
}
