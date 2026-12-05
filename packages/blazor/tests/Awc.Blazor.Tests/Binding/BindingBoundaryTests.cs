using System.Reflection;
using System.Reflection.Emit;
using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using Awc.Blazor.Internal.Binding;
using Awc.Blazor.Internal.Diagnostics;
using Awc.Blazor.Internal.Interop;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Binding;

// AD-1: the binding core is internal and depends only on System.* and its own namespace, with no
// static mutable state, locks, timers, or threads. AD-14: no Library source sets CurrentValue or
// CurrentValueAsString, binds to them, or calls or aliases <name>Changed; components hand
// XChanged.InvokeAsync to the core as a method group. No Md form component exists yet, so the source
// guard stands in for one.
public sealed class BindingBoundaryTests
{
    private const string CoreNamespace = "Awc.Blazor.Internal.Binding";

    private const string FixtureNamespace = "Awc.Blazor.Tests.Binding";

    [Fact]
    public void EveryCoreTypeIsInternalAndDependsOnlyOnSystemAndItself()
    {
        var types = typeof(ValueBinding<>).Assembly.GetTypes().Where(type => type.Namespace == CoreNamespace).ToArray();
        Assert.Superset(
            new HashSet<Type> { typeof(BindingKey), typeof(Edit<>), typeof(EditAdmission), typeof(IncomingDecision), typeof(TextValueRule), typeof(ValueBinding<>) },
            types.ToHashSet());

        Assert.All(types, type => Assert.False(type.IsVisible, $"{type.FullName} is visible outside Awc.Blazor"));
        Assert.Empty(types.SelectMany(type => BoundaryReflection.Violations(type, CoreNamespace)));
    }

    [Theory]
    [InlineData(typeof(ImpureBase), "base type references Microsoft.AspNetCore.Components.ComponentBase")]
    [InlineData(typeof(ImpureInterface), "interface references Microsoft.AspNetCore.Components.IComponent")]
    [InlineData(typeof(ImpureField), "field Field references Microsoft.AspNetCore.Components.Forms.FieldIdentifier")]
    [InlineData(typeof(ImpureProperty), "property Callbacks references Microsoft.AspNetCore.Components.EventCallback`1")]
    [InlineData(typeof(ImpureMethod), "method Call references Microsoft.JSInterop.IJSRuntime")]
    [InlineData(typeof(ImpureConstructor), "constructor parameter element references Microsoft.AspNetCore.Components.ElementReference")]
    [InlineData(typeof(ImpureAttribute), "attribute on Value references Microsoft.AspNetCore.Components.ParameterAttribute")]
    [InlineData(typeof(ImpureLibraryDependency), "field Diagnostics references Awc.Blazor.Internal.Diagnostics.IAwcDiagnostics")]
    [InlineData(typeof(ImpureInteropBody), "body of Probe references Awc.Blazor.Internal.Interop.IControlChannel")]
    [InlineData(typeof(ImpureFieldIdentifierBody), "body of Probe references Microsoft.AspNetCore.Components.Forms.FieldIdentifier")]
    [InlineData(typeof(ImpureConcurrency), "static field _count is mutable")]
    [InlineData(typeof(ImpureConcurrency), "body of Increment uses System.Threading.Monitor")]
    [InlineData(typeof(ImpureTimer), "field _timer uses System.Threading.Timer")]
    public void ReflectionCheckFlagsEachKindOfForbiddenDependency(Type fixture, string expected)
    {
        var found = BoundaryReflection.Violations(fixture, FixtureNamespace).ToArray();

        Assert.Contains(found, violation => violation.Contains(": " + expected, StringComparison.Ordinal));
    }

    [Fact]
    public void ReflectionCheckAcceptsSystemTypesAndReadOnlyStatics()
    {
        Assert.Empty(BoundaryReflection.Violations(typeof(CleanFixture), FixtureNamespace));
    }

