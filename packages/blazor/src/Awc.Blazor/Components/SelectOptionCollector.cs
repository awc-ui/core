using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Prerendering;
using Microsoft.AspNetCore.Components;

namespace Awc.Blazor.Internal.Components;

internal sealed record SelectOptionData(
    string? Key = null,
    string Value = "",
    string Label = "",
    bool Disabled = false,
    string Icon = "",
    string IconColor = "",
    string SupportingText = "")
{
    internal JsonElement WriteSnapshotData()
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteString("value", Value);
            json.WriteString("label", Label);
            json.WriteBoolean("disabled", Disabled);
            json.WriteString("icon", Icon);
            json.WriteString("iconColor", IconColor);
            json.WriteString("supportingText", SupportingText);
            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return document.RootElement.Clone();
    }
}

internal sealed record CollectedSelectOption(string Key, SelectOptionData Data);

internal sealed record SelectOptionCollection(
    IReadOnlyList<CollectedSelectOption> Options, bool BothSources, int DuplicateKeys)
{
    internal ChildEntry[] ToSnapshotChildren() =>
        [.. Options.Select(option => new ChildEntry(option.Key, option.Data.WriteSnapshotData()))];

    internal AwcPrerenderChild[] ToPrerenderChildren(Func<SelectOptionData, AwcPrerenderRequest> createRequest) =>
        [.. Options.Select(option => new AwcPrerenderChild(option.Key, createRequest(option.Data)))];
}

/// <summary>The nearest picker scope selects which typed registration may receive an option.</summary>
internal sealed class SelectOptionScope
{
    internal static SelectOptionScope Select { get; } = new();
    internal static SelectOptionScope MultiSelect { get; } = new();

    private SelectOptionScope() { }

    internal RenderFragment Wrap(RenderFragment children) => builder =>
    {
        builder.OpenComponent<CascadingValue<SelectOptionScope>>(0);
        builder.AddComponentParameter(1, nameof(CascadingValue<SelectOptionScope>.Value), this);
        builder.AddComponentParameter(2, nameof(CascadingValue<SelectOptionScope>.IsFixed), true);
        builder.AddComponentParameter(3, nameof(CascadingValue<SelectOptionScope>.ChildContent), children);
        builder.CloseComponent();
    };
}

/// <summary>Collects registration-only options belonging to one Select.</summary>
internal sealed class SelectOptionCollector(Action? collectionChanged = null)
    : OrderedChildCollector<SelectOptionData>(collectionChanged)
{
    internal RenderFragment RenderOptions(RenderFragment? childContent, Action? passCompleted = null) =>
        SelectOptionScope.Select.Wrap(RenderChildren<MdSelectOption>(childContent, option => option.Registration, passCompleted));

    internal SelectOptionCollection Resolve(IReadOnlyList<SelectOptionData>? options)
    {
        var declared = DeclaredChildren;
        var (children, duplicates) = OrderedChildKeys.Resolve(options ?? declared,
            option => string.IsNullOrEmpty(option.Key) ? option.Value : option.Key);
        return new(children.Select(child => new CollectedSelectOption(child.Key, child.Data)).ToArray(),
            options is not null && declared.Count > 0, duplicates);
    }
}

/// <summary>The generated option's local registration. This owns no element, channel or persisted identity.</summary>
internal sealed class SelectOptionRegistration : IDisposable
{
    private OrderedChildCollector<SelectOptionData>? _collector;

    internal void Report(SelectOptionCollector.RenderPass? pass, SelectOptionData option)
    {
        var collector = pass?.Collector;
        if (!ReferenceEquals(_collector, collector))
        {
            Dispose();
            _collector = collector;
        }

        pass?.Register(this, option);
    }

    public void Dispose()
    {
        var collector = _collector;
        _collector = null;
        collector?.Unregister(this);
    }
}
