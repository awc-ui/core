using Awc.Blazor.Tests.Identity;
using System.Linq.Expressions;
using System.Reflection;
using System.Runtime.CompilerServices;
using Awc.Blazor.Binding;
using Awc.Blazor.Components;
using Awc.Blazor.Tests.Components;
using Bunit;
using Microsoft.AspNetCore.Components;
using Xunit;

namespace Awc.Blazor.Tests.Generated;

// The generated MdTextField surface (Story 1.7 Design Notes), checked by reflection.
public sealed class GeneratedSurfaceTests : BunitContext
{
    private const BindingFlags Declared = BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly;

    private sealed record Expected(string Name, Type Type, bool NullableReference, object? Default);

    private static Expected Bool(string name, bool value = false) => new(name, typeof(bool), false, value);

    private static Expected Text(string name, string value = "") => new(name, typeof(string), false, value);

    private static Expected Optional(string name, Type type) => new(name, type, type == typeof(string), null);

    private static Expected Callback<TArgs>(string name) => new(name, typeof(EventCallback<TArgs>), false, default(EventCallback<TArgs>));

    private static readonly Expected[] Parameters =
    [
        Bool("AppearFocused"), Bool("ChipsWrap"), Bool("Disabled"), Bool("Error"), Bool("InputExpanded"),
        Bool("ReadOnly"), Bool("Required"), Bool("ReserveSupportingSpace"), Bool("Spellcheck", true),
        Text("AutoCapitalize"), Text("Autocomplete"), Text("EnterKeyHint"), Text("ErrorText"), Text("InputMode"),
        Text("Label"), Text("Pattern"), Text("Placeholder"), Text("PrefixText"), Text("Restrict"), Text("SpeechLang"),
        Text("SuffixText"), Text("SupportingText"), Text("Type", "text"), Text("HidePasswordLabel", "Hide password"),
        Text("ShowPasswordLabel", "Show password"),
        new("Debounce", typeof(int), false, 0), new("Throttle", typeof(int), false, 0), new("Density", typeof(int), false, 0),
        new("FocusBorderWidth", typeof(double), false, 3d),
        Optional("MaxLength", typeof(int?)), Optional("MinLength", typeof(int?)), Optional("Rows", typeof(int?)),
        Optional("Max", typeof(string)), Optional("Min", typeof(string)), Optional("Step", typeof(string)),
        new("Variant", typeof(MdTextFieldVariant), false, MdTextFieldVariant.Filled),
        new("FormatOn", typeof(MdTextFieldFormatOn), false, MdTextFieldFormatOn.Blur),
        new("UpdateOn", typeof(MdTextFieldUpdateOn), false, MdTextFieldUpdateOn.Input),
        Bool("EmptyCommitsNull"), new("ValueContract", typeof(MdValueContract<string>), true, null),
        Bool("Sensitive"), Optional("DraftRecoveryScope", typeof(string)),
        Optional("Clearable", typeof(MdTextFieldClearable?)), Optional("PasswordToggle", typeof(MdTextFieldPasswordToggle?)),
        Optional("SpeechToText", typeof(MdTextFieldSpeechToText?)), Optional("Multiline", typeof(MdTextFieldMultiline?)),
        Optional("InputRole", typeof(MdTextFieldInputRole?)), Optional("InputAriaAutocomplete", typeof(MdTextFieldInputAriaAutocomplete?)),
        Optional("LeadingIcon", typeof(string)), Optional("TrailingIcon", typeof(string)), Optional("ClearIcon", typeof(string)),
        Optional("ErrorIcon", typeof(string)), Optional("PasswordToggleIcon", typeof(string)), Optional("SpeechIcon", typeof(string)),
        Callback<MdTextFieldInputEventArgs>("OnMdInput"), Callback<MdTextFieldChangeEventArgs>("OnMdChange"),
        Callback<MdTextFieldSearchEventArgs>("OnMdSearch"), Callback<MdTextFieldClearEventArgs>("OnMdClear"),
        Callback<MdTextFieldPasswordToggleEventArgs>("OnMdPasswordToggle"),
        Callback<MdTextFieldSpeechResultEventArgs>("OnMdSpeechResult"),
        Callback<MdTextFieldValidityChangeEventArgs>("OnMdValidityChange"),
    ];

