using Awc.Blazor.Internal.Binding;
using Awc.Blazor.Internal.Forms;
using Xunit;

namespace Awc.Blazor.Tests.Binding;

// FR-20: MdTextField's null and empty rule, matching Blazor's built-in text inputs.
public sealed class TextValueRuleTests
{
    private sealed class Person
    {
        public string? Name { get; set; }
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void NullModelRendersAsAnEmptyField(bool emptyCommitsNull)
    {
        var rule = new TextValueRule(emptyCommitsNull);

        Assert.Equal("", rule.Render(null));
        Assert.Equal("Ada", rule.Render("Ada"));
    }

    [Fact]
    public void EmptyDraftCommitsEmptyByDefault()
    {
        var rule = default(TextValueRule);

        Assert.False(rule.EmptyCommitsNull);
        Assert.Equal("", rule.Commit(""));
    }

    [Fact]
    public void EmptyDraftCommitsNullWithTheOptIn()
    {
        Assert.Null(new TextValueRule(EmptyCommitsNull: true).Commit(""));
    }

    [Theory]
    [InlineData(false, "  ")]
    [InlineData(true, "  ")]
    [InlineData(false, " Ada ")]
    [InlineData(true, " Ada ")]
    public void WhitespaceIsNotEmptyAndNothingIsTrimmed(bool emptyCommitsNull, string draft)
    {
        Assert.Equal(draft, new TextValueRule(emptyCommitsNull).Commit(draft));
    }

    // The rule feeds the core: a null model starts the baseline, a cleared field commits null with
    // the opt-in, and the parent's null echo acknowledges that Edit.
    [Fact]
    public void ClearedFieldCommitsNullThroughTheCoreAndItsEchoIsAnAcknowledgement()
    {
        var rule = new TextValueRule(EmptyCommitsNull: true);
        var m = new Person { Name = null };
        Task Deliver(string? value)
        {
            m.Name = value;
            return Task.CompletedTask;
        }

        var key = BindingKeys.From(() => m.Name, "control-1", "Value");
        var binding = new ValueBinding<string?>(key, m.Name, Deliver);
        Assert.Equal("", rule.Render(m.Name));
        Assert.IsType<EditAdmission.Delivered>(binding.Admit(new Edit<string?>(0, 0, 1, rule.Commit("typed"))));
        Assert.Equal(new IncomingDecision.Acknowledge(1), binding.Receive(key, m.Name, Deliver));

        Assert.IsType<EditAdmission.Delivered>(binding.Admit(new Edit<string?>(0, 0, 2, rule.Commit(""))));

        Assert.Null(m.Name);
        Assert.Equal(new IncomingDecision.Acknowledge(2), binding.Receive(BindingKeys.From(() => m.Name, "control-1", "Value"), m.Name, Deliver));
    }

    [Fact]
    public void ValueComparerTreatsNullAndEmptyAsEqualAndIsOrdinal()
    {
        var comparer = TextValueRule.ValueComparer;

        Assert.True(comparer.Equals(null, ""));
        Assert.Equal(comparer.GetHashCode(null!), comparer.GetHashCode(""));
        Assert.False(comparer.Equals(null, " "));
        Assert.False(comparer.Equals("a", "A"));
        Assert.True(comparer.Equals("a", new string('a', 1)));
    }

    // A setter that normalizes the committed "" to null echoes null; with the text comparer that is the
    // acknowledgement of the delivered "", not an app write.
    [Fact]
    public void NormalizingSettersEchoIsAnAcknowledgement()
    {
        var rule = default(TextValueRule);
        var m = new Person { Name = "Ada" };
        Task Deliver(string? value)
        {
            m.Name = string.IsNullOrEmpty(value) ? null : value;
            return Task.CompletedTask;
        }

        var key = BindingKeys.From(() => m.Name, "control-1", "Value");
        var binding = new ValueBinding<string?>(key, m.Name, Deliver, TextValueRule.ValueComparer);
        Assert.IsType<EditAdmission.Delivered>(binding.Admit(new Edit<string?>(0, 0, 1, rule.Commit(""))));

        Assert.Null(m.Name);
        Assert.Equal(new IncomingDecision.Acknowledge(1), binding.Receive(key, m.Name, Deliver));
        Assert.Equal(0L, binding.Revision);
    }
}
