using System.Text.Json;
using Awc.Blazor.Internal.Protocol;

namespace Awc.Blazor.Components;

/// <summary>Tracks the applied inputs that a table command is allowed to act on.</summary>
internal sealed class TableCommandGuards
{
    internal const string EntryKey = "commands";
    private Dictionary<(string Kind, string? Row), Guard> _guards = [];
    private long _next;
    private int _pageCount;

    private sealed record Guard(string Signature, long Stamp);

    internal IReadOnlyList<ChildEntry> Stamp(IReadOnlyList<ChildEntry> children)
    {
        Refresh(children);
        if (_guards.Count == 0) return children;

        return [.. children, TableSnapshot.Entry(EntryKey, json =>
        {
            foreach (var (key, guard) in _guards)
            {
                if (key.Row is null) json.WriteNumber(key.Kind, guard.Stamp);
            }
            json.WriteStartObject("expand");
            foreach (var (key, guard) in _guards)
            {
                if (key.Row is { } row) json.WriteNumber(row, guard.Stamp);
            }
            json.WriteEndObject();
        })];
    }

    internal void Refresh(IReadOnlyList<ChildEntry> children)
    {
        var next = new Dictionary<(string Kind, string? Row), Guard>();
        void Keep(string kind, string signature, string? row = null)
        {
            var key = (kind, row);
            next.Add(key, _guards.TryGetValue(key, out var guard) && guard.Signature == signature
                ? guard : new(signature, ++_next));
        }

        var body = Find(children, "body");
        var controls = Find(children, "controls");
        var rows = Read(body, "rows");
        string? members = null;
        // Canonical JSON strings retain unambiguous key boundaries. Ordering
        // the member keys keeps unrelated visual reorder out of admission.
        string Members() => members ??= rows.ValueKind == JsonValueKind.Array
            ? string.Join(",", rows.EnumerateArray().Select(row => Raw(row, "key")).Order(StringComparer.Ordinal))
            : "";
        string Window() => Join(Raw(body, "window"), Members());

        if (rows.ValueKind == JsonValueKind.Array)
        {
            foreach (var row in rows.EnumerateArray())
            {
                if (Read(row, "details").ValueKind != JsonValueKind.String) continue;
                var toggles = CellControls(row, "expand").ToArray();
                if (toggles.Length > 0 && Read(row, "key").GetString() is { } key)
                {
                    Keep("expand", Join(Raw(row, "expanded"), Raw(row, "details"), string.Join(",", toggles)), key);
                }
            }
        }

        var head = Read(Find(children, "head"), "rows");
        if (head.ValueKind == JsonValueKind.Array)
        {
            var labels = head.EnumerateArray().SelectMany(row => CellControls(row, "sort"))
                .Order(StringComparer.Ordinal).ToArray();
            if (labels.Length > 0)
                Keep("sort", Join(Window(), Raw(controls, "sortBy"), Raw(controls, "sortOrder"), string.Join(",", labels)));
        }

        var selection = Read(controls, "selection");
        if (selection.ValueKind == JsonValueKind.String && selection.GetString() is "single" or "multiple")
            Keep("selection", Join(selection.GetRawText(), Members()));

        var pagination = Find(children, "pagination");
        _pageCount = 0;
        if (pagination.ValueKind == JsonValueKind.Object && !Read(pagination, "disabled").GetBoolean())
        {
            _pageCount = Read(pagination, "count").GetInt32();
            Keep("page", Join(Window(), Raw(pagination, "commandOwner"), Raw(pagination, "count"), Raw(pagination, "page"),
                Raw(pagination, "rowsPerPage"), Raw(pagination, "rowsPerPageOptions")));
        }

        _guards = next;
    }

    internal bool Admits(CommandMessage command)
    {
        var kind = command.Name switch
        {
            "mdSortChange" => "sort",
            "mdExpandRequest" => "expand",
            "mdSelectionChange" => "selection",
            "mdPageChange" => "page",
            _ => null,
        };
        if (kind is null || (kind == "expand") != (command.ChildKey is not null) ||
            !_guards.TryGetValue((kind, command.ChildKey), out var guard) ||
            Read(command.Payload, "context") is not { ValueKind: JsonValueKind.Number } context ||
            !context.TryGetInt64(out var stamp) || stamp != guard.Stamp)
        {
            return false;
        }

        if (kind != "page") return true;
        var page = Read(command.Payload, "page");
        var size = Read(command.Payload, "rowsPerPage");
        return page.ValueKind == JsonValueKind.Number && page.TryGetInt32(out var index) && index >= 0 &&
            size.ValueKind == JsonValueKind.Number && size.TryGetInt32(out var rows) && rows > 0 &&
            index <= Math.Max(0, (_pageCount - 1) / rows);
    }

    private static JsonElement Find(IReadOnlyList<ChildEntry> children, string key) =>
        children.FirstOrDefault(entry => entry.Key == key)?.Data ?? default;

    private static JsonElement Read(JsonElement element, string property) =>
        element.ValueKind == JsonValueKind.Object && element.TryGetProperty(property, out var value) ? value : default;

    private static string Raw(JsonElement element, string property) =>
        Read(element, property) is { ValueKind: not JsonValueKind.Undefined } value ? value.GetRawText() : "";

    private static IEnumerable<string> CellControls(JsonElement row, string control) =>
        Read(row, "cells").EnumerateArray().Select(cell => Read(cell, control))
            .Where(item => item.ValueKind == JsonValueKind.Object).Select(item => item.GetRawText());

    private static string Join(params string[] fields) =>
        string.Concat(fields.Select(field => $"{field.Length}:{field}"));
}