    // A record's protected copy constructor lets a friend assembly derive from these closed sets.
    [Fact]
    public void DecisionAndAdmissionSetsAreClosedAcrossTheLibraryAndItsFriendAssemblies()
    {
        var library = typeof(ValueBinding<>).Assembly;
        var friends = library.GetCustomAttributes<InternalsVisibleToAttribute>().Select(friend => LoadFriend(friend.AssemblyName)).ToArray();
        var types = friends.Prepend(library).SelectMany(assembly => assembly.GetTypes()).ToArray();

        Assert.Equal(["Awc.Blazor.Testing", "Awc.Blazor.Tests"], friends.Select(friend => friend.GetName().Name).Order(StringComparer.Ordinal));
        Assert.Equal(3, types.Count(type => type.IsSubclassOf(typeof(IncomingDecision))));
        Assert.Equal(2, types.Count(type => type.IsSubclassOf(typeof(EditAdmission))));
    }

    [Fact]
    public void BindingCoreSourceNamesNoAspNetCoreOrJsInteropNamespace()
    {
        var result = SourceGuards.ScanPurity(SourceGuards.LibraryRoot());

        Assert.True(result.Files >= 6, $"scanned {result.Files} files");
        Assert.Empty(result.Violations);
    }

    [Fact]
    public void NoLibrarySourceSetsCurrentValueOrInvokesAChangedCallback()
    {
        var result = SourceGuards.ScanAd14(SourceGuards.LibraryRoot());

        Assert.True(result.Files > 0);
        Assert.Empty(result.Violations);
    }

    [Fact]
    public void ScannersReportEachFixtureViolationWithItsFileAndPattern()
    {
        var root = Directory.CreateTempSubdirectory("awc-binding-guards-").FullName;
        try
        {
            Write(root, "Binding/Impure.cs",
                "using Microsoft.AspNetCore.Components;\n" +
                "// Microsoft.JSInterop in a comment is not a reference.\n" +
                "namespace Awc.Blazor.Internal.Binding;\n" +
                "internal sealed class Impure { private global::Microsoft.JSInterop.IJSRuntime? _runtime; private string _name = \"Microsoft.AspNetCore\"; }\n");
            Write(root, "Components/MdFixture.razor",
                "@* CurrentValue = default; *@\n" +
                "<p>A paragraph.</p>\n" +
                "<input @bind=\"CurrentValueAsString\" />\n" +
                "<input @bind-Value=\"CurrentValue\" @bind-Value:event=\"oninput\" />\n" +
                "<input @bind:get=\"CurrentValue\" @bind:set=\"SetValue\" />\n" +
                "<MdOther @bind-Value:get=\"Text\" @bind-Value:set=\"value => CurrentValue = value\" />\n" +
                "<!-- ValueChanged.InvokeAsync(x) -->\n" +
                "@code {\n" +
                "    private void Commit(string value)\n" +
                "    {\n" +
                "        CurrentValue = value;\n" +
                "        // ValueChanged.InvokeAsync(value);\n" +
                "        _ = ValueChanged.InvokeAsync(value);\n" +
                "        var label = \"CurrentValue = value; ValueChanged.InvokeAsync(value)\";\n" +
                "    }\n" +
                "}\n" +
                "<p>Markup has no // comments: CurrentValue++</p>\n");
            Write(root, "Components/MdFixture.cs",
                "internal partial class MdFixture\n" +
                "{\n" +
                "    private void Parse(string text) => CurrentValueAsString = text;\n" +
                "    private object Hand() => Core(ValueChanged.InvokeAsync);\n" +
                "    private bool Same => CurrentValue == default || CurrentValueAsString != \"// not a comment\";\n" +
                "    /* CheckedChanged.InvokeAsync(true); */\n" +
                "    private Task Toggle(bool value) => CheckedChanged.InvokeAsync (value);\n" +
                "    private void Step() { CurrentValue++; --CurrentValue; }\n" +
                "    private void Swap() => (CurrentValue, CurrentValueAsString) = (default, \"\");\n" +
                "    private EventCallback<string> Alias() { var callback = ValueChanged; return callback; }\n" +
                "    private string Text => \"CurrentValue = x; ValueChanged.InvokeAsync(x); @bind=\\\"CurrentValue\\\"\";\n" +
                "    private int Compare => CurrentValue <= 1 ? 1 : 0;\n" +
                "    private bool Different => CurrentValue != default && CurrentValue >= 1;\n" +
                "    private char Quote => '\"';\n" +
                "    private void AfterChar() => CurrentValue = 2;\n" +
                "    private EventCallback<string> Property => ValueChanged;\n" +
                "}\n");
            Write(root, "Components/Shout.CS", "CurrentValue = 1;\n");
            Write(root, "obj/Release/Generated.cs", "class Generated { void M() { CurrentValue = 1; } }\n");

            Assert.Equal(
                [new("Binding/Impure.cs", 1, "Microsoft.AspNetCore"), new("Binding/Impure.cs", 4, "Microsoft.JSInterop")],
                SourceGuards.ScanPurity(root).Violations);
            Assert.Equal(
                [
                    new("Components/MdFixture.cs", 3, "CurrentValueAsString assignment"),
                    new("Components/MdFixture.cs", 7, "<name>Changed.InvokeAsync( call"),
                    new("Components/MdFixture.cs", 8, "CurrentValue increment or decrement"),
                    new("Components/MdFixture.cs", 8, "CurrentValue increment or decrement"),
                    new("Components/MdFixture.cs", 9, "CurrentValue deconstruction target"),
                    new("Components/MdFixture.cs", 10, "<name>Changed alias"),
                    new("Components/MdFixture.cs", 15, "CurrentValue assignment"),
                    new("Components/MdFixture.cs", 16, "<name>Changed alias"),
                    new("Components/MdFixture.razor", 3, "@bind to CurrentValue"),
                    new("Components/MdFixture.razor", 4, "@bind to CurrentValue"),
                    new("Components/MdFixture.razor", 6, "@bind:set to CurrentValue"),
                    new("Components/MdFixture.razor", 6, "CurrentValue assignment"),
                    new("Components/MdFixture.razor", 11, "CurrentValue assignment"),
                    new("Components/MdFixture.razor", 13, "<name>Changed.InvokeAsync( call"),
                    new("Components/MdFixture.razor", 17, "CurrentValue increment or decrement"),
                    new("Components/Shout.CS", 1, "CurrentValue assignment"),
                ],
                SourceGuards.ScanAd14(root).Violations);
        }
        finally
        {
            Directory.Delete(root, recursive: true);
        }
    }

