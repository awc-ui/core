using System.Linq.Expressions;
using Awc.Blazor.Components;
using Awc.Blazor.Prerendering;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Awc.Blazor.Tests.Prerendering;

/// <summary>A port that records each call and answers with <c>respond</c>.</summary>
internal sealed class CapturingPrerenderer(Func<AwcPrerenderRequest, ValueTask<AwcPrerenderResult>> respond) : IAwcPrerenderer
{
    public CapturingPrerenderer(AwcPrerenderResult result)
        : this(_ => ValueTask.FromResult(result))
    {
    }

    public List<AwcPrerenderRequest> Requests { get; } = [];

    public List<CancellationToken> Tokens { get; } = [];

    public ValueTask<AwcPrerenderResult> RenderAsync(AwcPrerenderRequest request, CancellationToken cancellationToken = default)
    {
        lock (Requests)
        {
            Requests.Add(request);
            Tokens.Add(cancellationToken);
        }

        return respond(request);
    }
}

/// <summary>A request of a kind the generator does not emit (a friend assembly may derive one).</summary>
internal sealed record ProbeRequest(string ProbeTag, string Tone) : AwcPrerenderRequest
{
    public override string Tag => ProbeTag;
}

/// <summary>An MdComponentBase kind with a prerender request; it renders through the base's Shell.</summary>
internal sealed class ShellProbe : MdComponentBase
{
    [Parameter] public string Tone { get; set; } = "";

    internal override AwcPrerenderRequest? CreatePrerenderRequest() => new ProbeRequest("md-probe", Tone);
}

/// <summary>An MdComponentBase kind without a prerender request; it renders the base's Shell.</summary>
internal sealed class RequestlessProbe : MdComponentBase
{
    [Parameter] public string Tone { get; set; } = "";
}

/// <summary>Renders components with the real static renderer, as prerendering does.</summary>
internal static class StaticRender
{
    /// <summary>MdTextField's parameters as a form binds them: Value, ValueExpression, and the given others.</summary>
    internal static Dictionary<string, object?> TextField(string? value, params (string Name, object? Value)[] others)
    {
        var model = new Model { Text = value };
        Expression<Func<string?>> expression = () => model.Text;
        var parameters = new Dictionary<string, object?>(StringComparer.Ordinal)
        {
            [nameof(MdTextField.Value)] = value,
            [nameof(MdTextField.ValueExpression)] = expression,
        };
        foreach (var (name, each) in others) parameters[name] = each;
        return parameters;
    }

    internal static async Task<string> HtmlAsync<TComponent>(IServiceProvider services, IDictionary<string, object?> parameters) where TComponent : IComponent
    {
        await using var scope = services.CreateAsyncScope();
        await using var renderer = new HtmlRenderer(scope.ServiceProvider, scope.ServiceProvider.GetRequiredService<ILoggerFactory>());
        return await renderer.Dispatcher.InvokeAsync(async () =>
        {
            var root = await renderer.RenderComponentAsync<TComponent>(ParameterView.FromDictionary(parameters));
            return root.ToHtmlString();
        });
    }

    private sealed class Model
    {
        public string? Text { get; set; }
    }
}