    private static PropertyInfo[] DeclaredParameters() =>
        [.. typeof(MdTextField).GetProperties(Declared).Where(property => property.IsDefined(typeof(ParameterAttribute)))];

    [Fact]
    public void MdTextFieldIsAPublicSealedFormComponentInTheComponentsNamespace()
    {
        var type = typeof(MdTextField);
        Assert.True(type.IsPublic && type.IsSealed);
        Assert.Equal("Awc.Blazor.Components", type.Namespace);
        Assert.Equal(typeof(MdInputBase<string>), type.BaseType);
        Assert.True(typeof(MdInputBase<string>).IsAbstract && typeof(MdInputBase<string>).IsPublic);
        Assert.True(typeof(MdComponentBase).IsAbstract && typeof(MdComponentBase).IsPublic);
        Assert.Equal(typeof(ComponentBase), typeof(MdComponentBase).BaseType);
        Assert.Equal(typeof(Microsoft.AspNetCore.Components.Forms.InputBase<string>), typeof(MdInputBase<string>).BaseType);
    }

    [Fact]
    public void DeclaresExactlyTheDesignNotesParametersWithTheirTypesNullabilityAndDefaults()
    {
        var declared = DeclaredParameters();
        Assert.Equal(
            Parameters.Select(parameter => parameter.Name).Order(StringComparer.Ordinal),
            declared.Select(property => property.Name).Order(StringComparer.Ordinal));

        var instance = new MdTextField();
        var nullability = new NullabilityInfoContext();
        foreach (var expected in Parameters)
        {
            var property = declared.Single(each => each.Name == expected.Name);
            Assert.True(expected.Type == property.PropertyType, $"{expected.Name} is {property.PropertyType}, expected {expected.Type}");
            Assert.True(property.GetMethod!.IsPublic && property.SetMethod!.IsPublic, $"{expected.Name} must have a public getter and setter");
            if (!property.PropertyType.IsValueType)
            {
                var state = nullability.Create(property).WriteState;
                Assert.True(
                    (expected.NullableReference ? NullabilityState.Nullable : NullabilityState.NotNull) == state,
                    $"{expected.Name} is {state}");
            }

            Assert.True(Equals(expected.Default, property.GetValue(instance)), $"{expected.Name} defaults to {property.GetValue(instance) ?? "null"}, expected {expected.Default ?? "null"}");
        }
    }

    [Fact]
    public void DeclaresNoObjectOrDynamicParameterAndNoInheritedOrDeferredMember()
    {
        foreach (var property in DeclaredParameters())
        {
            Assert.False(Mentions(property.PropertyType, typeof(object)), $"{property.Name} is typed with object");
            Assert.False(property.IsDefined(typeof(DynamicAttribute)), $"{property.Name} is dynamic");
        }

        var names = typeof(MdTextField).GetProperties(Declared).Select(property => property.Name).ToHashSet(StringComparer.Ordinal);
        foreach (var absent in new[] { "Value", "ValueChanged", "ValueExpression", "Name", "Formatter", "Parser", "Chips", "AdditionalAttributes" })
        {
            Assert.DoesNotContain(absent, names);
        }

        // Form kinds inherit InputBase's single CaptureUnmatchedValues parameter.
        var unmatched = typeof(MdTextField).GetProperties(BindingFlags.Instance | BindingFlags.Public)
            .Where(property => property.GetCustomAttribute<ParameterAttribute>()?.CaptureUnmatchedValues == true)
            .ToArray();
        Assert.Equal(typeof(Microsoft.AspNetCore.Components.Forms.InputBase<string>), Assert.Single(unmatched).DeclaringType);
    }

