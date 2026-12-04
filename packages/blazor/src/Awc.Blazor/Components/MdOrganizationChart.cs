using System.Buffers;
using System.Text.Json;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Awc.Blazor.Components;

/// <summary>A text node with a stable identifier and an ordered list of reports.</summary>
/// <param name="Id">A stable identifier unique within the chart.</param>
/// <param name="Name">The visible and accessible node name.</param>
public sealed record MdOrganizationChartNode(string Id, string Name)
{
    /// <summary>Secondary role or team label.</summary>
    public string? Title { get; init; }

    /// <summary>Initials for the decorative Core avatar.</summary>
    public string? AvatarInitials { get; init; }

    /// <summary>Initial branch expansion. A changed value takes precedence over local expansion.</summary>
    public bool? Expanded { get; init; }

    /// <summary>Whether the node can be selected in a selection-enabled chart.</summary>
    public bool? Selectable { get; init; }

    /// <summary>Ordered direct reports.</summary>
    public IReadOnlyList<MdOrganizationChartNode> Children { get; init; } = [];
}

/// <remarks>An Interactive Server tree. Core owns the local selection and expansion state.</remarks>
public sealed partial class MdOrganizationChart : IAsyncDisposable
{
    internal const int MaximumNodes = 256;
    internal const int MaximumDepth = 10;
    private SnapshotActionChannel? _adapter;
    private Dictionary<string, uint> _tokens = new(StringComparer.Ordinal);
    private Dictionary<uint, string> _ids = [];
    private uint _lastToken;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>The ordered forest. Supports up to 256 nodes and 10 levels.</summary>
    [Parameter] public IReadOnlyList<MdOrganizationChartNode> Nodes { get; set; } = [];

    /// <inheritdoc />
    protected override void OnParametersSet()
    {
        if (RendererInfo.IsInteractive && RendererInfo.Name != "Server")
        {
            throw new InvalidOperationException("MdOrganizationChart requires an active Interactive Server renderer.");
        }

        if (Density is < -4 or > 0) throw new ArgumentOutOfRangeException(nameof(Density));
    }

    /// <inheritdoc />
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        if (RendererInfo.IsInteractive)
        {
            _adapter ??= new SnapshotActionChannel(this, Services, Presentation, DispatchCommand,
                DispatchExceptionAsync, StateHasChanged, buildChildren: SnapshotNodes);
        }

        RenderShell(builder, _adapter?.AttachId);
    }

    private static void WriteLiteral(Utf8JsonWriter json, string name, string value) =>
        json.WriteString(name, value);

    private JsonElement Presentation() => SnapshotActionChannel.CreatePresentation(AdditionalAttributes,
        false, null, WritePresentationProperties, WritePresentationSlots);

    private IReadOnlyList<ChildEntry> SnapshotNodes()
    {
        var lastToken = _lastToken;
        var entry = EncodeNodes(Nodes, _tokens, ref lastToken, out var tokens);
        _tokens = tokens;
        _ids = tokens.ToDictionary(pair => pair.Value, pair => pair.Key);
        _lastToken = lastToken;
        return [entry];
    }

    internal static ChildEntry EncodeNodes(IReadOnlyList<MdOrganizationChartNode> nodes,
        IReadOnlyDictionary<string, uint> previousTokens, ref uint lastToken, out Dictionary<string, uint> tokens)
    {
        tokens = new(StringComparer.Ordinal);
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            WriteNodes(json, nodes, previousTokens, tokens, ref lastToken, 1);
            json.WriteEndObject();
        }
        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return new("nodes", document.RootElement.Clone());
    }

    private static void WriteNodes(Utf8JsonWriter json, IReadOnlyList<MdOrganizationChartNode> nodes,
        IReadOnlyDictionary<string, uint> previousTokens, Dictionary<string, uint> tokens, ref uint lastToken, int depth)
    {
        ArgumentNullException.ThrowIfNull(nodes);
        json.WriteStartArray(depth == 1 ? "nodes" : "children");
        foreach (var node in nodes)
        {
            ArgumentNullException.ThrowIfNull(node);
            if (depth > MaximumDepth || tokens.Count >= MaximumNodes || string.IsNullOrWhiteSpace(node.Id) ||
                string.IsNullOrWhiteSpace(node.Name) || !ProtocolValidator.IsWellFormed(node.Id) || tokens.ContainsKey(node.Id))
            {
                throw new ArgumentException("Organization chart nodes need unique nonempty IDs and names within the depth and count limits.");
            }

            // Keep tokens for retained IDs. Never reuse a retired token for an event in flight.
            var token = previousTokens.TryGetValue(node.Id, out var previous) ? previous : checked(++lastToken);
            tokens.Add(node.Id, token);
            json.WriteStartObject();
            json.WriteString("id", node.Id);
            json.WriteNumber("token", token);
            json.WriteString("name", node.Name);
            if (node.Title is { } title) json.WriteString("title", title);
            if (node.AvatarInitials is { } initials) json.WriteString("avatarInitials", initials);
            if (node.Expanded is { } expanded) json.WriteBoolean("expanded", expanded);
            if (node.Selectable is { } selectable) json.WriteBoolean("selectable", selectable);
            ArgumentNullException.ThrowIfNull(node.Children);
            if (node.Children.Count > 0) WriteNodes(json, node.Children, previousTokens, tokens, ref lastToken, depth + 1);
            json.WriteEndObject();
        }
        json.WriteEndArray();
    }

    private Task DispatchCommand(CommandMessage message)
    {
        if (message.Payload.ValueKind != JsonValueKind.Object || !message.Payload.TryGetProperty("detail", out var detail) ||
            detail.ValueKind != JsonValueKind.Object || !detail.TryGetProperty("token", out var nodeToken) ||
            !TryResolveToken(nodeToken, out var id))
        {
            return Task.CompletedTask;
        }

        if (message.Name == "mdNodeToggle" && detail.TryGetProperty("expanded", out var expanded) &&
            expanded.ValueKind is JsonValueKind.True or JsonValueKind.False)
        {
            return OnMdNodeToggle.InvokeAsync(new() { Id = id, Expanded = expanded.GetBoolean() });
        }

        if (message.Name == "mdSelectionChange" && detail.TryGetProperty("selectedTokens", out var selection) &&
            selection.ValueKind == JsonValueKind.Array && selection.GetArrayLength() <= MaximumNodes)
        {
            var selected = new string[selection.GetArrayLength()];
            var seen = new HashSet<string>(StringComparer.Ordinal);
            var index = 0;
            foreach (var item in selection.EnumerateArray())
            {
                if (!TryResolveToken(item, out var key) || !seen.Add(key))
                    return Task.CompletedTask;
                selected[index++] = key;
            }
            return OnMdSelectionChange.InvokeAsync(new() { Id = id, SelectedIds = selected });
        }

        return Task.CompletedTask;
    }

    private bool TryResolveToken(JsonElement value, out string id)
    {
        if (value.ValueKind == JsonValueKind.Number && value.TryGetUInt32(out var token) &&
            _ids.TryGetValue(token, out var currentId))
        {
            id = currentId;
            return true;
        }

        id = "";
        return false;
    }

    /// <inheritdoc />
    protected override Task OnAfterRenderAsync(bool firstRender) =>
        _adapter?.AfterRenderAsync(firstRender) ?? Task.CompletedTask;

    /// <inheritdoc />
    public ValueTask DisposeAsync()
    {
        Dispose();
        return _adapter?.DisposeAsync() ?? ValueTask.CompletedTask;
    }
}
