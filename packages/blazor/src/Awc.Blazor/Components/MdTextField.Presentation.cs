using System.Buffers;
using System.Globalization;
using System.Text.Json;
using Awc.Blazor.Internal.Identity;
using Awc.Blazor.Internal.Protocol;
using Microsoft.AspNetCore.Components.Forms;

namespace Awc.Blazor.Components;

public sealed partial class MdTextField
{
    // Keep the Core property names and literal mappings aligned with generated metadata.
    // The bound value has its own message. Regular DOM forwarding is separate from typed Core events.
    private JsonElement BuildPresentation()
    {
        var attributes = new SortedDictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        string? cssClass = null;
        string? style = null;
        string? nameAttribute = null;
        if (AdditionalAttributes is not null)
        {
            foreach (var (name, value) in AdditionalAttributes)
            {
                var text = value switch
                {
                    string str => str,
                    bool flag => flag ? "true" : "false",
                    IFormattable formatted => formatted.ToString(null, CultureInfo.InvariantCulture),
                    _ => null,
                };
                if (text is null)
                {
                    continue;
                }

                switch (name.ToLowerInvariant())
                {
                    case "class":
                        cssClass = text;
                        break;
                    case "style":
                        style = text;
                        break;
                    case "name":
                        nameAttribute = text;
                        break;
                    default:
                        attributes[name] = text;
                        break;
                }
            }
        }

        var field = FieldIdentifier.Create(ValueExpression!);
        var validationClass = EditContext?.FieldCssClass(field);
        var formError = EditContext?.GetValidationMessages(field).FirstOrDefault();
        var error = EditContext is null ? Error : formError is not null;
        var errorText = EditContext is null ? ErrorText : formError ?? "";
        var classes = string.IsNullOrEmpty(cssClass) ? validationClass
            : string.IsNullOrEmpty(validationClass) ? cssClass : cssClass + " " + validationClass;
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteString("class", classes ?? "");
            json.WriteString("style", style ?? "");
            json.WriteStartObject("attributes");
            foreach (var (name, text) in attributes)
            {
                json.WriteString(name, text);
            }

            json.WriteEndObject();
            json.WriteStartObject("properties");
            WritePresentationProperties(json, error, errorText);
            json.WriteString("name", nameAttribute ?? DefaultHtmlName());
            json.WriteEndObject();
            json.WriteStartArray("events");
            json.WriteEndArray();
            WritePresentationSlots(json);
            if (OnMdInput.HasDelegate)
            {
                json.WriteBoolean("notifyInput", true);
            }

            switch (UpdateOn)
            {
                case MdTextFieldUpdateOn.Input:
                    break;
                case MdTextFieldUpdateOn.Change:
                    json.WriteString("updateOn", "change");
                    break;
                default:
                    throw new ArgumentOutOfRangeException(nameof(UpdateOn));
            }

            json.WriteEndObject();
        }

        using var document = JsonDocument.Parse(buffer.WrittenMemory);
        return document.RootElement.Clone();
    }

    private string DefaultHtmlName()
    {
        // A model accessor such as GetModel().Name can identify a Blazor
        // field even when the framework cannot format it as a posted name.
        // Applications that need a posted field name can supply it explicitly.
        return MemberIdentityPath.Read(ValueExpression) is not null ? NameAttributeValue : "";
    }

    private static void WriteLiteral(Utf8JsonWriter json, string name, object value)
    {
        switch (value)
        {
            case string text:
                json.WriteString(name, text);
                break;
            case bool flag:
                json.WriteBoolean(name, flag);
                break;
            default:
                throw new ArgumentException("Core enum literals must be strings or booleans.", nameof(value));
        }
    }

    private Task DispatchCommand(CommandMessage command) =>
        command.ChildKey is null && Member(command.Payload, "detail") is { ValueKind: not JsonValueKind.Undefined } detail
            ? command.Name switch
            {
                "mdChange" when ReadText(detail) is { } value => OnMdChange.InvokeAsync(new() { Value = value }),
                "mdClear" when detail.ValueKind == JsonValueKind.Null => OnMdClear.InvokeAsync(new()),
                "mdPasswordToggle" when ReadBoolean(detail, "visible") is { } visible =>
                    OnMdPasswordToggle.InvokeAsync(new() { Visible = visible }),
                _ => Task.CompletedTask,
            }
            : Task.CompletedTask;

    private Task DispatchNotification(NotificationMessage notification) =>
        notification.ChildKey is null && Member(notification.Payload, "detail") is { ValueKind: not JsonValueKind.Undefined } detail
            ? notification.Name switch
            {
                "mdInput" when ReadText(detail) is { } value => OnMdInput.InvokeAsync(new() { Value = value }),
                "mdSearch" when ReadText(detail) is { } value => OnMdSearch.InvokeAsync(new() { Value = value }),
                "mdSpeechResult" when ReadText(detail, "transcript") is { } transcript
                    && ReadBoolean(detail, "listening") is { } listening =>
                    OnMdSpeechResult.InvokeAsync(new() { Transcript = transcript, Listening = listening }),
                "mdValidityChange" when ReadValidity(detail) is { } validity => OnMdValidityChange.InvokeAsync(validity),
                _ => Task.CompletedTask,
            }
            : Task.CompletedTask;

    private static JsonElement Member(JsonElement detail, string name) =>
        detail.ValueKind == JsonValueKind.Object && detail.TryGetProperty(name, out var member) ? member : default;

    private static string? ReadText(JsonElement value) => value.ValueKind == JsonValueKind.String ? value.GetString() : null;

    private static string? ReadText(JsonElement detail, string name) => ReadText(Member(detail, name));

    private static bool? ReadBoolean(JsonElement detail, string name) => Member(detail, name).ValueKind switch
    {
        JsonValueKind.True => true,
        JsonValueKind.False => false,
        _ => null,
    };

    private static MdTextFieldValidityChangeEventArgs? ReadValidity(JsonElement detail)
    {
        var flags = Member(detail, "flags");
        if (ReadBoolean(detail, "valid") is not { } valid || ReadText(detail, "validationMessage") is not { } message ||
            flags.ValueKind != JsonValueKind.Object)
        {
            return null;
        }

        var values = new Dictionary<string, bool>(StringComparer.Ordinal);
        foreach (var flag in flags.EnumerateObject())
        {
            if (flag.Value.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
            {
                return null;
            }

            values[flag.Name] = flag.Value.GetBoolean();
        }

        return new() { Valid = valid, ValidationMessage = message, Flags = values };
    }
}