    private static bool Mentions(Type type, Type target) =>
        type == target || (type.IsGenericType && type.GetGenericArguments().Any(argument => Mentions(argument, target)));

    [Fact]
    public void EventArgsAreSealedWithInitPropertiesMatchingTheCoreDetail()
    {
        AssertArgs<MdTextFieldInputEventArgs>(("Value", typeof(string)));
        AssertArgs<MdTextFieldChangeEventArgs>(("Value", typeof(string)));
        AssertArgs<MdTextFieldSearchEventArgs>(("Value", typeof(string)));
        AssertArgs<MdTextFieldClearEventArgs>();
        AssertArgs<MdTextFieldPasswordToggleEventArgs>(("Visible", typeof(bool)));
        AssertArgs<MdTextFieldSpeechResultEventArgs>(("Transcript", typeof(string)), ("Listening", typeof(bool)));
        AssertArgs<MdTextFieldValidityChangeEventArgs>(
            ("Valid", typeof(bool)), ("ValidationMessage", typeof(string)), ("Flags", typeof(IReadOnlyDictionary<string, bool>)));
    }

    private static void AssertArgs<TArgs>(params (string Name, Type Type)[] members)
    {
        var type = typeof(TArgs);
        Assert.True(type.IsPublic && type.IsSealed, $"{type.Name} must be public sealed");
        Assert.Equal(typeof(EventArgs), type.BaseType);
        Assert.Equal("Awc.Blazor.Components", type.Namespace);
        var properties = type.GetProperties(Declared);
        Assert.Equal(members.Select(member => member.Name), properties.Select(property => property.Name));
        var nullability = new NullabilityInfoContext();
        foreach (var (name, expected) in members)
        {
            var property = properties.Single(each => each.Name == name);
            Assert.Equal(expected, property.PropertyType);
            var setter = property.SetMethod!;
            Assert.Contains(typeof(IsExternalInit), setter.ReturnParameter.GetRequiredCustomModifiers());
            if (!expected.IsValueType) Assert.Equal(NullabilityState.NotNull, nullability.Create(property).ReadState);
        }
    }

    [Fact]
    public void EnumsMapEveryMemberToItsCoreLiteral()
    {
        AssertLiterals(MdTextField.ToCoreLiteral, (MdTextFieldVariant.Filled, "filled"), (MdTextFieldVariant.Outlined, "outlined"));
        AssertLiterals(MdTextField.ToCoreLiteral, (MdTextFieldFormatOn.Blur, "blur"), (MdTextFieldFormatOn.Input, "input"));
        AssertLiterals(MdTextField.ToCoreLiteral, (MdTextFieldClearable.External, "external"), (MdTextFieldClearable.Internal, "internal"));
        AssertLiterals(MdTextField.ToCoreLiteral, (MdTextFieldPasswordToggle.External, "external"), (MdTextFieldPasswordToggle.Internal, "internal"));
        AssertLiterals(MdTextField.ToCoreLiteral, (MdTextFieldSpeechToText.External, "external"), (MdTextFieldSpeechToText.Internal, "internal"));
        AssertLiterals(MdTextField.ToCoreLiteral, (MdTextFieldMultiline.AutoGrow, "auto-grow"), (MdTextFieldMultiline.Fixed, "fixed"));
        AssertLiterals(MdTextField.ToCoreLiteral, (MdTextFieldInputRole.Combobox, "combobox"));
        AssertLiterals(
            MdTextField.ToCoreLiteral,
            (MdTextFieldInputAriaAutocomplete.Both, "both"), (MdTextFieldInputAriaAutocomplete.Inline, "inline"),
            (MdTextFieldInputAriaAutocomplete.List, "list"), (MdTextFieldInputAriaAutocomplete.None, "none"));
    }