    private static void Write(string root, string relativePath, string content)
    {
        var path = Path.Combine(root, relativePath);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, content);
    }

    // A friend assembly the tests do not reference is loaded from its build output next to this one's.
    private static Assembly LoadFriend(string name)
    {
        var self = typeof(BindingBoundaryTests).Assembly;
        if (self.GetName().Name == name) return self;
        var output = new DirectoryInfo(Path.TrimEndingDirectorySeparator(AppContext.BaseDirectory));
        var path = Path.Combine(SourceGuards.LibraryRoot(), "..", name, "bin", output.Parent!.Name, output.Name, name + ".dll");
        Assert.True(File.Exists(path), $"friend assembly {name} was not built: {path}");
        return Assembly.LoadFrom(path);
    }

    private sealed class ImpureBase : ComponentBase;

    private sealed class ImpureInterface : IComponent
    {
        public void Attach(RenderHandle renderHandle)
        {
        }

        public Task SetParametersAsync(ParameterView parameters) => Task.CompletedTask;
    }

    private sealed class ImpureField
    {
        public FieldIdentifier Field = default;
    }

    private sealed class ImpureProperty
    {
        public List<EventCallback<string>>? Callbacks { get; set; }
    }

    private sealed class ImpureMethod
    {
        public static Task Call(Func<IJSRuntime, Task> call) => call(null!);
    }

    private sealed class ImpureConstructor(ElementReference? element)
    {
        public bool HasElement => element.HasValue;
    }

    private sealed class ImpureAttribute
    {
        [Parameter]
        public string? Value { get; set; }
    }

    private sealed class ImpureLibraryDependency
    {
        public IAwcDiagnostics? Diagnostics = null;
    }

    private sealed class ImpureInteropBody
    {
        public static bool Probe(object candidate) => candidate is IControlChannel;
    }

    private sealed class ImpureFieldIdentifierBody
    {
        public static string Name { get; } = "";

        public static string Probe() => FieldIdentifier.Create(() => Name).FieldName;
    }

    private sealed class ImpureConcurrency
    {
        private static int _count;
        private readonly object _gate = new();

        public int Increment()
        {
            lock (_gate)
            {
                return ++_count;
            }
        }
    }

    private sealed class ImpureTimer
    {
        private readonly Timer? _timer = null;

        public bool HasTimer => _timer is not null;
    }

    private sealed class CleanFixture
    {
        private static readonly object Shared = new();
        private const int Limit = 3;
        private readonly List<int> _items = [];

        public Task<int> Count() => Task.FromResult(Math.Min(_items.Count, Limit) + (Shared is null ? 1 : 0));
    }
}

