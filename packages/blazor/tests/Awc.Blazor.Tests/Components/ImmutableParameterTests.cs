using System.Linq.Expressions;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Diagnostics;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Awc.Blazor.Tests.Components;

internal interface IProbe
{
    string Label { get; }

    string Tone { get; }

    int Count { get; }
}

// Probes use the same internal hooks as the generated partials (MdTextField's list is empty),
// one per base. Label and Tone are immutable; Count is mutable.
internal sealed class ComponentProbe : MdComponentBase, IProbe
{
    [Parameter] public string Label { get; set; } = "";

    [Parameter] public string Tone { get; set; } = "plain";

    [Parameter] public int Count { get; set; }

    internal override IReadOnlyList<string> ImmutableParameters => [nameof(Label), nameof(Tone)];

    internal override object? ImmutableParameterValue(string name) => name switch
    {
        nameof(Label) => Label,
        nameof(Tone) => Tone,
        _ => throw new ArgumentOutOfRangeException(nameof(name)),
    };

    protected override void BuildRenderTree(RenderTreeBuilder builder) => builder.AddContent(0, $"{Label}:{Tone}:{Count}");
}

internal sealed class InputProbe : MdInputBase<string>, IProbe
{
    [Parameter] public string Label { get; set; } = "";

    [Parameter] public string Tone { get; set; } = "plain";

    [Parameter] public int Count { get; set; }

    [CascadingParameter] public string? Theme { get; set; }

    public EditContext? CurrentEditContext => EditContext;

    internal override IReadOnlyList<string> ImmutableParameters => [nameof(Label), nameof(Tone)];

    internal override object? ImmutableParameterValue(string name) => name switch
    {
        nameof(Label) => Label,
        nameof(Tone) => Tone,
        _ => throw new ArgumentOutOfRangeException(nameof(name)),
    };

    protected override void BuildRenderTree(RenderTreeBuilder builder) => builder.AddContent(0, $"{Label}:{Tone}:{Count}");
}

// Renders an InputProbe inside a cascading EditContext and a cascading string, as a form does.
internal sealed class CascadingHost : ComponentBase
{
    private readonly string _text = "";

    [Parameter] public EditContext Edit { get; set; } = default!;

    [Parameter] public string Theme { get; set; } = "";

    [Parameter] public string Label { get; set; } = "";

    [Parameter] public int Count { get; set; }

    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        Expression<Func<string>> expression = () => _text;
        builder.OpenComponent<CascadingValue<EditContext>>(0);
        builder.AddComponentParameter(1, "Value", Edit);
        builder.AddComponentParameter(2, "ChildContent", (RenderFragment)(inner =>
        {
            inner.OpenComponent<CascadingValue<string>>(0);
            inner.AddComponentParameter(1, "Value", Theme);
            inner.AddComponentParameter(2, "ChildContent", (RenderFragment)(probe =>
            {
                probe.OpenComponent<InputProbe>(0);
                probe.AddComponentParameter(1, "Label", Label);
                probe.AddComponentParameter(2, "Count", Count);
                probe.AddComponentParameter(3, "ValueExpression", expression);
                probe.AddComponentParameter(4, "data-test", "kept");
                probe.CloseComponent();
            }));
            inner.CloseComponent();
        }));
        builder.CloseComponent();
    }
}

// FR-13 rows: Immutable (Development and Production) and No change, on both bases.
public sealed class ImmutableParameterTests : BunitContext
{
    public static TheoryData<string> Bases => new() { nameof(MdComponentBase), nameof(MdInputBase<string>) };

    private readonly string _text = "";

    private static string Expected(string component, string parameter = "Label") =>
        AwcDiagnosticDescriptors.ImmutableParameterChanged.Message
            .Replace("{component}", component, StringComparison.Ordinal)
            .Replace("{parameter}", parameter, StringComparison.Ordinal);

    private static CapturedLog[] Diagnostics(LogCapture logs) =>
        [.. logs.Entries.Where(entry => entry.Category.StartsWith("Awc.Blazor", StringComparison.Ordinal))];

    private IRenderedComponent<TProbe> First<TProbe>(string? label, int count, string? tone = null) where TProbe : IComponent
    {
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        Expression<Func<string>> expression = () => _text;
        return Render<TProbe>(parameters =>
        {
            if (label is not null) parameters.TryAdd("Label", label);
            if (tone is not null) parameters.TryAdd("Tone", tone);
            parameters.TryAdd("Count", count);
            if (typeof(TProbe) == typeof(InputProbe)) parameters.TryAdd("ValueExpression", expression);
        });
    }

    private static void Next<TProbe>(IRenderedComponent<TProbe> cut, string? label, int count, string? tone = null) where TProbe : IComponent =>
        cut.Render(parameters =>
        {
            if (label is not null) parameters.TryAdd("Label", label);
            if (tone is not null) parameters.TryAdd("Tone", tone);
            parameters.TryAdd("Count", count);
        });

    private static void For(string @base, Action component, Action input)
    {
        if (@base == nameof(MdComponentBase)) component();
        else input();
    }

    [Theory]
    [MemberData(nameof(Bases))]
    public void DevelopmentThrowsTheFormattedMessageAndLogsNothing(string @base) =>
        For(@base, DevelopmentThrows<ComponentProbe>, DevelopmentThrows<InputProbe>);

