using Bunit;
using Microsoft.AspNetCore.Components;
using Xunit;

namespace Awc.Blazor.Tests;

// AD-18, AD-19: proves xUnit v3, bUnit, and Microsoft.Testing.Platform run
// together on the pinned SDK, so component tests can rely on the toolchain.
public sealed class BunitSmokeTests : BunitContext
{
    [Fact]
    public void RendersARenderFragmentAndExposesItsMarkup()
    {
        RenderFragment fragment = builder =>
        {
            builder.OpenElement(0, "p");
            builder.AddAttribute(1, "class", "smoke");
            builder.AddContent(2, "bUnit works");
            builder.CloseElement();
        };

        var rendered = Render(fragment);

        rendered.MarkupMatches("<p class=\"smoke\">bUnit works</p>");
    }
}