internal static class BoundaryReflection
{
    private const BindingFlags Declared =
        BindingFlags.Instance | BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly;

    private static readonly HashSet<string> ConcurrencyTypes =
    [
        "System.Threading.Timer", "System.Timers.Timer", "System.Threading.PeriodicTimer", "System.Threading.ITimer",
        "System.Threading.Thread", "System.Threading.ThreadPool", "System.Threading.Monitor", "System.Threading.Lock",
        "System.Threading.SemaphoreSlim", "System.Threading.Semaphore", "System.Threading.Mutex",
        "System.Threading.ReaderWriterLock", "System.Threading.ReaderWriterLockSlim", "System.Threading.SpinLock",
    ];

    private static readonly OpCode[] OneByte = new OpCode[0x100];
    private static readonly OpCode[] TwoByte = new OpCode[0x100];

    static BoundaryReflection()
    {
        foreach (var field in typeof(OpCodes).GetFields(BindingFlags.Public | BindingFlags.Static))
        {
            if (field.GetValue(null) is not OpCode code) continue;
            var value = (ushort)code.Value;
            if (code.Size == 1) OneByte[value] = code;
            else TwoByte[value & 0xFF] = code;
        }
    }

    // Allowlist: every type a declaration, attribute, or method body references must be in System.* or
    // in ownNamespace, outside the ASP.NET Core and JS interop assemblies, and not a timer, thread, or
    // lock type; every static field must be readonly or const. Returns "<type>: <where> ...".
    internal static IEnumerable<string> Violations(Type type, string ownNamespace)
    {
        var violations = new List<string>();
        foreach (var (where, referenced) in References(type))
        {
            foreach (var found in Flatten(referenced))
            {
                if (!IsAllowed(found, ownNamespace)) violations.Add($"{type.FullName}: {where} references {found.FullName}");
                else if (IsConcurrencyType(found)) violations.Add($"{type.FullName}: {where} uses {found.FullName}");
            }
        }

        foreach (var field in type.GetFields(Declared).Where(field => field.IsStatic && !field.IsInitOnly && !field.IsLiteral))
        {
            violations.Add($"{type.FullName}: static field {field.Name} is mutable");
        }

        return violations.Distinct();
    }

    private static IEnumerable<(string Where, Type Type)> References(Type type)
    {
        if (type.BaseType is { } baseType) yield return ("base type", baseType);
        foreach (var contract in type.GetInterfaces()) yield return ("interface", contract);
        foreach (var constraint in Constraints(type.IsGenericTypeDefinition ? type.GetGenericArguments() : [])) yield return ("generic constraint", constraint);
        foreach (var attribute in Attributes(type.GetCustomAttributesData())) yield return ("attribute on type", attribute);

        foreach (var field in type.GetFields(Declared))
        {
            yield return ($"field {field.Name}", field.FieldType);
            foreach (var attribute in Attributes(field.GetCustomAttributesData())) yield return ($"attribute on {field.Name}", attribute);
        }

        foreach (var property in type.GetProperties(Declared))
        {
            yield return ($"property {property.Name}", property.PropertyType);
            foreach (var parameter in property.GetIndexParameters()) yield return ($"property {property.Name}", parameter.ParameterType);
            foreach (var attribute in Attributes(property.GetCustomAttributesData())) yield return ($"attribute on {property.Name}", attribute);
        }

        foreach (var @event in type.GetEvents(Declared))
        {
            yield return ($"event {@event.Name}", @event.EventHandlerType!);
            foreach (var attribute in Attributes(@event.GetCustomAttributesData())) yield return ($"attribute on {@event.Name}", attribute);
        }

        foreach (var method in type.GetMethods(Declared))
        {
            yield return ($"method {method.Name}", method.ReturnType);
            foreach (var constraint in Constraints(method.IsGenericMethodDefinition ? method.GetGenericArguments() : [])) yield return ($"method {method.Name}", constraint);
            foreach (var attribute in Attributes(method.GetCustomAttributesData().Concat(method.ReturnParameter.GetCustomAttributesData()))) yield return ($"attribute on {method.Name}", attribute);
            foreach (var reference in Signature(method, $"method {method.Name}")) yield return reference;
        }

        foreach (var constructor in type.GetConstructors(Declared))
        {
            foreach (var attribute in Attributes(constructor.GetCustomAttributesData())) yield return ($"attribute on {constructor.Name}", attribute);
            foreach (var reference in Signature(constructor, "constructor parameter")) yield return reference;
        }
    }