    [Fact]
    public void NullMapsToTheCoreFalsyValueOfEachNullableEnum()
    {
        Assert.Equal((object)false, MdTextField.ToCoreLiteral((MdTextFieldClearable?)null));
        Assert.Equal((object)false, MdTextField.ToCoreLiteral((MdTextFieldPasswordToggle?)null));
        Assert.Equal((object)false, MdTextField.ToCoreLiteral((MdTextFieldSpeechToText?)null));
        Assert.Equal((object)false, MdTextField.ToCoreLiteral((MdTextFieldMultiline?)null));
        Assert.Equal((object)"", MdTextField.ToCoreLiteral((MdTextFieldInputRole?)null));
        Assert.Equal((object)"", MdTextField.ToCoreLiteral((MdTextFieldInputAriaAutocomplete?)null));
        Assert.Equal((object)"auto-grow", MdTextField.ToCoreLiteral((MdTextFieldMultiline?)MdTextFieldMultiline.AutoGrow));
        Assert.Equal((object)"combobox", MdTextField.ToCoreLiteral((MdTextFieldInputRole?)MdTextFieldInputRole.Combobox));
    }

    private static void AssertLiterals<TEnum>(Func<TEnum, string> map, params (TEnum Member, string Literal)[] expected) where TEnum : struct, Enum
    {
        Assert.True(typeof(TEnum).IsPublic);
        Assert.Equal(expected.Select(pair => pair.Member), Enum.GetValues<TEnum>());
        foreach (var (member, literal) in expected) Assert.Equal(literal, map(member));
        Assert.Throws<ArgumentOutOfRangeException>(() => map((TEnum)(object)99));
    }

    [Fact]
    public void MdTextFieldDeclaresNoImmutableParameter()
    {
        Assert.Empty(new MdTextField().ImmutableParameters);
    }

    [Fact]
    public void TryParseValueFromStringIsSealedAndNotSupported()
    {
        var method = typeof(MdInputBase<string>).GetMethod("TryParseValueFromString", BindingFlags.Instance | BindingFlags.NonPublic)!;
        Assert.True(method.IsFinal, "TryParseValueFromString must be sealed");
        var error = Assert.Throws<TargetInvocationException>(() => method.Invoke(new MdTextField(), ["x", null, null]));
        Assert.IsType<NotSupportedException>(error.InnerException);
    }

    [Fact]
    public void RendersUnderBunitWithValueExpressionAndAcceptsAnyParameterChange()
    {
        var logs = Services.AddAwcTestDiagnostics(development: true);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        var model = new Model();
        Expression<Func<string>> expression = () => model.Text;

        var cut = Render<MdTextField>(parameters => parameters
            .Add(field => field.Value, "Ada")
            .Add(field => field.ValueExpression, expression)
            .Add(field => field.Label, "Name")
            .Add(field => field.LeadingIcon, "search"));

        // Story 1.9: an interactive render emits exactly the Shell.
        Assert.Equal("<awc-shell></awc-shell>", ShellContract.WithoutIdentity(MdTextFieldBindingTests.WithoutAttach(cut)));
        var identity = cut.Find("awc-shell").GetAttribute("data-awc-id");
        Assert.Equal("Name", cut.Instance.Label);

        // No MdTextField parameter is immutable, so a change applies even in Development.
        cut.Render(parameters => parameters.Add(field => field.Label, "Full name").Add(field => field.Variant, MdTextFieldVariant.Outlined));
        Assert.Equal(identity, cut.Find("awc-shell").GetAttribute("data-awc-id"));
        Assert.Equal("Full name", cut.Instance.Label);
        Assert.Equal(MdTextFieldVariant.Outlined, cut.Instance.Variant);
        Assert.Equal("<awc-shell></awc-shell>", ShellContract.WithoutIdentity(MdTextFieldBindingTests.WithoutAttach(cut)));
        Assert.DoesNotContain(logs.Entries, entry => entry.Category.StartsWith("Awc.Blazor", StringComparison.Ordinal));
    }

    private sealed class Model
    {
        public string Text { get; set; } = "";
    }
}
