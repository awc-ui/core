using AngleSharp.Html.Parser;
using Awc.Blazor.Tests.Identity;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Prerendering;
using Awc.Blazor.Tests.Components;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Awc.Blazor.Tests.Prerendering;

// Story 1.9 (AD-12, FR-36): the Md bases render exactly the Shell. In a non-interactive render they
// call the prerender port once and render a Host or Placeholder result's HTML inside the Shell.
public sealed class PrerenderPassTests : BunitContext
{
    private const string EmptyShell = "<awc-shell></awc-shell>";

    private static readonly RendererInfo Static = new("Static", isInteractive: false);

    private static ServiceProvider BuildServices(IAwcPrerenderer? replacement = null, LogCapture? logs = null)
    {
        var services = new ServiceCollection();
        if (logs is null) services.AddLogging();
        else services.AddSingleton<ILoggerFactory>(new LoggerFactory([logs]));
        services.AddAwcBlazor();
        if (replacement is not null) services.Replace(ServiceDescriptor.Scoped<IAwcPrerenderer>(_ => replacement));
        return services.BuildServiceProvider();
    }

    private static Task<string> PrerenderTextFieldAsync(IServiceProvider services, string? value = "Ada", params (string Name, object? Value)[] others) =>
        StaticRender.HtmlAsync<MdTextField>(services, StaticRender.TextField(value, [(nameof(MdTextField.Label), "Name"), .. others]));

    // Services are registered before SetRendererInfo, which starts bUnit's renderer.
    private CapturingPrerenderer UseFake(Func<AwcPrerenderRequest, ValueTask<AwcPrerenderResult>> respond)
    {
        Services.AddLogging();
        Services.AddAwcBlazor();
        var port = new CapturingPrerenderer(respond);
        Services.Replace(ServiceDescriptor.Scoped<IAwcPrerenderer>(_ => port));
        return port;
    }

    private readonly string _text = "Ada";

    private IRenderedComponent<MdTextField> RenderTextField(string label = "Name") =>
        Render<MdTextField>(parameters => parameters
            .Add(field => field.Value, _text)
            .Add(field => field.ValueExpression, () => _text)
            .Add(field => field.Label, label));

    [Fact]
    public async Task DefaultPrerenderPlacesTheCoreReadoutInsideTheShell()
    {
        await using var services = BuildServices();

        var html = await PrerenderTextFieldAsync(services);

        var document = new HtmlParser().ParseDocument(html);
        Assert.Equal("Ada", document.QuerySelector("awc-shell > awc-text-field [data-awc-placeholder-value]")?.TextContent);
        Assert.NotNull(document.QuerySelector("awc-shell > awc-text-field [aria-busy=true]"));
    }

    [Theory]
    [InlineData("Ada", "Ada")]
    [InlineData(null, "")]
    public async Task TheRequestCarriesTheParametersAndTheShownValue(string? value, string expected)
    {
        var port = new CapturingPrerenderer(AwcPrerenderResult.Placeholder(""));
        await using var services = BuildServices(port);

        await PrerenderTextFieldAsync(services, value, (nameof(MdTextField.LeadingIcon), "search"), (nameof(MdTextField.Variant), MdTextFieldVariant.Outlined));

        var request = Assert.IsType<MdTextFieldPrerenderRequest>(Assert.Single(port.Requests));
        Assert.Equal(new MdTextFieldPrerenderRequest { Value = expected, Label = "Name", LeadingIcon = "search", Variant = MdTextFieldVariant.Outlined }, request);
        Assert.Equal("awc-text-field", request.Tag);
        Assert.Empty(request.Children);
        Assert.Equal(CancellationToken.None, Assert.Single(port.Tokens));

        var text = request.ToString();
        Assert.Equal("MdTextFieldPrerenderRequest { Tag = awc-text-field }", text);
        foreach (var member in new[] { "Ada", "Name", "search", "Outlined" }) Assert.DoesNotContain(member, text, StringComparison.Ordinal);
    }