    private static IEnumerable<(string Where, Type Type)> Signature(MethodBase method, string where)
    {
        foreach (var parameter in method.GetParameters())
        {
            var label = method.IsConstructor ? $"{where} {parameter.Name}" : where;
            yield return (label, parameter.ParameterType);
            foreach (var attribute in Attributes(parameter.GetCustomAttributesData())) yield return ($"attribute on {parameter.Name}", attribute);
        }

        foreach (var used in Body(method)) yield return ($"body of {method.Name}", used);
    }

    private static IEnumerable<Type> Constraints(Type[] parameters) =>
        parameters.SelectMany(parameter => parameter.GetGenericParameterConstraints());

    private static IEnumerable<Type> Attributes(IEnumerable<CustomAttributeData> attributes)
    {
        foreach (var attribute in attributes)
        {
            yield return attribute.AttributeType;
            foreach (var argument in attribute.ConstructorArguments.Concat(attribute.NamedArguments.Select(named => named.TypedValue)))
            {
                if (argument.Value is Type value) yield return value;
            }
        }
    }

    // Locals, catch types, and every type, field, and method token in the IL, resolved in the
    // method's generic context.
    private static IEnumerable<Type> Body(MethodBase method)
    {
        var body = method.GetMethodBody();
        if (body is null) yield break;
        foreach (var local in body.LocalVariables) yield return local.LocalType;
        foreach (var clause in body.ExceptionHandlingClauses)
        {
            if (clause.Flags == ExceptionHandlingClauseOptions.Clause) yield return clause.CatchType!;
        }

        var il = body.GetILAsByteArray() ?? [];
        var typeArguments = method.DeclaringType is { IsGenericType: true } declaring ? declaring.GetGenericArguments() : null;
        var methodArguments = method.IsGenericMethod ? method.GetGenericArguments() : null;
        for (var offset = 0; offset < il.Length;)
        {
            var code = il[offset] == 0xFE ? TwoByte[il[offset + 1]] : OneByte[il[offset]];
            if (code.Size == 0) throw new InvalidOperationException($"Unknown IL opcode at {offset} in {method.DeclaringType}.{method.Name}");
            offset += code.Size;
            switch (code.OperandType)
            {
                case OperandType.InlineSwitch:
                    offset += 4 + (4 * BitConverter.ToInt32(il, offset));
                    continue;
                case OperandType.InlineMethod or OperandType.InlineField or OperandType.InlineType or OperandType.InlineTok:
                    foreach (var used in MemberTypes(method.Module.ResolveMember(BitConverter.ToInt32(il, offset), typeArguments, methodArguments)))
                    {
                        yield return used;
                    }

                    break;
            }

            offset += OperandSize(code.OperandType);
        }
    }

    private static IEnumerable<Type> MemberTypes(MemberInfo? member)
    {
        switch (member)
        {
            case Type type:
                yield return type;
                break;
            case FieldInfo field:
                if (field.DeclaringType is { } fieldOwner) yield return fieldOwner;
                yield return field.FieldType;
                break;
            case MethodBase called:
                if (called.DeclaringType is { } methodOwner) yield return methodOwner;
                if (called is MethodInfo { ReturnType: var returned }) yield return returned;
                foreach (var parameter in called.GetParameters()) yield return parameter.ParameterType;
                if (called.IsGenericMethod)
                {
                    foreach (var argument in called.GetGenericArguments()) yield return argument;
                }

                break;
        }
    }

    private static int OperandSize(OperandType type) => type switch
    {
        OperandType.InlineNone => 0,
        OperandType.ShortInlineBrTarget or OperandType.ShortInlineI or OperandType.ShortInlineVar => 1,
        OperandType.InlineVar => 2,
        OperandType.InlineI8 or OperandType.InlineR => 8,
        _ => 4,
    };

