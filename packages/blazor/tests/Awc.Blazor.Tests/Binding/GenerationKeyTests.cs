using System.Linq.Expressions;
using Awc.Blazor.Internal.Binding;
using Awc.Blazor.Internal.Forms;
using Xunit;

namespace Awc.Blazor.Tests.Binding;

// FR-16, AD-7: the generation key is the FieldIdentifier from ValueExpression (or Control identity
// plus the parameter name), never expression or delegate identity. Driven through the Forms adapter
// with real expressions, as a component's parameter set would pass them.
public sealed class GenerationKeyTests
{
    private sealed class Person
    {
        public string Name { get; set; } = "";

        public string Email { get; set; } = "";
    }

    private sealed class Holder
    {
        public required Person M { get; init; }
    }

    private sealed record Contact(string Name);

    private static BindingKey Key<T>(Expression<Func<T>>? expression) => BindingKeys.From(expression, "control-1", "Value");

    [Fact]
    public void ClosureAndNestedAccessorsToOneFieldGiveOneKey()
    {
        var m = new Person();
        var holder = new Holder { M = m };

        var direct = Key(() => m.Name);
        var nested = Key(() => holder.M.Name);

        Assert.Equal(direct, nested);
        Assert.Equal(direct.GetHashCode(), nested.GetHashCode());
        Assert.Equal(BindingKey.ForField(m, "Name"), direct);
        Assert.NotEqual(direct, Key(() => m.Email));
    }

    [Fact]
    public void NoExpressionGivesControlIdentityPlusParameterName()
    {
        var key = Key<string>(null);

        Assert.Equal(BindingKey.ForControl("control-1", "Value"), key);
        Assert.NotEqual(BindingKey.ForControl("control-1", "Checked"), key);
        Assert.NotEqual(BindingKey.ForControl("control-2", "Value"), key);
        Assert.NotEqual(BindingKey.ForControl("Control-1", "Value"), key);
    }

    [Fact]
    public void FieldKeysNeverEqualControlKeys()
    {
        object model = "control-1";

        Assert.NotEqual(BindingKey.ForControl("control-1", "Value"), BindingKey.ForField(model, "Value"));
        Assert.False(BindingKey.ForField(model, "Value").Equals((object)BindingKey.ForControl("control-1", "Value")));
    }

    [Fact]
    public void EqualButDistinctRecordsGiveDifferentKeys()
    {
        var first = new Contact("Ada");
        var second = new Contact("Ada");
        Assert.Equal(first, second);

        Assert.NotEqual(Key(() => first.Name), Key(() => second.Name));
    }

    [Fact]
    public void FieldNamesCompareOrdinally()
    {
        var model = new object();

        Assert.NotEqual(BindingKey.ForField(model, "Name"), BindingKey.ForField(model, "name"));
    }

    // A boxed value type would be a new reference, so a new key and a new generation, on every render.
    [Fact]
    public void ValueTypeModelsAreRejected()
    {
        var thrown = Assert.Throws<ArgumentException>(() => BindingKey.ForField(5, "Value"));

        Assert.Equal("model", thrown.ParamName);
        Assert.Throws<ArgumentException>(() => BindingKey.ForField((object)new KeyValuePair<string, string>("a", "b"), "Key"));
    }

    [Fact]
    public void ControlIdAndParameterNameAreRequiredWithOrWithoutAnExpression()
    {
        var m = new Person();

        Assert.Throws<ArgumentNullException>("controlId", () => BindingKeys.From(() => m.Name, null!, "Value"));
        Assert.Throws<ArgumentNullException>("parameterName", () => BindingKeys.From(() => m.Name, "control-1", null!));
        Assert.Throws<ArgumentNullException>("controlId", () => BindingKeys.From<string>(null, null!, "Value"));
        Assert.Throws<ArgumentNullException>("parameterName", () => BindingKeys.From<string>(null, "control-1", null!));
    }

    [Fact]
    public void UnsupportedExpressionPropagatesFieldIdentifiersArgumentException()
    {
        var m = new Person();

        Assert.Throws<ArgumentException>(() => Key(() => "literal"));
        Assert.Throws<ArgumentException>(() => Key(() => m.Name.Trim()));
    }