    [Fact]
    public void ASecondParameterSetDuringThePrerenderPassDoesNotCallThePortAgain()
    {
        var pending = new TaskCompletionSource<AwcPrerenderResult>(TaskCreationOptions.RunContinuationsAsynchronously);
        var port = UseFake(_ => new ValueTask<AwcPrerenderResult>(pending.Task));
        SetRendererInfo(Static);
        const string Host = "<awc-text-field></awc-text-field>";

        var cut = RenderTextField();
        Assert.Equal(EmptyShell, ShellContract.WithoutIdentity(cut.Markup));

        // A second parameter set while the port is pending, then one after it completed.
        cut.Render(parameters => parameters.Add(field => field.Label, "Other"));
        pending.SetResult(AwcPrerenderResult.Placeholder(Host));
        cut.WaitForAssertion(() => Assert.Equal($"<awc-shell>{Host}</awc-shell>", ShellContract.WithoutIdentity(cut.Markup)));
        cut.Render(parameters => parameters.Add(field => field.Label, "Third"));

        Assert.Single(port.Requests);
        Assert.Equal("Third", cut.Instance.Label);
        Assert.Equal($"<awc-shell>{Host}</awc-shell>", ShellContract.WithoutIdentity(cut.Markup));
    }

    [Fact]
    public void TheDefaultPortCompletesSynchronouslySoTheFirstRenderAlreadyHoldsItsHtml()
    {
        Services.AddLogging();
        Services.AddAwcBlazor();
        SetRendererInfo(Static);

        var cut = RenderTextField();

        Assert.Equal(1, cut.RenderCount);
        Assert.Equal("Ada", cut.Find("awc-shell > awc-text-field [data-awc-placeholder-value]").TextContent);
    }

    [Fact]
    public void AnAsynchronousPortRendersTheEmptyShellFirst()
    {
        UseFake(async _ =>
        {
            await Task.Yield();
            return AwcPrerenderResult.Placeholder("<awc-text-field></awc-text-field>");
        });
        SetRendererInfo(Static);

        var cut = RenderTextField();

        cut.WaitForAssertion(() => Assert.Equal("<awc-shell><awc-text-field></awc-text-field></awc-shell>", ShellContract.WithoutIdentity(cut.Markup)));
        Assert.Equal(2, cut.RenderCount);
    }

    public static TheoryData<AwcPrerenderResultKind> Rendered => new() { AwcPrerenderResultKind.Host, AwcPrerenderResultKind.Placeholder };

    [Theory]
    [MemberData(nameof(Rendered))]
    public async Task HostOrPlaceholderHtmlIsTheShellsOnlyContentUnchanged(AwcPrerenderResultKind kind)
    {
        const string Html = "<awc-text-field label=\"A &amp; B\" data-x='1'><span slot=\"leading-icon\">search</span>&lt;b&gt;</awc-text-field><!-- kept -->";
        var result = kind == AwcPrerenderResultKind.Host ? AwcPrerenderResult.Host(Html) : AwcPrerenderResult.Placeholder(Html);
        await using var services = BuildServices(new CapturingPrerenderer(result));

        Assert.Equal($"<awc-shell>{Html}</awc-shell>", ShellContract.WithoutIdentity(await PrerenderTextFieldAsync(services)));
    }

    public static TheoryData<AwcPrerenderResultKind> Unusable => new()
    {
        AwcPrerenderResultKind.ShadowRoot, AwcPrerenderResultKind.MalformedInput, AwcPrerenderResultKind.Internal,
    };

    [Theory]
    [MemberData(nameof(Unusable))]
    public async Task AnUnusableResultLeavesTheShellEmptyAndNothingIsThrownOrLogged(AwcPrerenderResultKind kind)
    {
        var result = kind == AwcPrerenderResultKind.ShadowRoot
            ? AwcPrerenderResult.ShadowRoot("<awc-text-field></awc-text-field>")
            : AwcPrerenderResult.Failure(kind);
        var logs = new LogCapture();
        await using var services = BuildServices(new CapturingPrerenderer(result), logs);

        Assert.Equal(EmptyShell, ShellContract.WithoutIdentity(await PrerenderTextFieldAsync(services)));
        Assert.DoesNotContain(logs.Entries, entry => entry.Category.StartsWith("Awc.Blazor", StringComparison.Ordinal) || entry.Level >= LogLevel.Warning);
    }

    // Review 1 (B1, E1): a port that throws, faults, or is cancelled counts as Internal.
    private static Func<AwcPrerenderRequest, ValueTask<AwcPrerenderResult>> Failing(string how) => how switch
    {
        "throws" => _ => throw new InvalidOperationException("provider bug"),
        "faults" => _ => ValueTask.FromException<AwcPrerenderResult>(new InvalidOperationException("provider bug")),
        "faults later" => async _ =>
        {
            await Task.Yield();
            throw new InvalidOperationException("provider bug");
        },
        "is cancelled" => _ => ValueTask.FromCanceled<AwcPrerenderResult>(new CancellationToken(canceled: true)),
        "is cancelled later" => async _ =>
        {
            await Task.Yield();
            throw new OperationCanceledException();
        },
        _ => throw new ArgumentOutOfRangeException(nameof(how)),
    };

