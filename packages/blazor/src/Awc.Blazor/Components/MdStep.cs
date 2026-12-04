using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

public sealed partial class MdStep : IDisposable
{
    private OrderedChildCollector<StepRegistration>? _collector;

    /// <summary>The stable key this step contributes to the parent's active value.</summary>
    [Parameter, EditorRequired] public string Key { get; set; } = "";

    /// <summary>Plain text for the step's content panel.</summary>
    [Parameter] public string? ContentText { get; set; }

    [CascadingParameter] private OrderedChildCollector<StepRegistration>.RenderPass? CollectionPass { get; set; }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        var collector = CollectionPass?.Collector;
        if (!ReferenceEquals(_collector, collector))
        {
            Dispose();
            _collector = collector;
        }

        CollectionPass?.Register(this, new(Key, Label, Description, ContentText, Completed, Error, ErrorText, Disabled,
            Optional, Editable, Icon, CompletedIcon, ErrorIcon, AccessibleName, HideActions, Density));
    }

    /// <inheritdoc />
    public void Dispose()
    {
        var collector = _collector;
        _collector = null;
        collector?.Unregister(this);
    }
}

internal sealed record StepRegistration(string Key, string Label, string Description, string? ContentText,
    bool Completed, bool Error, string ErrorText, bool Disabled, bool Optional, bool Editable, string Icon,
    string CompletedIcon, string ErrorIcon, string? AccessibleName, bool HideActions, int Density)
{
    internal ChildEntry ToSnapshotChild()
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteString("label", Label ?? "");
            json.WriteString("description", Description ?? "");
            json.WriteString("contentText", ContentText);
            json.WriteBoolean("completed", Completed);
            json.WriteBoolean("error", Error);
            json.WriteString("errorText", ErrorText ?? "");
            json.WriteBoolean("disabled", Disabled);
            json.WriteBoolean("optional", Optional);
            json.WriteBoolean("editable", Editable);
            json.WriteString("icon", Icon ?? "");
            json.WriteString("completedIcon", CompletedIcon ?? "");
            json.WriteString("errorIcon", ErrorIcon ?? "");
            json.WriteString("accessibleName", AccessibleName);
            json.WriteBoolean("hideActions", HideActions);
            json.WriteNumber("density", Density);
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return new(Key, document.RootElement.Clone());
    }
}
