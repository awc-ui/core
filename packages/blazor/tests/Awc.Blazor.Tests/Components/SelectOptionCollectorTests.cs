using System.Linq.Expressions;
using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Prerendering;
using Awc.Blazor.Tests.Prerendering;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class SelectOptionCollectorTests : BunitContext
{
    [Fact]
    public void OneOrderedCollectionFeedsTheSnapshotAndPrerenderRequest()
    {
        var collector = new SelectOptionCollector();
        var pass = collector.BeginPass();
        pass.Register(new object(), new(Key: "opaque", Value: "red", Label: "Réd <&>", Disabled: true, Icon: "circle",
            IconColor: "#ccc", SupportingText: "Shade"));
        pass.Register(new object(), new(Value: "green"));
        pass.Register(new object(), new(Label: "No value"));
        pass.Complete();

        var collection = collector.Resolve(null);
        Assert.False(collection.BothSources);
        Assert.Equal(0, collection.DuplicateKeys);
        var wire = collection.ToSnapshotChildren();
        Assert.Equal(["opaque", "green", "@2"], wire.Select(option => option.Key));
        Assert.True(JsonElement.DeepEquals(wire[0].Data, JsonSerializer.SerializeToElement(new
        {
            value = "red",
            label = "Réd <&>",
            disabled = true,
            icon = "circle",
            iconColor = "#ccc",
            supportingText = "Shade",
        })));
        Assert.False(wire[0].Data.TryGetProperty("selected", out _));

        var prerender = collection.ToPrerenderChildren(option => new MdSelectOptionPrerenderRequest
        {
            Value = option.Value, Label = option.Label, Disabled = option.Disabled,
            Icon = option.Icon, IconColor = option.IconColor, SupportingText = option.SupportingText,
        });
        Assert.Equal(wire.Select(option => option.Key), prerender.Select(option => option.Key));
        Assert.Equal(["red", "green", ""], prerender.Select(option => Assert.IsType<MdSelectOptionPrerenderRequest>(option.Data).Value));

        var presentation = JsonSerializer.SerializeToElement(new { });
        var message = new SnapshotMessage(0, 0, presentation, wire) { StateVersion = 1 };
        Assert.True(ProtocolCodec.TryParseToScript(ProtocolCodec.Serialize(message), out _));
    }

    [Fact]
    public void AuthoredOptionsConvertTypedValuesBeforeResolvingTheCoreKeys()
    {
        var option = new MdSelectOptionData<Theme>(Theme.Dark)
        {
            Label = "Dark mode",
            Icon = "dark_mode",
            Disabled = true,
        };

        var selected = Assert.Single(new SelectOptionCollector().Resolve([option.ToCoreOption()]).Options);
        Assert.Equal("Dark", selected.Key);
        Assert.Equal("Dark", selected.Data.Value);
        Assert.Equal("Dark mode", selected.Data.Label);
        Assert.Equal("dark_mode", selected.Data.Icon);
        Assert.True(selected.Data.Disabled);
    }

    private enum Theme
    {
        Dark,
    }

    [Fact]
    public void OrderedOptionsWinEvenWhenEmptyAndDuplicateKeysCannotReachTheWire()
    {
        var collector = new SelectOptionCollector();
        var pass = collector.BeginPass();
        pass.Register(new object(), new(Value: "declaration"));
        pass.Complete();

        var empty = collector.Resolve([]);
        Assert.True(empty.BothSources);
        Assert.Empty(empty.Options);

        var data = collector.Resolve([
            new(Label: "Ordinal collision"), new(Key: "@0", Value: "explicit"),
            new(Key: "different", Value: "explicit"),
            new(Key: "@0", Label: "duplicate"),
            new(Value: "plain"), new(Value: "plain", Label: "duplicate value"),
        ]);
        Assert.True(data.BothSources);
        Assert.Equal(2, data.DuplicateKeys);
        Assert.Equal(["@0@", "@0", "different", "plain"], data.Options.Select(option => option.Key));
        Assert.Equal(["plain", "explicit"], collector.Resolve([new(Value: "plain"), new(Value: "explicit")])
            .Options.Select(option => option.Key));
        Assert.Equal("declaration", Assert.Single(collector.Resolve(null).Options).Key);
    }

    [Fact]
    public void IncompletePassPreservesExistingOrderAndAppendsNewRegistrations()
    {
        var changes = 0;
        var collector = new SelectOptionCollector(() => changes++);
        var first = new object();
        var second = new object();
        var late = new object();
        var initial = collector.BeginPass();
        initial.Register(first, new(Value: "one"));
        initial.Register(second, new(Value: "two"));
        initial.Complete();
        Assert.Equal(1, changes);

        var incomplete = collector.BeginPass();
        initial.Register(new object(), new(Value: "stale pass"));
        incomplete.Register(late, new(Value: "late"));
        incomplete.Register(second, new(Value: "two", Label: "updated"));
        incomplete.Complete();

        Assert.Equal(["one", "two", "late"], collector.Resolve(null).Options.Select(option => option.Key));
        Assert.Equal("updated", collector.Resolve(null).Options[1].Data.Label);
        Assert.Equal(1, collector.TakeIncompleteRegistrations());
        Assert.Equal(0, collector.TakeIncompleteRegistrations());
        Assert.Equal(2, changes);

        collector.Unregister(second);
        Assert.Equal(["one", "late"], collector.Resolve(null).Options.Select(option => option.Key));
        Assert.Equal(3, changes);
    }

    [Fact]
    public void RealOptionsReportEveryRenderAndProduceNoDom()
    {
        var collector = new SelectOptionCollector();
        var completed = 0;
        var host = Render<RegistrationHost>(p => p.Add(x => x.Collector, collector)
            .Add(x => x.Completed, () => { completed++; })
            .Add(x => x.Rows, new[] {
                new SelectOptionData(Value: "one", Label: "First", Disabled: true, Icon: "one", IconColor: "red", SupportingText: "Help"),
                new SelectOptionData(Value: "three"),
            }));
        Assert.Equal("", host.Markup);
        Assert.Equal(1, completed);
        var request = Assert.IsType<MdSelectOptionPrerenderRequest>(
            host.FindComponents<MdSelectOption>()[0].Instance.CreatePrerenderRequest());
        Assert.Equal("awc-select-option", request.Tag);
        Assert.Equal(("one", "First", true, "one", "red", "Help"),
            (request.Value, request.Label, request.Disabled, request.Icon, request.IconColor, request.SupportingText));

        host.Render(p => p.Add(x => x.Rows, new[] {
            new SelectOptionData(Value: "one"), new SelectOptionData(Value: "two"), new SelectOptionData(Value: "three"),
        }));
        Assert.Equal(["one", "two", "three"], collector.Resolve(null).Options.Select(option => option.Key));
        Assert.Equal(0, collector.TakeIncompleteRegistrations());

        host.Render(p => p.Add(x => x.Rows, new[] {
            new SelectOptionData(Value: "two", Label: "Updated"), new SelectOptionData(Value: "three"),
        }));
        Assert.Equal(["two", "three"], collector.Resolve(null).Options.Select(option => option.Key));
        Assert.Equal("Updated", collector.Resolve(null).Options[0].Data.Label);
        Assert.Equal("", host.Markup);

        host.Render(p => p.Add(x => x.Rows, Array.Empty<SelectOptionData>()));
        Assert.Empty(collector.Resolve(null).Options);
        Assert.Equal(4, completed);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void ConditionalInsertionUsesDeclarationPositionsEvenAfterAnotherRender(bool razorKeyed)
    {
        var collector = new SelectOptionCollector();
        var host = Render<ConditionalOptionHost>(p => p.Add(x => x.Collector, collector)
            .Add(x => x.RazorKeyed, razorKeyed));
        Assert.Equal(["Normal", "High", "invalid"], OptionKeys(collector));

        host.Render(p => p.Add(x => x.Inserted, true));
        Assert.Equal(["Normal", "Low", "High", "invalid"], OptionKeys(collector));
        Assert.Equal(0, collector.TakeIncompleteRegistrations());

        host.Render();
        Assert.Equal(["Normal", "Low", "High", "invalid"], OptionKeys(collector));

        host.Render(p => p.Add(x => x.Inserted, false));
        Assert.Equal(["Normal", "High", "invalid"], OptionKeys(collector));
        Assert.Empty(host.Markup);
    }

    private static IEnumerable<string> OptionKeys(SelectOptionCollector collector) =>
        collector.Resolve(null).Options.Select(option => option.Key);

    [Fact]
    public void MovingRegistrationToAnotherCollectorRemovesItFromTheOldParent()
    {
        var first = new SelectOptionCollector();
        var second = new SelectOptionCollector();
        using var registration = new SelectOptionRegistration();
        var firstPass = first.BeginPass();
        registration.Report(firstPass, new(Value: "old"));
        firstPass.Complete();

        var secondPass = second.BeginPass();
        registration.Report(secondPass, new(Value: "new"));
        secondPass.Complete();
        Assert.Empty(first.Resolve(null).Options);
        Assert.Equal("new", Assert.Single(second.Resolve(null).Options).Key);

        registration.Dispose();
        Assert.Empty(second.Resolve(null).Options);
    }

    [Fact]
    public async Task DeferredPrerenderPreparationRunsAfterIdentityAndBeforeThePort()
    {
        Services.AddAwcTestDiagnostics(development: false);
        var port = new CapturingPrerenderer(AwcPrerenderResult.Host("<awc-text-field></awc-text-field>"));
        Services.Replace(ServiceDescriptor.Scoped<IAwcPrerenderer>(_ => port));
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));
        var input = Render<DeferredInput>();

        Assert.True(input.Instance.ClaimedBeforePreparation);
        Assert.Empty(port.Requests);

        await input.InvokeAsync(input.Instance.FinishPreparation);
        input.WaitForAssertion(() => Assert.Single(port.Requests));
        Assert.NotNull(input.Find("awc-shell").GetAttribute("data-awc-id"));
    }

    private sealed class DeferredInput : MdInputBase<bool>
    {
        private readonly TaskCompletionSource _prepared = new(TaskCreationOptions.RunContinuationsAsynchronously);
        private Expression<Func<bool>>? _expression;

        internal bool ClaimedBeforePreparation { get; private set; }

        internal void FinishPreparation() => _prepared.SetResult();

        internal override Expression<Func<bool>> DefaultValueExpression => _expression ??= () => Value;

        internal override Task PreparePrerenderAsync()
        {
            ClaimedBeforePreparation = ControlIdentity.Id != Guid.Empty;
            return _prepared.Task;
        }

        internal override AwcPrerenderRequest CreatePrerenderRequest() => new MdTextFieldPrerenderRequest();
    }

    private sealed class ConditionalOptionHost : ComponentBase
    {
        [Parameter, EditorRequired] public SelectOptionCollector Collector { get; set; } = default!;
        [Parameter] public bool RazorKeyed { get; set; }
        [Parameter] public bool Inserted { get; set; }

        protected override void BuildRenderTree(RenderTreeBuilder builder) =>
            builder.AddContent(0, Collector.RenderOptions(RenderChildren));

        private void RenderChildren(RenderTreeBuilder builder)
        {
            builder.OpenComponent<MdSelectOption>(0);
            if (RazorKeyed) builder.SetKey("Normal");
            builder.AddComponentParameter(1, nameof(MdSelectOption.Value), "Normal");
            builder.CloseComponent();

            if (Inserted)
            {
                builder.OpenComponent<MdSelectOption>(2);
                if (RazorKeyed) builder.SetKey("Low");
                builder.AddComponentParameter(3, nameof(MdSelectOption.Value), "Low");
                builder.CloseComponent();
            }

            builder.OpenComponent<MdSelectOption>(4);
            if (RazorKeyed) builder.SetKey("High");
            builder.AddComponentParameter(5, nameof(MdSelectOption.Value), "High");
            builder.CloseComponent();

            builder.OpenComponent<MdSelectOption>(6);
            if (RazorKeyed) builder.SetKey("invalid");
            builder.AddComponentParameter(7, nameof(MdSelectOption.Value), "invalid");
            builder.CloseComponent();
        }
    }

    private sealed class RegistrationHost : ComponentBase
    {
        [Parameter, EditorRequired] public SelectOptionCollector Collector { get; set; } = default!;
        [Parameter] public SelectOptionData[] Rows { get; set; } = [];
        [Parameter] public Action? Completed { get; set; }

        protected override void BuildRenderTree(RenderTreeBuilder builder) =>
            builder.AddContent(0, Collector.RenderOptions(RenderChildren, Completed));

        private void RenderChildren(RenderTreeBuilder builder)
        {
            foreach (var row in Rows)
            {
                builder.OpenComponent<MdSelectOption>(0);
                builder.AddComponentParameter(1, nameof(MdSelectOption.Key), row.Key);
                builder.AddComponentParameter(2, nameof(MdSelectOption.Value), row.Value);
                builder.AddComponentParameter(3, nameof(MdSelectOption.Label), row.Label);
                builder.AddComponentParameter(4, nameof(MdSelectOption.Disabled), row.Disabled);
                builder.AddComponentParameter(5, nameof(MdSelectOption.Icon), row.Icon);
                builder.AddComponentParameter(6, nameof(MdSelectOption.IconColor), row.IconColor);
                builder.AddComponentParameter(7, nameof(MdSelectOption.SupportingText), row.SupportingText);
                builder.CloseComponent();
            }
        }
    }
}