    [Theory]
    [InlineData("throws")]
    [InlineData("faults")]
    [InlineData("faults later")]
    [InlineData("is cancelled")]
    [InlineData("is cancelled later")]
    public async Task APortThatFailsLeavesTheShellEmptyAndNothingIsThrownOrLogged(string how)
    {
        var port = new CapturingPrerenderer(Failing(how));
        var logs = new LogCapture();
        await using var services = BuildServices(port, logs);

        Assert.Equal(EmptyShell, ShellContract.WithoutIdentity(await PrerenderTextFieldAsync(services)));
        Assert.Single(port.Requests);
        Assert.DoesNotContain(logs.Entries, entry => entry.Category.StartsWith("Awc.Blazor", StringComparison.Ordinal) || entry.Level >= LogLevel.Warning);
    }

    [Fact]
    public async Task ANullResultLeavesTheShellEmpty()
    {
        await using var services = BuildServices(new CapturingPrerenderer(_ => ValueTask.FromResult<AwcPrerenderResult>(null!)));

        Assert.Equal(EmptyShell, ShellContract.WithoutIdentity(await PrerenderTextFieldAsync(services)));
    }

    [Fact]
    public async Task AKindWithoutARequestRendersTheEmptyShellAndNeverCallsThePort()
    {
        var port = new CapturingPrerenderer(AwcPrerenderResult.Host("<md-probe></md-probe>"));
        await using var services = BuildServices(port);

        var html = await StaticRender.HtmlAsync<RequestlessProbe>(services, new Dictionary<string, object?> { [nameof(RequestlessProbe.Tone)] = "warm" });

        Assert.Equal(EmptyShell, ShellContract.WithoutIdentity(html, kind: null));
        Assert.Empty(port.Requests);
    }

    // Review 1 (VG1): the MdComponentBase path reads the renderer too.
    [Theory]
    [InlineData("Server")]
    [InlineData("WebAssembly")]
    public void AnInteractiveMdComponentBaseKindIsTheEmptyShellAndNeverCallsThePort(string renderer)
    {
        var port = UseFake(request => ValueTask.FromResult(AwcPrerenderResult.Host($"<{request.Tag}></{request.Tag}>")));
        SetRendererInfo(new RendererInfo(renderer, isInteractive: true));

        var cut = Render<ShellProbe>(parameters => parameters.Add(probe => probe.Tone, "warm"));
        cut.Render(parameters => parameters.Add(probe => probe.Tone, "cold"));

        Assert.Equal(EmptyShell, ShellContract.WithoutIdentity(cut.Markup, "md-probe"));
        Assert.Empty(port.Requests);
    }

    [Theory]
    [InlineData("Server")]
    [InlineData("WebAssembly")]
    public void AnInteractiveRenderIsTheEmptyShellAndNeverCallsThePort(string renderer)
    {
        var port = UseFake(_ => ValueTask.FromResult(AwcPrerenderResult.Host("<awc-text-field></awc-text-field>")));
        // This assertion isolates Razor ownership and the prerender port.
        // The component lifecycle suite exercises the browser channel separately.
        Services.RemoveAll<AwcLibraryModule>();
        SetRendererInfo(new RendererInfo(renderer, isInteractive: true));

        var cut = RenderTextField();
        cut.Render(parameters => parameters.Add(field => field.Label, "Other"));

        Assert.Equal(EmptyShell, ShellContract.WithoutIdentity(MdTextFieldBindingTests.WithoutAttach(cut)));
        Assert.Empty(port.Requests);
    }

    [Fact]
    public async Task AnMdComponentBaseKindRendersThroughTheSameShell()
    {
        var port = new CapturingPrerenderer(request => ValueTask.FromResult(AwcPrerenderResult.Host($"<{request.Tag}></{request.Tag}>")));
        await using var services = BuildServices(port);

        var html = await StaticRender.HtmlAsync<ShellProbe>(services, new Dictionary<string, object?> { [nameof(ShellProbe.Tone)] = "warm" });

        Assert.Equal("<awc-shell><md-probe></md-probe></awc-shell>", ShellContract.WithoutIdentity(html, "md-probe"));
        Assert.Equal(new ProbeRequest("md-probe", "warm"), Assert.Single(port.Requests));
    }
}