    private void DevelopmentThrows<TProbe>() where TProbe : IComponent, IProbe
    {
        var logs = Services.AddAwcTestDiagnostics(development: true);
        var cut = First<TProbe>("a", 1, "warm");

        // Both immutable parameters change in one set: one throw, naming the first.
        var error = Assert.Throws<InvalidOperationException>(() => Next(cut, "b", 1, "cold"));

        Assert.Equal(Expected(typeof(TProbe).Name), error.Message);
        Assert.StartsWith("AWC1001: " + typeof(TProbe).Name + ".Label ", error.Message, StringComparison.Ordinal);
        Assert.Empty(Diagnostics(logs));
    }

    [Theory]
    [MemberData(nameof(Bases))]
    public void ProductionWarnsOnceKeepsTheFirstValueAndKeepsRendering(string @base) =>
        For(@base, ProductionKeepsFirstValue<ComponentProbe>, ProductionKeepsFirstValue<InputProbe>);

    private void ProductionKeepsFirstValue<TProbe>() where TProbe : IComponent, IProbe
    {
        var logs = Services.AddAwcTestDiagnostics(development: false);
        var cut = First<TProbe>("a", 1);

        Next(cut, "b", 1);

        var entry = Assert.Single(Diagnostics(logs));
        Assert.Equal("Awc.Blazor.Components", entry.Category);
        Assert.Equal(LogLevel.Warning, entry.Level);
        Assert.Equal(1001, entry.EventId.Id);
        Assert.Equal("AWC1001", entry.EventId.Name);
        Assert.Equal(Expected(typeof(TProbe).Name), entry.Message);
        Assert.Equal("a", cut.Instance.Label);
        Assert.Equal("a:plain:1", cut.Markup);

        // The renderer never faults: a later render and a mutable change still apply.
        Next(cut, "a", 2);
        Assert.Equal(2, cut.Instance.Count);
        Assert.Equal("a:plain:2", cut.Markup);
        Assert.Single(Diagnostics(logs));

        // Each changing parameter set reports once, and the first value is kept again.
        Next(cut, "c", 3);
        Assert.Equal(2, Diagnostics(logs).Length);
        Assert.Equal("a:plain:3", cut.Markup);
    }

    [Theory]
    [MemberData(nameof(Bases))]
    public void TwoImmutableChangesInOneSetReportOnceNamingTheFirstAndRestoreBoth(string @base) =>
        For(@base, TwoChanges<ComponentProbe>, TwoChanges<InputProbe>);

    private void TwoChanges<TProbe>() where TProbe : IComponent, IProbe
    {
        var logs = Services.AddAwcTestDiagnostics(development: false);
        var cut = First<TProbe>("a", 1, "warm");

        Next(cut, "b", 2, "cold");

        Assert.Equal(Expected(typeof(TProbe).Name), Assert.Single(Diagnostics(logs)).Message);
        Assert.Equal("a:warm:2", cut.Markup);

        // Only Tone changes now: the single report names Tone.
        Next(cut, "a", 3, "cold");
        Assert.Equal(Expected(typeof(TProbe).Name, "Tone"), Diagnostics(logs)[1].Message);
        Assert.Equal("a:warm:3", cut.Markup);
    }

    [Theory]
    [MemberData(nameof(Bases))]
    public void AParameterAbsentAtFirstAndPresentLaterIsAChange(string @base) =>
        For(@base, AbsentThenPresent<ComponentProbe>, AbsentThenPresent<InputProbe>);

    private void AbsentThenPresent<TProbe>() where TProbe : IComponent, IProbe
    {
        var logs = Services.AddAwcTestDiagnostics(development: false);
        var cut = First<TProbe>(null, 1);

        Next(cut, "late", 2, "loud");

        Assert.Single(Diagnostics(logs));
        Assert.Equal("", cut.Instance.Label);
        Assert.Equal("plain", cut.Instance.Tone);
        Assert.Equal(":plain:2", cut.Markup);
    }

    [Theory]
    [MemberData(nameof(Bases))]
    public void AnEqualImmutableValueOrAMutableChangeReportsNothing(string @base) =>
        For(@base, NoChange<ComponentProbe>, NoChange<InputProbe>);

    private void NoChange<TProbe>() where TProbe : IComponent, IProbe
    {
        // Development, so any report would throw.
        var logs = Services.AddAwcTestDiagnostics(development: true);
        var cut = First<TProbe>("a", 1);

        Next(cut, "a", 5);
        Next(cut, null, 6);

        Assert.Equal("a", cut.Instance.Label);
        Assert.Equal(6, cut.Instance.Count);
        Assert.Equal("a:plain:6", cut.Markup);
        Assert.Empty(Diagnostics(logs));
    }

    [Fact]
    public void InsideACascadingEditContextAProductionChangeKeepsCascadingValuesAndUnmatchedAttributes()
    {
        var logs = Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        var edit = new EditContext(new object());
        var cut = Render<CascadingHost>(parameters => parameters
            .Add(host => host.Edit, edit)
            .Add(host => host.Theme, "light")
            .Add(host => host.Label, "a")
            .Add(host => host.Count, 1));
        var probe = cut.FindComponent<InputProbe>();
        Assert.Same(edit, probe.Instance.CurrentEditContext);

        // The immutable Label and the cascading Theme change in the same parent render.
        cut.Render(parameters => parameters.Add(host => host.Theme, "dark").Add(host => host.Label, "b").Add(host => host.Count, 2));

        Assert.Equal("a", probe.Instance.Label);
        Assert.Equal(2, probe.Instance.Count);
        Assert.Equal("dark", probe.Instance.Theme);
        Assert.Same(edit, probe.Instance.CurrentEditContext);
        Assert.Equal("kept", probe.Instance.AdditionalAttributes?["data-test"]);
        Assert.Equal(Expected(nameof(InputProbe)), Assert.Single(Diagnostics(logs)).Message);
        Assert.Equal("a:plain:2", probe.Markup);
    }
}