    private static IEnumerable<Type> Flatten(Type type)
    {
        if (type.HasElementType)
        {
            foreach (var element in Flatten(type.GetElementType()!)) yield return element;
            yield break;
        }

        if (type.IsGenericParameter || type.IsFunctionPointer) yield break;
        yield return type;
        if (!type.IsGenericType) yield break;
        foreach (var argument in type.GetGenericArguments())
        {
            foreach (var nested in Flatten(argument)) yield return nested;
        }
    }

    private static bool IsAllowed(Type type, string ownNamespace)
    {
        var assembly = type.Assembly.GetName().Name ?? "";
        if (assembly.StartsWith("Microsoft.AspNetCore", StringComparison.Ordinal) || assembly.StartsWith("Microsoft.JSInterop", StringComparison.Ordinal)) return false;
        var name = type.Namespace;
        if (name is null) return type.Name.StartsWith('<');
        return name == ownNamespace || name == "System" || name.StartsWith("System.", StringComparison.Ordinal);
    }

    private static bool IsConcurrencyType(Type type)
    {
        for (Type? current = type; current is not null; current = current.DeclaringType)
        {
            var definition = current.IsGenericType ? current.GetGenericTypeDefinition() : current;
            if (definition.FullName is { } fullName && ConcurrencyTypes.Contains(fullName)) return true;
        }

        return false;
    }
}

internal sealed record SourceViolation(string File, int Line, string Pattern)
{
    public override string ToString() => $"{File}:{Line}: {Pattern}";
}

internal sealed record SourceScan(int Files, IReadOnlyList<SourceViolation> Violations);

internal static partial class SourceGuards
{
    // AD-1: namespace names the binding core's source must not use.
    private static readonly (string Name, Regex Pattern)[] Purity =
    [
        ("Microsoft.AspNetCore", AspNetCoreName()),
        ("Microsoft.JSInterop", JsInteropName()),
    ];

    // AD-14: the binding core is the only caller of ValueChanged, and nothing writes CurrentValue.
    private static readonly (string Name, Regex Pattern)[] Ad14 =
    [
        ("CurrentValue assignment", CurrentValueAssignment()),
        ("CurrentValueAsString assignment", CurrentValueAsStringAssignment()),
        ("CurrentValue increment or decrement", CurrentValueIncrement()),
        ("CurrentValue deconstruction target", CurrentValueDeconstruction()),
        ("@bind to CurrentValue", BindToCurrentValue()),
        ("@bind:set to CurrentValue", BindSetToCurrentValue()),
        ("<name>Changed.InvokeAsync( call", ChangedInvokeAsyncCall()),
        ("<name>Changed alias", ChangedAlias()),
    ];

    /// <summary>packages/blazor/src/Awc.Blazor, found by walking up from the test output to Awc.Blazor.slnx.</summary>
    internal static string LibraryRoot()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
        {
            if (File.Exists(Path.Combine(directory.FullName, "Awc.Blazor.slnx")))
            {
                return Path.Combine(directory.FullName, "src", "Awc.Blazor");
            }
        }