    [Fact]
    public void HundredReRendersBeforeTheEditArrivesChangeNothing()
    {
        var m = new Person { Name = "srv" };
        var delivered = new List<(int Render, string Value)>();
        Func<string, Task> Handler(int render) => value =>
        {
            delivered.Add((render, value));
            m.Name = value;
            return Task.CompletedTask;
        };
        var binding = new ValueBinding<string>(Key(() => m.Name), m.Name, Handler(0));

        var decisions = ReRender(binding, m, Handler);

        Assert.All(decisions, decision => Assert.Same(IncomingDecision.Unchanged.Instance, decision));
        Assert.Equal(0L, binding.Generation);
        Assert.Equal(0L, binding.Revision);
        Assert.IsType<EditAdmission.Delivered>(binding.Admit(new Edit<string>(0, 0, 1, "typed")));
        Assert.Equal([(100, "typed")], delivered);
    }

    [Fact]
    public void HundredReRendersDuringAPendingEditAcknowledgeItOnceAndDoNotSupersedeIt()
    {
        var m = new Person { Name = "srv" };
        var pending = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var delivered = new List<(int Render, string Value)>();
        Func<string, Task> Handler(int render) => value =>
        {
            delivered.Add((render, value));
            m.Name = value;
            return render == 0 ? pending.Task : Task.CompletedTask;
        };
        var binding = new ValueBinding<string>(Key(() => m.Name), m.Name, Handler(0));
        Assert.IsType<EditAdmission.Delivered>(binding.Admit(new Edit<string>(0, 0, 1, "typed")));

        var decisions = ReRender(binding, m, Handler);

        Assert.Equal(new IncomingDecision.Acknowledge(1), decisions[0]);
        Assert.All(decisions.Skip(1), decision => Assert.Same(IncomingDecision.Unchanged.Instance, decision));
        Assert.Equal(0L, binding.Generation);
        Assert.Equal(0L, binding.Revision);
        Assert.False(pending.Task.IsCompleted);
        Assert.IsType<EditAdmission.Delivered>(binding.Admit(new Edit<string>(0, 0, 2, "typed more")));
        Assert.Equal([(0, "typed"), (100, "typed more")], delivered);
        pending.SetResult();
    }

    // An asynchronous setter assigns after an await, so the re-renders in between still pass the old value.
    [Fact]
    public void HundredReRendersBeforeAnAsyncSetterAssignsAreUnchanged()
    {
        var m = new Person { Name = "srv" };
        var pending = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var delivered = new List<(int Render, string Value)>();
        Func<string, Task> Handler(int render) => value =>
        {
            delivered.Add((render, value));
            return pending.Task;
        };
        var binding = new ValueBinding<string>(Key(() => m.Name), m.Name, Handler(0));
        Assert.IsType<EditAdmission.Delivered>(binding.Admit(new Edit<string>(0, 0, 1, "typed")));

        var decisions = ReRender(binding, m, Handler);

        Assert.All(decisions, decision => Assert.Same(IncomingDecision.Unchanged.Instance, decision));
        Assert.Equal(0L, binding.Revision);
        m.Name = "typed";
        Assert.Equal(new IncomingDecision.Acknowledge(1), binding.Receive(Key(() => m.Name), m.Name, Handler(101)));
        Assert.Equal([(0, "typed")], delivered);
        pending.SetResult();
    }

    // Each parent re-render passes a new ValueExpression instance and a new ValueChanged delegate.
    private static List<IncomingDecision> ReRender(ValueBinding<string> binding, Person m, Func<int, Func<string, Task>> handler)
    {
        var decisions = new List<IncomingDecision>();
        Expression<Func<string>>? previousExpression = null;
        Func<string, Task>? previousHandler = null;
        for (var render = 1; render <= 100; render++)
        {
            Expression<Func<string>> expression = () => m.Name;
            var deliver = handler(render);
            Assert.NotSame(previousExpression, expression);
            Assert.NotSame(previousHandler, deliver);
            decisions.Add(binding.Receive(Key(expression), m.Name, deliver));
            previousExpression = expression;
            previousHandler = deliver;
        }

        return decisions;
    }
}