        throw new InvalidOperationException("Awc.Blazor.slnx was not found above " + AppContext.BaseDirectory);
    }

    /// <summary>Scans <c>Binding/**/*.cs</c> under <paramref name="libraryRoot"/>.</summary>
    internal static SourceScan ScanPurity(string libraryRoot) => Scan(libraryRoot, "Binding", [".cs"], Purity);

    /// <summary>Scans <c>**/*.{cs,razor}</c> under <paramref name="libraryRoot"/>, outside <c>bin</c> and <c>obj</c>.</summary>
    internal static SourceScan ScanAd14(string libraryRoot) => Scan(libraryRoot, "", [".cs", ".razor"], Ad14);

    private static SourceScan Scan(string libraryRoot, string subdirectory, string[] extensions, (string Name, Regex Pattern)[] patterns)
    {
        var directory = Path.Combine(libraryRoot, subdirectory);
        if (!Directory.Exists(directory)) return new SourceScan(0, []);

        var files = Directory.EnumerateFiles(directory, "*", SearchOption.AllDirectories)
            .Select(path => Path.GetRelativePath(libraryRoot, path).Replace('\\', '/'))
            .Where(path => extensions.Contains(Path.GetExtension(path), StringComparer.OrdinalIgnoreCase))
            .Where(path => !path.Split('/').SkipLast(1).Any(segment => segment.Equals("bin", StringComparison.OrdinalIgnoreCase) || segment.Equals("obj", StringComparison.OrdinalIgnoreCase)))
            .Order(StringComparer.Ordinal)
            .ToArray();

        var violations = new List<SourceViolation>();
        foreach (var file in files)
        {
            var source = File.ReadAllText(Path.Combine(libraryRoot, file));
            var text = Path.GetExtension(file).Equals(".razor", StringComparison.OrdinalIgnoreCase) ? StripRazor(source) : StripCSharp(source);
            foreach (var (name, pattern) in patterns)
            {
                foreach (Match match in pattern.Matches(text))
                {
                    violations.Add(new SourceViolation(file, 1 + text.AsSpan(0, match.Index).Count('\n'), name));
                }
            }
        }

        return new SourceScan(
            files.Length,
            violations.OrderBy(violation => violation.File, StringComparer.Ordinal)
                .ThenBy(violation => violation.Line)
                .ThenBy(violation => violation.Pattern, StringComparer.Ordinal)
                .ToArray());
    }

    // Blanks C# comments and string and character literals, keeping line breaks, so that neither can
    // hide a violation nor fake one.
    internal static string StripCSharp(string source)
    {
        var text = source.ToCharArray();
        BlankCSharp(text, 0, untilClosingBrace: false);
        return new string(text);
    }

    // Razor: @* *@ comments everywhere, <!-- --> in markup, and C# comments and literals only inside
    // @code, @functions, and @{ } blocks. Markup, attribute values included, is scanned as written.
    internal static string StripRazor(string source)
    {
        var text = source.ToCharArray();
        for (var index = 0; index < text.Length;)
        {
            index = StartsWith(text, index, "@*") ? BlankUntil(text, index, 2, "*@") : index + 1;
        }

        for (var index = 0; index < text.Length;)
        {
            if (StartsWith(text, index, "<!--")) index = BlankUntil(text, index, 4, "-->");
            else if (text[index] == '@' && CodeBlockBrace(text, index) is { } brace) index = BlankCSharp(text, brace + 1, untilClosingBrace: true) + 1;
            else index++;
        }

        return new string(text);
    }

    // The index of the '{' that opens an @code, @functions, or @{ block starting at the '@', if any.
    private static int? CodeBlockBrace(char[] text, int at)
    {
        var index = at + 1;
        foreach (var keyword in (string[])["code", "functions"])
        {
            if (StartsWith(text, index, keyword) && !char.IsLetterOrDigit(At(text, index + keyword.Length)) && At(text, index + keyword.Length) != '_')
            {
                index += keyword.Length;
                while (index < text.Length && char.IsWhiteSpace(text[index])) index++;
                break;
            }
        }

        return At(text, index) == '{' ? index : null;
    }

    // Returns the index of the '}' that closes the block when untilClosingBrace, otherwise the length.
    private static int BlankCSharp(char[] text, int start, bool untilClosingBrace)
    {
        var depth = 0;
        for (var index = start; index < text.Length;)
        {
            var current = text[index];
            if (current == '/' && At(text, index + 1) == '/') index = BlankLine(text, index);
            else if (current == '/' && At(text, index + 1) == '*') index = BlankUntil(text, index, 2, "*/");
            else if (current == '"') index = BlankString(text, index);
            else if (current == '\'' && CharLiteralEnd(text, index) is { } end) index = Blank(text, index, end);
            else
            {
                if (untilClosingBrace && current == '{') depth++;
                else if (untilClosingBrace && current == '}' && depth-- == 0) return index;
                index++;
            }
        }

        return text.Length;
    }

    private static int BlankString(char[] text, int quote)
    {
        var quotes = 0;
        while (At(text, quote + quotes) == '"') quotes++;
        var verbatim = At(text, quote - 1) == '@' || (At(text, quote - 1) == '$' && At(text, quote - 2) == '@');
        int end;
        if (verbatim)
        {
            end = quote + 1;
            while (end < text.Length && !(text[end] == '"' && At(text, end + 1) != '"')) end += text[end] == '"' ? 2 : 1;
            end++;
        }
        else if (quotes >= 3)
        {
            var found = IndexOf(text, new string('"', quotes), quote + quotes);
            end = found < 0 ? text.Length : found + quotes;
        }
        else
        {
            end = quote + 1;
            while (end < text.Length && text[end] != '"' && text[end] != '\n') end += text[end] == '\\' ? 2 : 1;
            end++;
        }

        return Blank(text, quote, Math.Min(end, text.Length));
    }

    // 'x' or an escape such as '\n', '\'', or 'A'; an apostrophe that starts neither is plain text.
    private static int? CharLiteralEnd(char[] text, int quote)
    {
        if (At(text, quote + 1) == '\\')
        {
            for (var index = quote + 3; index <= quote + 11 && index < text.Length && text[index] != '\n'; index++)
            {
                if (text[index] == '\'') return index + 1;
            }

            return null;
        }

        return At(text, quote + 1) is not ('\'' or '\n' or '\0') && At(text, quote + 2) == '\'' ? quote + 3 : null;
    }

    private static int BlankLine(char[] text, int start)
    {
        var end = start;
        while (end < text.Length && text[end] != '\n') end++;
        return Blank(text, start, end);
    }

    private static int BlankUntil(char[] text, int start, int openerLength, string terminator)
    {
        var found = IndexOf(text, terminator, start + openerLength);
        return Blank(text, start, found < 0 ? text.Length : found + terminator.Length);
    }

    private static int Blank(char[] text, int start, int end)
    {
        for (var index = start; index < end; index++)
        {
            if (text[index] is not ('\n' or '\r')) text[index] = ' ';
        }

        return end;
    }

    private static char At(char[] text, int index) => index >= 0 && index < text.Length ? text[index] : '\0';

    private static bool StartsWith(char[] text, int index, string value) =>
        index + value.Length <= text.Length && text.AsSpan(index, value.Length).SequenceEqual(value);

    private static int IndexOf(char[] text, string value, int start) =>
        start >= text.Length ? -1 : text.AsSpan(start).IndexOf(value.AsSpan()) is var found and >= 0 ? start + found : -1;

    [GeneratedRegex(@"\bMicrosoft\s*\.\s*AspNetCore\b")]
    private static partial Regex AspNetCoreName();

    [GeneratedRegex(@"\bMicrosoft\s*\.\s*JSInterop\b")]
    private static partial Regex JsInteropName();

    // Simple and compound assignment; not ==, =>, <=, >=, or !=.
    [GeneratedRegex(@"\bCurrentValue\b\s*(?:\?\?|<<|>>>?|[-+*/%&|^])?=(?![=>])")]
    private static partial Regex CurrentValueAssignment();

    [GeneratedRegex(@"\bCurrentValueAsString\b\s*(?:\?\?|<<|>>>?|[-+*/%&|^])?=(?![=>])")]
    private static partial Regex CurrentValueAsStringAssignment();

    [GeneratedRegex(@"(?:\+\+|--)\s*(?:(?:this|base)\s*\.\s*)?\bCurrentValue(?:AsString)?\b|\bCurrentValue(?:AsString)?\b\s*(?:\+\+|--)")]
    private static partial Regex CurrentValueIncrement();

    // A tuple on the left of an assignment, e.g. (CurrentValue, x) = ...
    [GeneratedRegex(@"\((?=[^()]*,)[^()=;]*\bCurrentValue(?:AsString)?\b[^()=;]*\)\s*=(?![=>])")]
    private static partial Regex CurrentValueDeconstruction();

    // @bind="CurrentValue", @bind-Value="CurrentValueAsString", @bind-Value=@CurrentValue (not @bind:get).
    [GeneratedRegex(@"@bind(?:-[\w.]+)?\s*=\s*""?\s*@?\(?\s*(?:(?:this|base)\s*\.\s*)?CurrentValue(?:AsString)?\b")]
    private static partial Regex BindToCurrentValue();

    [GeneratedRegex(@"@bind(?:-[\w.]+)?:set\s*=\s*(?:""[^""]*?|[^\s>]*?)\bCurrentValue(?:AsString)?\b")]
    private static partial Regex BindSetToCurrentValue();

    [GeneratedRegex(@"\b\w+Changed\s*\??\.\s*InvokeAsync\s*\(")]
    private static partial Regex ChangedInvokeAsyncCall();

    // var callback = ValueChanged; or => ValueChanged; (ordinary assignment, not event subscription).
    [GeneratedRegex(@"(?<![=!<>+\-])(?:=>|=(?![=>]))\s*(?:(?:this|base)\s*\.\s*)?\w+Changed\s*;")]
    private static partial Regex ChangedAlias();
}
