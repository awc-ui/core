// Offline Razor documentation snapshot from the reviewed Blazor 2.1.2 release.
// Sources: apps/test-blazor/server/Components/Playground/PlaygroundCatalog.cs and
// packages/blazor/src/Awc.Blazor/Components (generated and handwritten declarations).
// Refresh: python3 scripts/build-blazor-docs.py --source /path/to/reviewed-release/core
// Catalog SHA-256: 743dba29f9eacea6a590cb3f5fbab0ddf9ce40a380df1ac22d93965f332896f7
export const blazorDocumentationVersion = "2.1.2";
export const blazorComponents = {
  "awc-text-field": {
    "name": "MdTextField",
    "referenceType": "MdTextField",
    "label": "Text Field",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTextField Label=\"Project name\" @bind-Value=\"_name\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_name)</output>\n\n@code {\n    private string _name = \"Aurora\";\n}",
    "parameters": {
      "Value": "string",
      "ValueChanged": "EventCallback<string>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<string>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "AppearFocused": "bool",
      "AutoCapitalize": "string",
      "Autocomplete": "string",
      "ChipsWrap": "bool",
      "Clearable": "MdTextFieldClearable?",
      "Debounce": "int",
      "Density": "int",
      "Disabled": "bool",
      "EnterKeyHint": "string",
      "Error": "bool",
      "ErrorText": "string",
      "FocusBorderWidth": "double",
      "FormatOn": "MdTextFieldFormatOn",
      "HidePasswordLabel": "string",
      "InputAriaAutocomplete": "MdTextFieldInputAriaAutocomplete?",
      "InputExpanded": "bool",
      "InputMode": "string",
      "InputRole": "MdTextFieldInputRole?",
      "Label": "string",
      "Max": "string?",
      "MaxLength": "int?",
      "Min": "string?",
      "MinLength": "int?",
      "Multiline": "MdTextFieldMultiline?",
      "PasswordToggle": "MdTextFieldPasswordToggle?",
      "Pattern": "string",
      "Placeholder": "string",
      "PrefixText": "string",
      "ReadOnly": "bool",
      "Required": "bool",
      "ReserveSupportingSpace": "bool",
      "Restrict": "string",
      "Rows": "int?",
      "ShowPasswordLabel": "string",
      "SpeechLang": "string",
      "SpeechToText": "MdTextFieldSpeechToText?",
      "Spellcheck": "bool",
      "Step": "string?",
      "SuffixText": "string",
      "SupportingText": "string",
      "Throttle": "int",
      "Type": "string",
      "Variant": "MdTextFieldVariant",
      "ClearIcon": "string?",
      "ErrorIcon": "string?",
      "LeadingIcon": "string?",
      "PasswordToggleIcon": "string?",
      "SpeechIcon": "string?",
      "TrailingIcon": "string?",
      "OnMdChange": "EventCallback<MdTextFieldChangeEventArgs>",
      "OnMdClear": "EventCallback<MdTextFieldClearEventArgs>",
      "OnMdInput": "EventCallback<MdTextFieldInputEventArgs>",
      "OnMdPasswordToggle": "EventCallback<MdTextFieldPasswordToggleEventArgs>",
      "OnMdSearch": "EventCallback<MdTextFieldSearchEventArgs>",
      "OnMdSpeechResult": "EventCallback<MdTextFieldSpeechResultEventArgs>",
      "OnMdValidityChange": "EventCallback<MdTextFieldValidityChangeEventArgs>",
      "UpdateOn": "MdTextFieldUpdateOn",
      "EmptyCommitsNull": "bool",
      "ValueContract": "MdValueContract<string?>?",
      "Sensitive": "bool",
      "DraftRecoveryScope": "string?"
    },
    "enums": {
      "MdTextFieldClearable": {
        "external": "External",
        "internal": "Internal"
      },
      "MdTextFieldFormatOn": {
        "blur": "Blur",
        "input": "Input"
      },
      "MdTextFieldInputAriaAutocomplete": {
        "both": "Both",
        "inline": "Inline",
        "list": "List",
        "none": "None"
      },
      "MdTextFieldInputRole": {
        "combobox": "Combobox"
      },
      "MdTextFieldMultiline": {
        "auto-grow": "AutoGrow",
        "fixed": "Fixed"
      },
      "MdTextFieldPasswordToggle": {
        "external": "External",
        "internal": "Internal"
      },
      "MdTextFieldSpeechToText": {
        "external": "External",
        "internal": "Internal"
      },
      "MdTextFieldVariant": {
        "filled": "Filled",
        "outlined": "Outlined"
      }
    },
    "slots": {
      "clearable": "Clearable",
      "inputAriaAutocomplete": "InputAriaAutocomplete",
      "inputRole": "InputRole",
      "multiline": "Multiline",
      "passwordToggle": "PasswordToggle",
      "speechToText": "SpeechToText",
      "clear-icon": "ClearIcon",
      "error-icon": "ErrorIcon",
      "leading-icon": "LeadingIcon",
      "password-toggle-icon": "PasswordToggleIcon",
      "speech-icon": "SpeechIcon",
      "trailing-icon": "TrailingIcon"
    },
    "methods": {
      "checkValidity": {
        "name": "CheckValidityAsync",
        "returnType": "Task<bool>",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "reportValidity": {
        "name": "ReportValidityAsync",
        "returnType": "Task<bool>",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "select": {
        "name": "SelectAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "setCustomValidity": {
        "name": "SetCustomValidityAsync",
        "returnType": "Task",
        "parameters": "string message, CancellationToken cancellationToken = default"
      },
      "setFocus": {
        "name": "FocusAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {
      "MdTextFieldChangeEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdTextFieldChangeEventArgs : EventArgs\n{\n    public required string Value { get; init; }\n}"
      },
      "MdTextFieldClearEventArgs": {
        "fields": [],
        "declaration": "public sealed class MdTextFieldClearEventArgs : EventArgs\n{\n}"
      },
      "MdTextFieldInputEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdTextFieldInputEventArgs : EventArgs\n{\n    public required string Value { get; init; }\n}"
      },
      "MdTextFieldPasswordToggleEventArgs": {
        "fields": [
          {
            "type": "bool",
            "name": "Visible"
          }
        ],
        "declaration": "public sealed class MdTextFieldPasswordToggleEventArgs : EventArgs\n{\n    public required bool Visible { get; init; }\n}"
      },
      "MdTextFieldSearchEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdTextFieldSearchEventArgs : EventArgs\n{\n    public required string Value { get; init; }\n}"
      },
      "MdTextFieldSpeechResultEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Transcript"
          },
          {
            "type": "bool",
            "name": "Listening"
          }
        ],
        "declaration": "public sealed class MdTextFieldSpeechResultEventArgs : EventArgs\n{\n    public required string Transcript { get; init; }\n    public required bool Listening { get; init; }\n}"
      },
      "MdTextFieldValidityChangeEventArgs": {
        "fields": [
          {
            "type": "bool",
            "name": "Valid"
          },
          {
            "type": "string",
            "name": "ValidationMessage"
          },
          {
            "type": "IReadOnlyDictionary<string, bool>",
            "name": "Flags"
          }
        ],
        "declaration": "public sealed class MdTextFieldValidityChangeEventArgs : EventArgs\n{\n    public required bool Valid { get; init; }\n    public required string ValidationMessage { get; init; }\n    public required IReadOnlyDictionary<string, bool> Flags { get; init; }\n}"
      }
    },
    "bindings": {
      "Value": {
        "field": "_name",
        "type": "string",
        "declaration": "private string _name = \"Aurora\";"
      }
    },
    "propertyAliases": {
      "value": "Value"
    }
  },
  "awc-checkbox": {
    "name": "MdCheckbox",
    "referenceType": "MdCheckbox",
    "label": "Checkbox",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdCheckbox Label=\"Receive updates\" @bind-Value=\"_checked\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_checked)</output>\n\n@code {\n    private bool _checked = true;\n}",
    "parameters": {
      "Value": "bool",
      "ValueChanged": "EventCallback<bool>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<bool>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Density": "int",
      "Disabled": "bool",
      "Error": "bool",
      "ErrorText": "string",
      "Indeterminate": "bool",
      "Required": "bool",
      "SoftDisabled": "bool",
      "SupportingText": "string",
      "SubmissionValue": "string",
      "ValueMissingLabel": "string",
      "OnMdChange": "EventCallback<MdCheckboxChangeEventArgs>",
      "OnMdValidityChange": "EventCallback<MdCheckboxValidityChangeEventArgs>",
      "Label": "string",
      "IndeterminateChanged": "EventCallback<bool>"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {
      "MdCheckboxChangeEventArgs": {
        "fields": [
          {
            "type": "bool",
            "name": "Checked"
          },
          {
            "type": "bool",
            "name": "Indeterminate"
          }
        ],
        "declaration": "public sealed class MdCheckboxChangeEventArgs : EventArgs\n{\n    public required bool Checked { get; init; }\n    public required bool Indeterminate { get; init; }\n}"
      },
      "MdCheckboxValidityChangeEventArgs": {
        "fields": [
          {
            "type": "bool",
            "name": "Valid"
          },
          {
            "type": "string",
            "name": "ValidationMessage"
          },
          {
            "type": "IReadOnlyDictionary<string, bool>",
            "name": "Flags"
          }
        ],
        "declaration": "public sealed class MdCheckboxValidityChangeEventArgs : EventArgs\n{\n    public required bool Valid { get; init; }\n    public required string ValidationMessage { get; init; }\n    public required IReadOnlyDictionary<string, bool> Flags { get; init; }\n}"
      }
    },
    "bindings": {
      "Value": {
        "field": "_checked",
        "type": "bool",
        "declaration": "private bool _checked = true;"
      }
    },
    "propertyAliases": {
      "checked": "Value",
      "value": "SubmissionValue"
    }
  },
  "awc-switch": {
    "name": "MdSwitch",
    "referenceType": "MdSwitch",
    "label": "Switch",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdSwitch aria-label=\"Notifications\" @bind-Value=\"_enabled\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_enabled)</output>\n\n@code {\n    private bool _enabled = true;\n}",
    "parameters": {
      "Value": "bool",
      "ValueChanged": "EventCallback<bool>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<bool>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Density": "int",
      "Disabled": "bool",
      "Icons": "bool",
      "Required": "bool",
      "SelectedIcon": "string",
      "ShowOnlySelectedIcon": "bool",
      "SoftDisabled": "bool",
      "UnselectedIcon": "string",
      "SubmissionValue": "string",
      "ValueMissingLabel": "string"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {
      "Value": {
        "field": "_enabled",
        "type": "bool",
        "declaration": "private bool _enabled = true;"
      }
    },
    "propertyAliases": {
      "selected": "Value",
      "value": "SubmissionValue"
    }
  },
  "awc-select": {
    "name": "MdSelect",
    "referenceType": "MdSelect<string>",
    "label": "Select",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdSelect TValue=\"string\" Label=\"Region\" @bind-Value=\"_region\">\n    <MdSelectOption Value=\"west\" Label=\"West\" />\n    <MdSelectOption Value=\"east\" Label=\"East\" />\n</MdSelect>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_region)</output>\n\n@code {\n    private string _region = \"west\";\n}",
    "parameters": {
      "Value": "TValue",
      "ValueChanged": "EventCallback<TValue>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<TValue>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "ClearIcon": "string",
      "ClearLabel": "string",
      "Clearable": "bool",
      "Density": "int",
      "Disabled": "bool",
      "DropdownIcon": "string",
      "Error": "bool",
      "ErrorText": "string",
      "FilterLabel": "string",
      "FilterMode": "MdSelectFilterMode",
      "Filterable": "bool",
      "FullWidth": "bool",
      "Label": "string",
      "Loading": "bool",
      "LoadingText": "string",
      "MatchTriggerWidth": "bool",
      "MaxHeight": "string?",
      "NoOptionsText": "string",
      "NoResultsText": "string",
      "Open": "bool",
      "Placeholder": "string",
      "Placement": "MdSelectPlacement",
      "Required": "bool",
      "ReserveSupportingSpace": "bool",
      "RowHeight": "double?",
      "SearchPlaceholder": "string",
      "SearchingLabel": "string",
      "SupportingText": "string",
      "ValueMissingLabel": "string",
      "Variant": "MdSelectVariant",
      "Virtualize": "MdSelectVirtualize",
      "OnMdChange": "EventCallback<MdSelectChangeEventArgs>",
      "OnMdClose": "EventCallback<MdSelectCloseEventArgs>",
      "OnMdOpen": "EventCallback<MdSelectOpenEventArgs>",
      "OnMdValidityChange": "EventCallback<MdSelectValidityChangeEventArgs>",
      "ChildContent": "RenderFragment?",
      "Options": "IReadOnlyList<MdSelectOptionData<TValue>>?",
      "UnavailableOptionMessage": "string"
    },
    "enums": {
      "MdSelectFilterMode": {
        "fuzzy": "Fuzzy",
        "prefix": "Prefix",
        "substring": "Substring"
      },
      "MdSelectPlacement": {
        "bottom-end": "BottomEnd",
        "bottom-start": "BottomStart",
        "top-end": "TopEnd",
        "top-start": "TopStart"
      },
      "MdSelectVariant": {
        "filled": "Filled",
        "outlined": "Outlined"
      },
      "MdSelectVirtualize": {
        "always": "Always",
        "auto": "Auto",
        "never": "Never"
      }
    },
    "slots": {},
    "methods": {
      "checkValidity": {
        "name": "CheckValidityAsync",
        "returnType": "Task<bool>",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "close": {
        "name": "CloseAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "focusTrigger": {
        "name": "FocusAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "reportValidity": {
        "name": "ReportValidityAsync",
        "returnType": "Task<bool>",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "setCustomValidity": {
        "name": "SetCustomValidityAsync",
        "returnType": "Task",
        "parameters": "string message, CancellationToken cancellationToken = default"
      },
      "show": {
        "name": "ShowAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {
      "MdSelectChangeEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdSelectChangeEventArgs : EventArgs\n{\n    public required string Value { get; init; }\n}"
      },
      "MdSelectCloseEventArgs": {
        "fields": [],
        "declaration": "public sealed class MdSelectCloseEventArgs : EventArgs\n{\n}"
      },
      "MdSelectOpenEventArgs": {
        "fields": [],
        "declaration": "public sealed class MdSelectOpenEventArgs : EventArgs\n{\n}"
      },
      "MdSelectValidityChangeEventArgs": {
        "fields": [
          {
            "type": "bool",
            "name": "Valid"
          },
          {
            "type": "string",
            "name": "ValidationMessage"
          },
          {
            "type": "IReadOnlyDictionary<string, bool>",
            "name": "Flags"
          }
        ],
        "declaration": "public sealed class MdSelectValidityChangeEventArgs : EventArgs\n{\n    public required bool Valid { get; init; }\n    public required string ValidationMessage { get; init; }\n    public required IReadOnlyDictionary<string, bool> Flags { get; init; }\n}"
      }
    },
    "bindings": {
      "Value": {
        "field": "_region",
        "type": "string",
        "declaration": "private string _region = \"west\";"
      }
    },
    "propertyAliases": {
      "value": "Value"
    }
  },
  "awc-select-option": {
    "name": "MdSelectOption",
    "referenceType": "MdSelectOption",
    "label": "Select Option",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdSelect TValue=\"string\" Label=\"Region\" @bind-Value=\"_region\">\n    <MdSelectOption Value=\"west\" Label=\"West\" />\n    <MdSelectOption Value=\"east\" Label=\"East\" />\n</MdSelect>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_region)</output>\n\n@code {\n    private string _region = \"west\";\n}",
    "parameters": {
      "Disabled": "bool",
      "Icon": "string",
      "IconColor": "string",
      "Label": "string",
      "Selected": "bool",
      "SupportingText": "string",
      "Value": "string",
      "Key": "string?"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-multi-select": {
    "name": "MdMultiSelect",
    "referenceType": "MdMultiSelect",
    "label": "Multi Select",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdMultiSelect Label=\"Skills\" @bind-Value=\"_skills\">\n    <MdSelectOption Value=\"design\" Label=\"Design\" />\n    <MdSelectOption Value=\"code\" Label=\"Code\" />\n</MdMultiSelect>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(string.Join(\", \", _skills))</output>\n\n@code {\n    private string[] _skills = [\"design\"];\n}",
    "parameters": {
      "Value": "string[]",
      "ValueChanged": "EventCallback<string[]>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<string[]>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "ChipOverflow": "MdMultiSelectChipOverflow",
      "ChipPosition": "MdMultiSelectChipPosition",
      "ClearIcon": "string",
      "ClearLabel": "string",
      "Clearable": "bool",
      "Density": "int",
      "Disabled": "bool",
      "DisplayMode": "MdMultiSelectDisplayMode",
      "DropdownIcon": "string",
      "Error": "bool",
      "ErrorText": "string",
      "FilterLabel": "string",
      "FilterMode": "MdMultiSelectFilterMode",
      "Filterable": "bool",
      "Label": "string",
      "Loading": "bool",
      "LoadingText": "string",
      "MatchTriggerWidth": "bool",
      "MaxHeight": "double?",
      "MaxSelected": "double",
      "Name": "string",
      "NoOptionsText": "string",
      "NoResultsText": "string",
      "Open": "bool",
      "Options": "IReadOnlyList<MdMultiSelectOptionData>",
      "Placeholder": "string",
      "Placement": "MdMultiSelectPlacement",
      "Required": "bool",
      "ReserveSupportingSpace": "bool",
      "RowHeight": "double?",
      "SearchPlaceholder": "string",
      "SearchingLabel": "string",
      "SelectAllLabel": "string",
      "ShowSelectAll": "bool",
      "SoftDisabled": "bool",
      "SupportingText": "string",
      "Trigger": "MdMultiSelectTrigger",
      "TriggerIcon": "string",
      "TriggerLabel": "string",
      "ValueMissingLabel": "string",
      "Variant": "MdMultiSelectVariant",
      "Virtualize": "MdMultiSelectVirtualize",
      "ChildContent": "RenderFragment?",
      "Role": "string?"
    },
    "enums": {
      "MdMultiSelectChipOverflow": {
        "count": "Count",
        "wrap": "Wrap"
      },
      "MdMultiSelectChipPosition": {
        "bottom": "Bottom",
        "left": "Left",
        "right": "Right",
        "top": "Top"
      },
      "MdMultiSelectDisplayMode": {
        "chips": "Chips",
        "chips-inline": "ChipsInline",
        "count": "Count",
        "text": "Text"
      },
      "MdMultiSelectFilterMode": {
        "fuzzy": "Fuzzy",
        "prefix": "Prefix",
        "substring": "Substring"
      },
      "MdMultiSelectPlacement": {
        "bottom-end": "BottomEnd",
        "bottom-start": "BottomStart",
        "top-end": "TopEnd",
        "top-start": "TopStart"
      },
      "MdMultiSelectTrigger": {
        "button": "Button",
        "field": "Field"
      },
      "MdMultiSelectVariant": {
        "filled": "Filled",
        "outlined": "Outlined"
      },
      "MdMultiSelectVirtualize": {
        "always": "Always",
        "auto": "Auto",
        "never": "Never"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {
      "Value": {
        "field": "_skills",
        "type": "string[]",
        "declaration": "private string[] _skills = [\"design\"];"
      }
    },
    "propertyAliases": {
      "value": "Value"
    }
  },
  "awc-autocomplete": {
    "name": "MdAutocomplete",
    "referenceType": "MdAutocomplete",
    "label": "Autocomplete",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdAutocomplete Label=\"City\" Options=\"_cities\" @bind-Value=\"_city\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_city)</output>\n\n@code {\n    private string _city = \"bos\";\n    private readonly MdSelectOptionData<string>[] _cities = [new(\"bos\") { Label = \"Boston\" }, new(\"sea\") { Label = \"Seattle\" }];\n}",
    "parameters": {
      "Value": "string",
      "ValueChanged": "EventCallback<string>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<string>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "ChipPosition": "MdAutocompleteChipPosition",
      "ClearIcon": "string",
      "ClearOnBlur": "bool",
      "Clearable": "bool",
      "Density": "int",
      "DisableCloseOnSelect": "bool",
      "Disabled": "bool",
      "DropdownIcon": "string",
      "Error": "bool",
      "ErrorText": "string",
      "FilterMode": "MdAutocompleteFilterMode",
      "FreeSolo": "bool",
      "InputValue": "string",
      "Label": "string",
      "LimitResults": "int",
      "Loading": "bool",
      "LoadingText": "string",
      "MatchTriggerWidth": "bool",
      "MaxHeight": "double?",
      "MaxSelected": "double",
      "Multiple": "bool",
      "NoOptionsText": "string",
      "NoResultsText": "string",
      "Open": "bool",
      "Placeholder": "string",
      "Placement": "MdAutocompletePlacement",
      "Required": "bool",
      "ReserveSupportingSpace": "bool",
      "RowHeight": "double?",
      "SoftDisabled": "bool",
      "StatusTemplate": "string",
      "SupportingText": "string",
      "ValueMissingLabel": "string",
      "Variant": "MdAutocompleteVariant",
      "Virtualize": "MdAutocompleteVirtualize",
      "OnMdChange": "EventCallback<MdAutocompleteChangeEventArgs>",
      "OnMdClear": "EventCallback<MdAutocompleteClearEventArgs>",
      "OnMdClose": "EventCallback<MdAutocompleteCloseEventArgs>",
      "OnMdInput": "EventCallback<MdAutocompleteInputEventArgs>",
      "OnMdOpen": "EventCallback<MdAutocompleteOpenEventArgs>",
      "OnMdValidityChange": "EventCallback<MdAutocompleteValidityChangeEventArgs>",
      "Options": "IReadOnlyList<MdSelectOptionData<string>>",
      "Values": "IReadOnlyList<string>",
      "ValuesChanged": "EventCallback<IReadOnlyList<string>>"
    },
    "enums": {
      "MdAutocompleteChipPosition": {
        "below": "Below",
        "inline": "Inline",
        "left": "Left",
        "right": "Right",
        "top": "Top"
      },
      "MdAutocompleteFilterMode": {
        "fuzzy": "Fuzzy",
        "prefix": "Prefix",
        "substring": "Substring"
      },
      "MdAutocompletePlacement": {
        "bottom-end": "BottomEnd",
        "bottom-start": "BottomStart",
        "top-end": "TopEnd",
        "top-start": "TopStart"
      },
      "MdAutocompleteVariant": {
        "filled": "Filled",
        "outlined": "Outlined"
      },
      "MdAutocompleteVirtualize": {
        "always": "Always",
        "auto": "Auto",
        "never": "Never"
      }
    },
    "slots": {},
    "methods": {
      "checkValidity": {
        "name": "CheckValidityAsync",
        "returnType": "Task<bool>",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "closeMenu": {
        "name": "CloseAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "focusInput": {
        "name": "FocusAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "reportValidity": {
        "name": "ReportValidityAsync",
        "returnType": "Task<bool>",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "setCustomValidity": {
        "name": "SetCustomValidityAsync",
        "returnType": "Task",
        "parameters": "string message, CancellationToken cancellationToken = default"
      },
      "showMenu": {
        "name": "ShowAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {
      "MdAutocompleteChangeEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdAutocompleteChangeEventArgs : EventArgs\n{\n    public required string Value { get; init; }\n}"
      },
      "MdAutocompleteClearEventArgs": {
        "fields": [],
        "declaration": "public sealed class MdAutocompleteClearEventArgs : EventArgs\n{\n}"
      },
      "MdAutocompleteCloseEventArgs": {
        "fields": [],
        "declaration": "public sealed class MdAutocompleteCloseEventArgs : EventArgs\n{\n}"
      },
      "MdAutocompleteInputEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdAutocompleteInputEventArgs : EventArgs\n{\n    public required string Value { get; init; }\n}"
      },
      "MdAutocompleteOpenEventArgs": {
        "fields": [],
        "declaration": "public sealed class MdAutocompleteOpenEventArgs : EventArgs\n{\n}"
      },
      "MdAutocompleteValidityChangeEventArgs": {
        "fields": [
          {
            "type": "bool",
            "name": "Valid"
          },
          {
            "type": "string",
            "name": "ValidationMessage"
          },
          {
            "type": "IReadOnlyDictionary<string, bool>",
            "name": "Flags"
          }
        ],
        "declaration": "public sealed class MdAutocompleteValidityChangeEventArgs : EventArgs\n{\n    public required bool Valid { get; init; }\n    public required string ValidationMessage { get; init; }\n    public required IReadOnlyDictionary<string, bool> Flags { get; init; }\n}"
      }
    },
    "bindings": {
      "Value": {
        "field": "_city",
        "type": "string",
        "declaration": "private string _city = \"bos\";"
      }
    },
    "propertyAliases": {
      "value": "Value"
    }
  },
  "awc-search": {
    "name": "MdSearch",
    "referenceType": "MdSearch",
    "label": "Search",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdSearch InputAriaLabel=\"Search projects\" Debounce=\"100\" @bind-Value=\"_query\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_query)</output>\n\n@code {\n    private string _query = \"\";\n}",
    "parameters": {
      "Value": "string",
      "ValueChanged": "EventCallback<string>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<string>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "AnnounceResults": "bool",
      "Debounce": "int",
      "Density": "int",
      "Disabled": "bool",
      "DismissOnOutsideClick": "bool",
      "Elevation": "int",
      "EscapeCloses": "bool",
      "FullWidth": "bool",
      "InitialFocus": "MdSearchInitialFocus",
      "InputAriaLabel": "string",
      "Layout": "MdSearchLayout",
      "LeadingIcon": "string",
      "Loading": "bool",
      "LoadingLabel": "string",
      "MaxBlockSize": "string",
      "NoResultsLabel": "string",
      "Open": "bool",
      "OpenLeadingIcon": "string?",
      "Placeholder": "string",
      "ResultsLabel": "string",
      "ScrollShadow": "bool",
      "ShowClearButton": "bool",
      "Throttle": "double",
      "Trigger": "MdSearchTrigger?",
      "TriggerFor": "string",
      "TriggerIcon": "string",
      "Variant": "MdSearchVariant",
      "VoiceSearch": "bool",
      "OnMdChange": "EventCallback<MdSearchChangeEventArgs>",
      "OnMdSearch": "EventCallback<MdSearchSearchEventArgs>",
      "OnMdSubmit": "EventCallback<MdSearchSubmitEventArgs>"
    },
    "enums": {
      "MdSearchInitialFocus": {
        "auto": "Auto",
        "input": "Input",
        "leading": "Leading"
      },
      "MdSearchLayout": {
        "docked": "Docked",
        "full-screen": "FullScreen"
      },
      "MdSearchTrigger": {
        "bar": "Bar",
        "icon": "Icon"
      },
      "MdSearchVariant": {
        "contained": "Contained",
        "divided": "Divided"
      }
    },
    "slots": {
      "trigger": "Trigger"
    },
    "methods": {
      "close": {
        "name": "CloseAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "focusInput": {
        "name": "FocusAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "show": {
        "name": "ShowAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "toggle": {
        "name": "ToggleAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "whenClosed": {
        "name": "WhenClosedAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {
      "MdSearchChangeEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdSearchChangeEventArgs : EventArgs\n{\n    public required string Value { get; init; }\n}"
      },
      "MdSearchSearchEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdSearchSearchEventArgs : EventArgs\n{\n    public required string Value { get; init; }\n}"
      },
      "MdSearchSubmitEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdSearchSubmitEventArgs : EventArgs\n{\n    public required string Value { get; init; }\n}"
      }
    },
    "bindings": {
      "Value": {
        "field": "_query",
        "type": "string",
        "declaration": "private string _query = \"\";"
      }
    },
    "propertyAliases": {
      "value": "Value"
    }
  },
  "awc-number-field": {
    "name": "MdNumberField",
    "referenceType": "MdNumberField<double?>",
    "label": "Number Field",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdNumberField TValue=\"double?\" Label=\"Weight\" Locale=\"en-US\" @bind-Value=\"_weight\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_weight)</output>\n\n@code {\n    private double? _weight = 1.5;\n}",
    "parameters": {
      "Value": "TValue",
      "ValueChanged": "EventCallback<TValue>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<TValue>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "AllowOutOfRange": "bool",
      "AllowWheelScrub": "bool",
      "DecrementLabel": "string",
      "Density": "int",
      "Disabled": "bool",
      "FormatOptions": "string?",
      "IncrementLabel": "string",
      "Label": "string",
      "LargeStep": "double",
      "Locale": "string",
      "Max": "double?",
      "Min": "double?",
      "Placeholder": "string",
      "ReadOnly": "bool",
      "Required": "bool",
      "ReserveSupportingSpace": "bool",
      "SmallStep": "double",
      "SnapOnStep": "bool",
      "Step": "double",
      "Steppers": "MdNumberFieldSteppers",
      "SupportingText": "string",
      "ValueMissingLabel": "string",
      "Variant": "MdNumberFieldVariant"
    },
    "enums": {
      "MdNumberFieldSteppers": {
        "inline": "Inline",
        "none": "None",
        "split": "Split"
      },
      "MdNumberFieldVariant": {
        "filled": "Filled",
        "outlined": "Outlined"
      }
    },
    "slots": {},
    "methods": {
      "select": {
        "name": "SelectAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "setFocus": {
        "name": "FocusAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {},
    "bindings": {
      "Value": {
        "field": "_weight",
        "type": "double?",
        "declaration": "private double? _weight = 1.5;"
      }
    },
    "propertyAliases": {
      "value": "Value"
    }
  },
  "awc-slider": {
    "name": "MdSlider",
    "referenceType": "MdSlider<double>",
    "label": "Slider",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdSlider TValue=\"double\" AriaLabel=\"Volume\" @bind-Value=\"_volume\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_volume)</output>\n\n@code {\n    private double _volume = 35;\n}",
    "parameters": {
      "Value": "TValue",
      "ValueChanged": "EventCallback<TValue>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<TValue>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "AriaLabelEnd": "string",
      "AriaLabelStart": "string",
      "Controlled": "bool",
      "Density": "int",
      "Disabled": "bool",
      "FullHeight": "bool",
      "Icon": "string",
      "InsetIcon": "bool",
      "Labeled": "bool",
      "Max": "double",
      "Min": "double",
      "NameEnd": "string",
      "NameStart": "string",
      "Orientation": "MdSliderOrientation",
      "Range": "bool",
      "Size": "MdSliderSize",
      "AriaLabel": "string",
      "Step": "double",
      "Stops": "bool",
      "ValueEnd": "double",
      "ValueEndText": "string",
      "ValueIndicator": "bool",
      "ValueStart": "double",
      "ValueStartText": "string",
      "ValueText": "string",
      "Variant": "MdSliderVariant",
      "OnMdInput": "EventCallback<MdSliderInputEventArgs>",
      "ValueStartChanged": "EventCallback<double>",
      "ValueEndChanged": "EventCallback<double>"
    },
    "enums": {
      "MdSliderOrientation": {
        "horizontal": "Horizontal",
        "vertical": "Vertical"
      },
      "MdSliderSize": {
        "lg": "Lg",
        "md": "Md",
        "sm": "Sm",
        "xl": "Xl",
        "xs": "Xs"
      },
      "MdSliderVariant": {
        "centered": "Centered",
        "standard": "Standard"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {
      "MdSliderInputEventArgs": {
        "fields": [
          {
            "type": "double",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdSliderInputEventArgs : EventArgs\n{\n    public required double Value { get; init; }\n}"
      }
    },
    "bindings": {
      "Value": {
        "field": "_volume",
        "type": "double",
        "declaration": "private double _volume = 35;"
      }
    },
    "propertyAliases": {
      "sliderAriaLabel": "AriaLabel",
      "value": "Value"
    }
  },
  "awc-rating": {
    "name": "MdRating",
    "referenceType": "MdRating<double>",
    "label": "Rating",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdRating TValue=\"double\" RatingLabel=\"Rate this example\" @bind-Value=\"_rating\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_rating)</output>\n\n@code {\n    private double _rating = 3;\n}",
    "parameters": {
      "Value": "TValue",
      "ValueChanged": "EventCallback<TValue>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<TValue>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "DefaultValue": "double",
      "Density": "int",
      "Disabled": "bool",
      "EmptyIcon": "string",
      "Hover": "MdRatingHover",
      "Icon": "string",
      "Max": "int",
      "OutlineEmpty": "bool",
      "Precision": "double",
      "RatingLabel": "string",
      "ReadOnly": "bool",
      "ShowValueLabel": "bool",
      "Size": "MdRatingSize",
      "SoftDisabled": "bool",
      "OnMdHover": "EventCallback<MdRatingHoverEventArgs>"
    },
    "enums": {
      "MdRatingHover": {
        "off": "Off",
        "preview": "Preview"
      },
      "MdRatingSize": {
        "lg": "Lg",
        "md": "Md",
        "sm": "Sm",
        "xl": "Xl",
        "xs": "Xs"
      }
    },
    "slots": {},
    "methods": {
      "focusRating": {
        "name": "FocusAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {
      "MdRatingHoverEventArgs": {
        "fields": [
          {
            "type": "double?",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdRatingHoverEventArgs : EventArgs\n{\n    public required double? Value { get; init; }\n}"
      }
    },
    "bindings": {
      "Value": {
        "field": "_rating",
        "type": "double",
        "declaration": "private double _rating = 3;"
      }
    },
    "propertyAliases": {
      "readonly": "ReadOnly",
      "value": "Value"
    }
  },
  "awc-radio": {
    "name": "MdRadio",
    "referenceType": "MdRadio",
    "label": "Radio",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdRadioGroup Name=\"delivery\" @bind-Value=\"_delivery\" aria-label=\"Delivery speed\">\n    <MdRadio Key=\"standard\" SubmissionValue=\"standard\" aria-label=\"Standard delivery\" />\n    <MdRadio Key=\"express\" SubmissionValue=\"express\" aria-label=\"Express delivery\" />\n</MdRadioGroup>\n<p class=\"example-hint\">Standard / Express</p>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_delivery)</output>\n\n@code {\n    private string? _delivery = \"standard\";\n}",
    "parameters": {
      "Value": "bool",
      "ValueChanged": "EventCallback<bool>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<bool>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Density": "int",
      "Disabled": "bool",
      "Name": "string",
      "Required": "bool",
      "SoftDisabled": "bool",
      "SubmissionValue": "string",
      "ValueMissingLabel": "string",
      "OnMdBlur": "EventCallback",
      "OnMdChange": "EventCallback<MdRadioChangeEventArgs>",
      "OnMdFocus": "EventCallback",
      "OnMdValidityChange": "EventCallback<MdRadioValidityChangeEventArgs>",
      "Key": "string?"
    },
    "enums": {},
    "slots": {},
    "methods": {
      "checkValidity": {
        "name": "CheckValidityAsync",
        "returnType": "Task<bool>",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "reportValidity": {
        "name": "ReportValidityAsync",
        "returnType": "Task<bool>",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "select": {
        "name": "SelectAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "setBlur": {
        "name": "BlurAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "setCustomValidity": {
        "name": "SetCustomValidityAsync",
        "returnType": "Task",
        "parameters": "string message, CancellationToken cancellationToken = default"
      },
      "setFocus": {
        "name": "FocusAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {
      "MdRadioChangeEventArgs": {
        "fields": [
          {
            "type": "bool",
            "name": "Checked"
          },
          {
            "type": "string",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdRadioChangeEventArgs : EventArgs\n{\n    public required bool Checked { get; init; }\n    public required string Value { get; init; }\n}"
      },
      "MdRadioValidityChangeEventArgs": {
        "fields": [
          {
            "type": "bool",
            "name": "Valid"
          },
          {
            "type": "string",
            "name": "ValidationMessage"
          },
          {
            "type": "IReadOnlyDictionary<string, bool>",
            "name": "Flags"
          }
        ],
        "declaration": "public sealed class MdRadioValidityChangeEventArgs : EventArgs\n{\n    public required bool Valid { get; init; }\n    public required string ValidationMessage { get; init; }\n    public required IReadOnlyDictionary<string, bool> Flags { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {
      "checked": "Value",
      "value": "SubmissionValue"
    }
  },
  "awc-otp-field": {
    "name": "MdOtpField",
    "referenceType": "MdOtpField",
    "label": "Otp Field",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdOtpField Label=\"Verification code\" Length=\"4\" @bind-Value=\"_otp\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_otp)</output>\n\n@code {\n    private string _otp = \"\";\n}",
    "parameters": {
      "Value": "string",
      "ValueChanged": "EventCallback<string>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<string>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "AutoSubmit": "bool",
      "CellLabelTemplate": "string",
      "Density": "int",
      "Disabled": "bool",
      "GroupSize": "double",
      "InputMode": "string",
      "Label": "string",
      "Length": "int",
      "Mask": "bool",
      "ReadOnly": "bool",
      "Required": "bool",
      "ReserveSupportingSpace": "bool",
      "SupportingText": "string",
      "Transform": "MdOtpFieldTransform",
      "ValidationType": "MdOtpFieldValidationType",
      "ValueMissingLabel": "string",
      "OnMdChange": "EventCallback<MdOtpFieldChangeEventArgs>",
      "OnMdComplete": "EventCallback<MdOtpFieldCompleteEventArgs>"
    },
    "enums": {
      "MdOtpFieldTransform": {
        "none": "None",
        "uppercase": "Uppercase"
      },
      "MdOtpFieldValidationType": {
        "alpha": "Alpha",
        "alphanumeric": "Alphanumeric",
        "none": "None",
        "numeric": "Numeric"
      }
    },
    "slots": {},
    "methods": {
      "setFocus": {
        "name": "FocusAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {
      "MdOtpFieldChangeEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdOtpFieldChangeEventArgs : EventArgs\n{\n    public required string Value { get; init; }\n}"
      },
      "MdOtpFieldCompleteEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdOtpFieldCompleteEventArgs : EventArgs\n{\n    public required string Value { get; init; }\n}"
      }
    },
    "bindings": {
      "Value": {
        "field": "_otp",
        "type": "string",
        "declaration": "private string _otp = \"\";"
      }
    },
    "propertyAliases": {
      "value": "Value"
    }
  },
  "awc-date-picker": {
    "name": "MdDatePicker",
    "referenceType": "MdDatePicker",
    "label": "Date Picker",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdDatePicker Label=\"Delivery date\" Locale=\"en-US\" @bind-Value=\"_date\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_date)</output>\n\n@code {\n    private string _date = \"2026-12-04\";\n}",
    "parameters": {
      "Value": "string",
      "ValueChanged": "EventCallback<string>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<string>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "CalendarIcon": "string",
      "CancelLabel": "string",
      "ChooseMonthAndYearLabel": "string",
      "ChooseMonthLabel": "string",
      "ChooseMonthYearLabel": "string",
      "ChooseYearLabel": "string",
      "ClearLabel": "string",
      "Clearable": "bool",
      "CloseCalendarLabel": "string",
      "CommitOnSelect": "bool",
      "DateSeparator": "string",
      "Density": "int",
      "Disabled": "bool",
      "EnterDatesLabel": "string",
      "FieldVariant": "MdDatePickerFieldVariant",
      "FirstDayOfWeek": "int",
      "Headline": "string",
      "InvalidDateLabel": "string",
      "Label": "string",
      "Locale": "string",
      "Max": "string",
      "Min": "string",
      "NextMonthLabel": "string",
      "NextYearLabel": "string",
      "OkLabel": "string",
      "Open": "bool",
      "OpenCalendarLabel": "string",
      "OutsideClickDismissible": "bool",
      "Placeholder": "string",
      "PreviousMonthLabel": "string",
      "PreviousYearLabel": "string",
      "Required": "bool",
      "ReserveSupportingSpace": "bool",
      "ScrimDismissible": "bool",
      "SelectDateLabel": "string",
      "SupportingText": "string",
      "ToggleCalendarLabel": "string",
      "ToggleTextLabel": "string",
      "ValueMissingLabel": "string",
      "Variant": "MdDatePickerVariant",
      "YearGridLabel": "string"
    },
    "enums": {
      "MdDatePickerFieldVariant": {
        "filled": "Filled",
        "outlined": "Outlined"
      },
      "MdDatePickerVariant": {
        "docked": "Docked",
        "modal": "Modal",
        "modal-input": "ModalInput"
      }
    },
    "slots": {},
    "methods": {
      "close": {
        "name": "CloseAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "focusInput": {
        "name": "FocusAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "show": {
        "name": "ShowAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {},
    "bindings": {
      "Value": {
        "field": "_date",
        "type": "string",
        "declaration": "private string _date = \"2026-12-04\";"
      }
    },
    "propertyAliases": {
      "value": "Value"
    }
  },
  "awc-time-picker": {
    "name": "MdTimePicker",
    "referenceType": "MdTimePicker",
    "label": "Time Picker",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTimePicker Label=\"Delivery time\" @bind-Value=\"_time\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_time)</output>\n\n@code {\n    private string _time = \"09:30\";\n}",
    "parameters": {
      "Value": "string",
      "ValueChanged": "EventCallback<string>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<string>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "AmLabel": "string",
      "CancelLabel": "string",
      "Density": "int",
      "Disabled": "bool",
      "Format": "string",
      "Headline": "string",
      "HeadlineDialLabel": "string",
      "HeadlineInputLabel": "string",
      "HideTrigger": "bool",
      "HourLabel": "string",
      "Label": "string",
      "Max": "string",
      "Min": "string",
      "MinuteLabel": "string",
      "MinuteStep": "int",
      "OkLabel": "string",
      "Open": "bool",
      "Orientation": "MdTimePickerOrientation",
      "PeriodLabel": "string",
      "PeriodLayout": "MdTimePickerPeriodLayout",
      "PmLabel": "string",
      "RangeOutsideLabel": "string",
      "RangeOverflowLabel": "string",
      "RangeUnderflowLabel": "string",
      "Required": "bool",
      "ReserveSupportingSpace": "bool",
      "Responsive": "bool",
      "SupportingText": "string",
      "ToggleDialLabel": "string",
      "ToggleInputLabel": "string",
      "ValueMissingLabel": "string",
      "Variant": "MdTimePickerVariant"
    },
    "enums": {
      "MdTimePickerOrientation": {
        "horizontal": "Horizontal",
        "vertical": "Vertical"
      },
      "MdTimePickerPeriodLayout": {
        "horizontal": "Horizontal",
        "vertical": "Vertical"
      },
      "MdTimePickerVariant": {
        "dial": "Dial",
        "input": "Input"
      }
    },
    "slots": {},
    "methods": {
      "hide": {
        "name": "HideAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "show": {
        "name": "ShowAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {},
    "bindings": {
      "Value": {
        "field": "_time",
        "type": "string",
        "declaration": "private string _time = \"09:30\";"
      }
    },
    "propertyAliases": {
      "value": "Value"
    }
  },
  "awc-color-picker": {
    "name": "MdColorPicker",
    "referenceType": "MdColorPicker",
    "label": "Color Picker",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdColorPicker AriaLabel=\"Accent color\" @bind-Value=\"_color\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_color)</output>\n\n@code {\n    private string _color = \"#6750A4\";\n}",
    "parameters": {
      "Value": "string",
      "ValueChanged": "EventCallback<string>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<string>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Alpha": "bool",
      "AriaLabel": "string",
      "Density": "int",
      "Disabled": "bool",
      "DismissOnOutsideClick": "bool",
      "Format": "MdColorPickerFormat",
      "Locale": "string",
      "Open": "bool",
      "ShowHex": "bool",
      "ShowInputs": "bool",
      "Variant": "MdColorPickerVariant",
      "Presets": "IReadOnlyList<string>"
    },
    "enums": {
      "MdColorPickerFormat": {
        "hex": "Hex",
        "hsl": "Hsl",
        "rgb": "Rgb"
      },
      "MdColorPickerVariant": {
        "inline": "Inline",
        "popover": "Popover"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {
      "Value": {
        "field": "_color",
        "type": "string",
        "declaration": "private string _color = \"#6750A4\";"
      }
    },
    "propertyAliases": {
      "ariaLabelProp": "AriaLabel",
      "value": "Value"
    }
  },
  "awc-transfer-list": {
    "name": "MdTransferList",
    "referenceType": "MdTransferList",
    "label": "Transfer List",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTransferList Items=\"_people\" SourceTitle=\"Available\" TargetTitle=\"Assigned\" Searchable=\"false\" @bind-Value=\"_assigned\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(string.Join(\", \", _assigned))</output>\n\n@code {\n    private string[] _assigned = [\"ada\"];\n    private readonly MdTransferListItem[] _people = [new(\"ada\", \"Ada\"), new(\"grace\", \"Grace\"), new(\"alan\", \"Alan\")];\n}",
    "parameters": {
      "Value": "string[]",
      "ValueChanged": "EventCallback<string[]>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<string[]>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "CountTemplate": "string",
      "Density": "int",
      "Disabled": "bool",
      "EmptyIcon": "string",
      "EmptyText": "string",
      "MoveAllLeftIcon": "string",
      "MoveAllLeftLabel": "string",
      "MoveAllRightIcon": "string",
      "MoveAllRightLabel": "string",
      "MoveLeftIcon": "string",
      "MoveLeftLabel": "string",
      "MoveRightIcon": "string",
      "MoveRightLabel": "string",
      "SearchIcon": "string",
      "Searchable": "bool",
      "ShowSelectAll": "bool",
      "SingleStepOnly": "bool",
      "SourceSearchPlaceholder": "string",
      "SourceTitle": "string",
      "TargetSearchPlaceholder": "string",
      "TargetTitle": "string",
      "Items": "IReadOnlyList<MdTransferListItem>"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {
      "Value": {
        "field": "_assigned",
        "type": "string[]",
        "declaration": "private string[] _assigned = [\"ada\"];"
      }
    },
    "propertyAliases": {
      "value": "Value"
    }
  },
  "awc-button": {
    "name": "MdButton",
    "referenceType": "MdButton",
    "label": "Button",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdButton Text=\"Save project\" OnClick=\"Record\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Density": "int",
      "Disabled": "bool",
      "FullWidth": "bool",
      "Href": "string",
      "Icon": "string",
      "Loading": "bool",
      "MirrorIcon": "bool",
      "Ripple": "bool",
      "RoleOverride": "string",
      "Selected": "bool",
      "Shape": "MdButtonShape",
      "ShapeMorph": "bool",
      "Size": "MdButtonSize",
      "SoftDisabled": "bool",
      "SuppressExpandIconFlip": "bool",
      "Target": "string",
      "Toggle": "bool",
      "TrailingIcon": "string",
      "Type": "MdButtonType",
      "Variant": "MdButtonVariant",
      "Text": "string?",
      "OnMdChange": "EventCallback<MdButtonChangeEventArgs>",
      "OnMdClick": "EventCallback<MdButtonClickEventArgs>",
      "OnClick": "EventCallback",
      "CancelClick": "bool",
      "DisableEnhancedNavigation": "bool"
    },
    "enums": {
      "MdButtonShape": {
        "round": "Round",
        "square": "Square"
      },
      "MdButtonSize": {
        "lg": "Lg",
        "md": "Md",
        "sm": "Sm",
        "xl": "Xl",
        "xs": "Xs"
      },
      "MdButtonType": {
        "button": "Button",
        "reset": "Reset",
        "submit": "Submit"
      },
      "MdButtonVariant": {
        "elevated": "Elevated",
        "filled": "Filled",
        "outlined": "Outlined",
        "text": "Text",
        "tonal": "Tonal"
      }
    },
    "slots": {
      "": "Text"
    },
    "methods": {},
    "eventTypes": {
      "MdButtonChangeEventArgs": {
        "fields": [
          {
            "type": "bool",
            "name": "Selected"
          },
          {
            "type": "string",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdButtonChangeEventArgs : EventArgs\n{\n    public required bool Selected { get; init; }\n    public required string Value { get; init; }\n}"
      },
      "MdButtonClickEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Value"
          },
          {
            "type": "bool",
            "name": "Toggle"
          },
          {
            "type": "bool",
            "name": "Selected"
          },
          {
            "type": "string",
            "name": "Href"
          },
          {
            "type": "string",
            "name": "Target"
          }
        ],
        "declaration": "public sealed class MdButtonClickEventArgs : EventArgs\n{\n    public required string Value { get; init; }\n    public required bool Toggle { get; init; }\n    public required bool Selected { get; init; }\n    public required string Href { get; init; }\n    public required string Target { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-icon-button": {
    "name": "MdIconButton",
    "referenceType": "MdIconButton",
    "label": "Icon Button",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdIconButton Icon=\"favorite\" aria-label=\"Favorite project\" OnMdClick=\"Record\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "ButtonWidth": "MdIconButtonButtonWidth",
      "Density": "int",
      "Disabled": "bool",
      "Href": "string",
      "Icon": "string",
      "Ripple": "bool",
      "Selected": "bool",
      "SelectedIcon": "string",
      "Shape": "MdIconButtonShape",
      "ShapeMorph": "bool",
      "Size": "MdIconButtonSize",
      "SoftDisabled": "bool",
      "Target": "string",
      "Toggle": "bool",
      "Variant": "MdIconButtonVariant",
      "OnMdClick": "EventCallback<MdIconButtonClickEventArgs>",
      "CancelClick": "bool",
      "DisableEnhancedNavigation": "bool"
    },
    "enums": {
      "MdIconButtonButtonWidth": {
        "default": "Default",
        "narrow": "Narrow",
        "wide": "Wide"
      },
      "MdIconButtonShape": {
        "round": "Round",
        "square": "Square"
      },
      "MdIconButtonSize": {
        "lg": "Lg",
        "md": "Md",
        "sm": "Sm",
        "xl": "Xl",
        "xs": "Xs"
      },
      "MdIconButtonVariant": {
        "filled": "Filled",
        "outlined": "Outlined",
        "standard": "Standard",
        "tonal": "Tonal"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {
      "MdIconButtonClickEventArgs": {
        "fields": [
          {
            "type": "bool",
            "name": "Selected"
          }
        ],
        "declaration": "public sealed class MdIconButtonClickEventArgs : EventArgs\n{\n    public required bool Selected { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-fab": {
    "name": "MdFab",
    "referenceType": "MdFab",
    "label": "Fab",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdFab Label=\"Create project\" Icon=\"add\" OnMdClick=\"Record\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Density": "int",
      "Disabled": "bool",
      "Extended": "bool?",
      "Icon": "string",
      "Label": "string",
      "Lowered": "bool",
      "Ripple": "bool",
      "Size": "MdFabSize",
      "SoftDisabled": "bool",
      "Variant": "MdFabVariant",
      "OnMdClick": "EventCallback<MdFabClickEventArgs>",
      "CancelClick": "bool"
    },
    "enums": {
      "MdFabSize": {
        "large": "Large",
        "medium": "Medium",
        "standard": "Standard"
      },
      "MdFabVariant": {
        "primary": "Primary",
        "primary-container": "PrimaryContainer",
        "secondary": "Secondary",
        "secondary-container": "SecondaryContainer",
        "surface": "Surface",
        "tertiary": "Tertiary",
        "tertiary-container": "TertiaryContainer"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {
      "MdFabClickEventArgs": {
        "fields": [],
        "declaration": "public sealed class MdFabClickEventArgs : EventArgs\n{\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-split-button": {
    "name": "MdSplitButton",
    "referenceType": "MdSplitButton",
    "label": "Split Button",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdSplitButton Label=\"Save project\" OnMdLeadingClick=\"Record\" OnMdTrailingClick=\"Record\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Controls": "string",
      "Density": "int",
      "Disabled": "bool",
      "FullWidth": "bool",
      "HasPopup": "MdSplitButtonHaspopup",
      "Icon": "string",
      "Label": "string",
      "MenuLabel": "string",
      "Ripple": "bool",
      "Size": "MdSplitButtonSize",
      "SoftDisabled": "bool",
      "TrailingChecked": "bool",
      "TrailingIcon": "string",
      "Variant": "MdSplitButtonVariant",
      "OnMdLeadingClick": "EventCallback<MdSplitButtonLeadingClickEventArgs>",
      "OnMdTrailingClick": "EventCallback<MdSplitButtonTrailingClickEventArgs>",
      "CancelClick": "bool"
    },
    "enums": {
      "MdSplitButtonHaspopup": {
        "dialog": "Dialog",
        "false": "False",
        "grid": "Grid",
        "listbox": "Listbox",
        "menu": "Menu",
        "tree": "Tree",
        "true": "True"
      },
      "MdSplitButtonSize": {
        "lg": "Lg",
        "md": "Md",
        "sm": "Sm",
        "xl": "Xl",
        "xs": "Xs"
      },
      "MdSplitButtonVariant": {
        "elevated": "Elevated",
        "filled": "Filled",
        "outlined": "Outlined",
        "tonal": "Tonal"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {
      "MdSplitButtonLeadingClickEventArgs": {
        "fields": [],
        "declaration": "public sealed class MdSplitButtonLeadingClickEventArgs : EventArgs\n{\n}"
      },
      "MdSplitButtonTrailingClickEventArgs": {
        "fields": [
          {
            "type": "bool",
            "name": "Checked"
          }
        ],
        "declaration": "public sealed class MdSplitButtonTrailingClickEventArgs : EventArgs\n{\n    public required bool Checked { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {
      "haspopup": "HasPopup"
    }
  },
  "awc-chip": {
    "name": "MdChip",
    "referenceType": "MdChip",
    "label": "Chip",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdChip Label=\"Design\" Icon=\"palette\" OnMdClick=\"Record\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Appearance": "MdChipAppearance",
      "Color": "string?",
      "ContentAlign": "MdChipContentAlign",
      "Density": "int",
      "Disabled": "bool",
      "Elevated": "bool",
      "Icon": "string",
      "Label": "string",
      "Removable": "bool?",
      "Selectable": "bool?",
      "Selected": "bool?",
      "SoftDisabled": "bool",
      "TrailingIcon": "string",
      "Variant": "MdChipVariant",
      "OnMdClick": "EventCallback<MdChipClickEventArgs>",
      "OnMdRemove": "EventCallback<MdChipRemoveEventArgs>",
      "OnMdSelect": "EventCallback<MdChipSelectEventArgs>"
    },
    "enums": {
      "MdChipAppearance": {
        "elevated": "Elevated",
        "filled": "Filled",
        "outlined": "Outlined"
      },
      "MdChipContentAlign": {
        "center": "Center",
        "end": "End",
        "start": "Start"
      },
      "MdChipVariant": {
        "assist": "Assist",
        "filter": "Filter",
        "input": "Input",
        "suggestion": "Suggestion"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {
      "MdChipClickEventArgs": {
        "fields": [],
        "declaration": "public sealed class MdChipClickEventArgs : EventArgs\n{\n}"
      },
      "MdChipRemoveEventArgs": {
        "fields": [],
        "declaration": "public sealed class MdChipRemoveEventArgs : EventArgs\n{\n}"
      },
      "MdChipSelectEventArgs": {
        "fields": [
          {
            "type": "bool",
            "name": "Selected"
          }
        ],
        "declaration": "public sealed class MdChipSelectEventArgs : EventArgs\n{\n    public required bool Selected { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-card": {
    "name": "MdCard",
    "referenceType": "MdCard",
    "label": "Card",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdCard Content=\"Open the Aurora collection\" Interactive=\"true\" OnMdClick=\"Record\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Density": "int",
      "Disabled": "bool",
      "DragEnabled": "bool",
      "FullHeight": "bool",
      "FullWidth": "bool",
      "Interactive": "bool",
      "Ripple": "bool",
      "SoftDisabled": "bool",
      "Variant": "MdCardVariant",
      "Content": "string?",
      "OnMdClick": "EventCallback<MdCardClickEventArgs>",
      "CancelClick": "bool"
    },
    "enums": {
      "MdCardVariant": {
        "elevated": "Elevated",
        "filled": "Filled",
        "outlined": "Outlined"
      }
    },
    "slots": {
      "": "Content"
    },
    "methods": {},
    "eventTypes": {
      "MdCardClickEventArgs": {
        "fields": [],
        "declaration": "public sealed class MdCardClickEventArgs : EventArgs\n{\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-app-bar": {
    "name": "MdAppBar",
    "referenceType": "MdAppBar",
    "label": "App Bar",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdAppBar Headline=\"Aurora\" LeadingIcon=\"menu\" LeadingIconLabel=\"Open navigation\" OnMdLeadingClick=\"Record\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Density": "int",
      "Headline": "string",
      "LeadingIcon": "string",
      "LeadingIconLabel": "string",
      "Scrolled": "bool",
      "SearchAriaLabel": "string",
      "SearchDisabled": "bool",
      "SearchPlaceholder": "string",
      "SearchValue": "string",
      "Subtitle": "string",
      "TitleAlignment": "MdAppBarTitleAlignment",
      "Variant": "MdAppBarVariant",
      "OnMdLeadingClick": "EventCallback<MdAppBarLeadingClickEventArgs>"
    },
    "enums": {
      "MdAppBarTitleAlignment": {
        "center": "Center",
        "start": "Start"
      },
      "MdAppBarVariant": {
        "large": "Large",
        "medium": "Medium",
        "small": "Small"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {
      "MdAppBarLeadingClickEventArgs": {
        "fields": [],
        "declaration": "public sealed class MdAppBarLeadingClickEventArgs : EventArgs\n{\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-button-group": {
    "name": "MdButtonGroup",
    "referenceType": "MdButtonGroup",
    "label": "Button Group",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdButtonGroup Items=\"_actionsList\" OnMdSelectionChange=\"Record\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n    private readonly MdButtonGroupItem[] _actionsList = [new(\"day\", \"Day\"), new(\"week\", \"Week\"), new(\"month\", \"Month\")];\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Density": "int",
      "FullWidth": "bool",
      "Required": "bool",
      "SelectionMode": "MdButtonGroupSelectionMode",
      "Shape": "MdButtonGroupShape",
      "Size": "MdButtonGroupSize",
      "Variant": "MdButtonGroupVariant",
      "OnMdSelectionChange": "EventCallback<MdButtonGroupSelectionChangeEventArgs>",
      "Items": "IReadOnlyList<MdButtonGroupItem>"
    },
    "enums": {
      "MdButtonGroupSelectionMode": {
        "multi-select": "MultiSelect",
        "single-select": "SingleSelect"
      },
      "MdButtonGroupShape": {
        "round": "Round",
        "square": "Square"
      },
      "MdButtonGroupSize": {
        "lg": "Lg",
        "md": "Md",
        "sm": "Sm",
        "xl": "Xl",
        "xs": "Xs"
      },
      "MdButtonGroupVariant": {
        "connected": "Connected",
        "standard": "Standard"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {
      "MdButtonGroupSelectionChangeEventArgs": {
        "fields": [
          {
            "type": "string[]",
            "name": "Values"
          },
          {
            "type": "string[]",
            "name": "Added"
          },
          {
            "type": "string[]",
            "name": "Removed"
          }
        ],
        "declaration": "public sealed class MdButtonGroupSelectionChangeEventArgs : EventArgs\n{\n    public required string[] Values { get; init; }\n    public required string[] Added { get; init; }\n    public required string[] Removed { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-toolbar": {
    "name": "MdToolbar",
    "referenceType": "MdToolbar",
    "label": "Toolbar",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdToolbar Items=\"_tools\" AriaLabel=\"Editing tools\" OnAction=\"Record\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n    private readonly MdButtonGroupItem[] _tools = [new(\"undo\", \"Undo\") { Icon = \"undo\" }, new(\"redo\", \"Redo\") { Icon = \"redo\" }];\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Alignment": "MdToolbarAlignment",
      "AriaLabel": "string",
      "AriaLabelledBy": "string",
      "Color": "MdToolbarColor",
      "ContainerSemantics": "MdToolbarContainerSemantics",
      "Density": "int",
      "Layout": "MdToolbarLayout",
      "Variant": "MdToolbarVariant",
      "Items": "IReadOnlyList<MdButtonGroupItem>",
      "LeadingItems": "IReadOnlyList<MdButtonGroupItem>",
      "TrailingItems": "IReadOnlyList<MdButtonGroupItem>",
      "OnAction": "EventCallback<string>"
    },
    "enums": {
      "MdToolbarAlignment": {
        "center": "Center",
        "end": "End",
        "space-between": "SpaceBetween",
        "start": "Start"
      },
      "MdToolbarColor": {
        "standard": "Standard",
        "vibrant": "Vibrant"
      },
      "MdToolbarContainerSemantics": {
        "generic": "Generic",
        "toolbar": "Toolbar"
      },
      "MdToolbarLayout": {
        "horizontal": "Horizontal",
        "vertical": "Vertical"
      },
      "MdToolbarVariant": {
        "docked": "Docked",
        "floating": "Floating"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {
      "ariaLabelProp": "AriaLabel",
      "ariaLabelledby": "AriaLabelledBy"
    }
  },
  "awc-menu": {
    "name": "MdMenu",
    "referenceType": "MdMenu",
    "label": "Menu",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdButton id=\"preview-menu-anchor\" Text=\"Project actions\" />\n<MdMenu Anchor=\"preview-menu-anchor\">\n    <MdMenuItemGroup Key=\"project\" Label=\"Project\">\n        <MdMenuItem Key=\"open\" Headline=\"Open project\" OnMdClick=\"Record\" />\n        <MdSubMenuItem Key=\"share\" Headline=\"Share\">\n            <MdMenuItem Key=\"link\" Headline=\"Copy link\" OnMdClick=\"Record\" />\n        </MdSubMenuItem>\n    </MdMenuItemGroup>\n</MdMenu>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Anchor": "string",
      "AutoFocus": "bool",
      "Density": "int",
      "EmptyText": "string",
      "Layout": "MdMenuLayout",
      "ListLabel": "string?",
      "Listbox": "bool",
      "MatchAnchorWidth": "bool",
      "MaxHeight": "string?",
      "Open": "bool",
      "Persistent": "bool",
      "Placement": "MdMenuPlacement",
      "Quick": "bool",
      "Responsive": "bool",
      "UseGap": "bool",
      "Variant": "MdMenuVariant",
      "OnMdClose": "EventCallback",
      "OnMdOpen": "EventCallback",
      "ChildContent": "RenderFragment?",
      "CancelDismiss": "bool"
    },
    "enums": {
      "MdMenuLayout": {
        "grouped": "Grouped",
        "standard": "Standard"
      },
      "MdMenuPlacement": {
        "bottom-end": "BottomEnd",
        "bottom-start": "BottomStart",
        "top-end": "TopEnd",
        "top-start": "TopStart"
      },
      "MdMenuVariant": {
        "baseline": "Baseline",
        "standard": "Standard",
        "vibrant": "Vibrant"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-menu-item": {
    "name": "MdMenuItem",
    "referenceType": "MdMenuItem",
    "label": "Menu Item",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdButton id=\"preview-menu-anchor\" Text=\"Project actions\" />\n<MdMenu Anchor=\"preview-menu-anchor\">\n    <MdMenuItemGroup Key=\"project\" Label=\"Project\">\n        <MdMenuItem Key=\"open\" Headline=\"Open project\" OnMdClick=\"Record\" />\n        <MdSubMenuItem Key=\"share\" Headline=\"Share\">\n            <MdMenuItem Key=\"link\" Headline=\"Copy link\" OnMdClick=\"Record\" />\n        </MdSubMenuItem>\n    </MdMenuItemGroup>\n</MdMenu>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "Badge": "string",
      "CheckPosition": "MdMenuItemCheckPosition",
      "Density": "int",
      "Disabled": "bool",
      "Divider": "bool",
      "Gap": "bool",
      "Headline": "string",
      "Indeterminate": "bool",
      "KeepOpen": "bool",
      "Presentation": "MdMenuItemPresentation",
      "RoleOverride": "string",
      "Selected": "bool",
      "SupportingText": "string",
      "TrailingText": "string",
      "Type": "MdMenuItemType",
      "OnMdClick": "EventCallback<MdMenuItemClickEventArgs>",
      "Key": "string",
      "CancelClick": "bool"
    },
    "enums": {
      "MdMenuItemCheckPosition": {
        "end": "End",
        "start": "Start"
      },
      "MdMenuItemPresentation": {
        "menuitem": "Menuitem",
        "option": "Option"
      },
      "MdMenuItemType": {
        "button": "Button",
        "checkbox": "Checkbox",
        "radio": "Radio"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {
      "MdMenuItemClickEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Key"
          },
          {
            "type": "bool",
            "name": "Selected"
          }
        ],
        "declaration": "public sealed class MdMenuItemClickEventArgs : EventArgs\n{\n    public required string Key { get; init; }\n    public required bool Selected { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {
      "trailing-text": "TrailingText"
    }
  },
  "awc-menu-item-group": {
    "name": "MdMenuItemGroup",
    "referenceType": "MdMenuItemGroup",
    "label": "Menu Item Group",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdButton id=\"preview-menu-anchor\" Text=\"Project actions\" />\n<MdMenu Anchor=\"preview-menu-anchor\">\n    <MdMenuItemGroup Key=\"project\" Label=\"Project\">\n        <MdMenuItem Key=\"open\" Headline=\"Open project\" OnMdClick=\"Record\" />\n        <MdSubMenuItem Key=\"share\" Headline=\"Share\">\n            <MdMenuItem Key=\"link\" Headline=\"Copy link\" OnMdClick=\"Record\" />\n        </MdSubMenuItem>\n    </MdMenuItemGroup>\n</MdMenu>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "Density": "int",
      "Label": "string",
      "Key": "string",
      "ChildContent": "RenderFragment?"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-sub-menu-item": {
    "name": "MdSubMenuItem",
    "referenceType": "MdSubMenuItem",
    "label": "Sub Menu Item",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdButton id=\"preview-menu-anchor\" Text=\"Project actions\" />\n<MdMenu Anchor=\"preview-menu-anchor\">\n    <MdMenuItemGroup Key=\"project\" Label=\"Project\">\n        <MdMenuItem Key=\"open\" Headline=\"Open project\" OnMdClick=\"Record\" />\n        <MdSubMenuItem Key=\"share\" Headline=\"Share\">\n            <MdMenuItem Key=\"link\" Headline=\"Copy link\" OnMdClick=\"Record\" />\n        </MdSubMenuItem>\n    </MdMenuItemGroup>\n</MdMenu>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "Badge": "string",
      "CloseDelay": "int",
      "Density": "int",
      "Disabled": "bool",
      "Divider": "bool",
      "Gap": "bool",
      "Headline": "string",
      "OpenDelay": "int",
      "SupportingText": "string",
      "OnMdClick": "EventCallback<MdSubMenuItemClickEventArgs>",
      "Key": "string",
      "ChildContent": "RenderFragment?",
      "CancelClick": "bool"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {
      "MdSubMenuItemClickEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Key"
          }
        ],
        "declaration": "public sealed class MdSubMenuItemClickEventArgs : EventArgs\n{\n    public required string Key { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-fab-menu": {
    "name": "MdFabMenu",
    "referenceType": "MdFabMenu",
    "label": "Fab Menu",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<div class=\"example-fab-menu\">\n    <MdFab id=\"preview-fab-anchor\" Label=\"Quick actions\" Icon=\"add\" />\n    <MdFabMenu Anchor=\"preview-fab-anchor\" MenuLabel=\"Quick actions\">\n        <MdFabMenuItem Key=\"edit\" Label=\"Edit\" Icon=\"edit\" OnMdClick=\"Record\" />\n        <MdFabMenuItem Key=\"share\" Label=\"Share\" Icon=\"share\" OnMdClick=\"Record\" />\n    </MdFabMenu>\n</div>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Anchor": "string",
      "Density": "int",
      "MenuLabel": "string",
      "Open": "bool",
      "Placement": "MdFabMenuPlacement",
      "Quick": "bool",
      "Variant": "MdFabMenuVariant",
      "OnMdClose": "EventCallback",
      "OnMdOpen": "EventCallback",
      "ChildContent": "RenderFragment?",
      "CancelDismiss": "bool"
    },
    "enums": {
      "MdFabMenuPlacement": {
        "auto": "Auto",
        "down": "Down",
        "up": "Up"
      },
      "MdFabMenuVariant": {
        "primary": "Primary",
        "secondary": "Secondary",
        "tertiary": "Tertiary"
      }
    },
    "slots": {},
    "methods": {
      "show": {
        "name": "ShowAsync",
        "returnType": "Task<bool>",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "close": {
        "name": "CloseAsync",
        "returnType": "Task<bool>",
        "parameters": "CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-fab-menu-item": {
    "name": "MdFabMenuItem",
    "referenceType": "MdFabMenuItem",
    "label": "Fab Menu Item",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<div class=\"example-fab-menu\">\n    <MdFab id=\"preview-fab-anchor\" Label=\"Quick actions\" Icon=\"add\" />\n    <MdFabMenu Anchor=\"preview-fab-anchor\" MenuLabel=\"Quick actions\">\n        <MdFabMenuItem Key=\"edit\" Label=\"Edit\" Icon=\"edit\" OnMdClick=\"Record\" />\n        <MdFabMenuItem Key=\"share\" Label=\"Share\" Icon=\"share\" OnMdClick=\"Record\" />\n    </MdFabMenu>\n</div>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "Density": "int",
      "Disabled": "bool",
      "Icon": "string",
      "Label": "string",
      "SoftDisabled": "bool",
      "OnMdClick": "EventCallback",
      "Key": "string"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-dialog": {
    "name": "MdDialog",
    "referenceType": "MdDialog",
    "label": "Dialog",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdButton Text=\"Open preview\" OnClick=\"() => _open = true\" />\n<MdDialog @bind-Open=\"_open\" Headline=\"Project details\" Text=\"This preview is controlled by C#.\"\n    BodyActionLabel=\"Confirm\" OnBodyAction=\"Confirm\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @((_open ? \"open\" : \"closed\") + \"; confirmed: \" + _confirmed)</output>\n\n@code {\n    private bool _open;\n    private int _confirmed;\n    private void Confirm() { _confirmed++; _open = false; }\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "CancelLabel": "string",
      "CloseLabel": "string",
      "Density": "int",
      "Divider": "bool",
      "Fullscreen": "bool",
      "HeaderDivider": "bool",
      "Headline": "string",
      "Icon": "string",
      "Locale": "string",
      "OkLabel": "string",
      "ScrimDismissible": "bool",
      "Open": "bool",
      "OpenChanged": "EventCallback<bool>",
      "BlockUserClose": "bool",
      "Text": "string",
      "BodyActionLabel": "string",
      "OnBodyAction": "EventCallback",
      "OnCloseRequested": "EventCallback<MdDialogCloseReason>",
      "OnClosed": "EventCallback"
    },
    "enums": {},
    "slots": {
      "": "Text"
    },
    "methods": {
      "whenClosed": {
        "name": "WhenClosedAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {},
    "bindings": {
      "Open": {
        "field": "_open",
        "type": "bool",
        "declaration": "private bool _open;"
      }
    },
    "propertyAliases": {}
  },
  "awc-bottom-sheet": {
    "name": "MdBottomSheet",
    "referenceType": "MdBottomSheet",
    "label": "Bottom Sheet",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdButton Text=\"Open preview\" OnClick=\"() => _open = true\" />\n<MdBottomSheet @bind-Open=\"_open\" Headline=\"Project details\" Text=\"This preview is controlled by C#.\"\n    BodyActionLabel=\"Confirm\" OnBodyAction=\"Confirm\" Closeable=\"true\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @((_open ? \"open\" : \"closed\") + \"; confirmed: \" + _confirmed)</output>\n\n@code {\n    private bool _open;\n    private int _confirmed;\n    private void Confirm() { _confirmed++; _open = false; }\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "BottomDivider": "bool",
      "Closeable": "bool",
      "ContentAlign": "MdBottomSheetContentAlign",
      "Density": "int",
      "Headline": "string",
      "HeadlineAlign": "MdBottomSheetHeadlineAlign",
      "ScrimDismissible": "bool",
      "ScrollShadow": "bool",
      "SheetAriaLabel": "string",
      "ShowDragHandle": "bool",
      "TopDivider": "bool",
      "Variant": "MdBottomSheetVariant",
      "Open": "bool",
      "OpenChanged": "EventCallback<bool>",
      "BlockUserClose": "bool",
      "Text": "string",
      "BodyActionLabel": "string",
      "OnBodyAction": "EventCallback",
      "OnCloseRequested": "EventCallback<MdSheetCloseReason>",
      "OnClosed": "EventCallback"
    },
    "enums": {
      "MdBottomSheetContentAlign": {
        "center": "Center",
        "end": "End",
        "start": "Start"
      },
      "MdBottomSheetHeadlineAlign": {
        "center": "Center",
        "end": "End",
        "start": "Start"
      },
      "MdBottomSheetVariant": {
        "detached": "Detached",
        "standard": "Standard"
      }
    },
    "slots": {
      "": "Text"
    },
    "methods": {
      "whenClosed": {
        "name": "WhenClosedAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {},
    "bindings": {
      "Open": {
        "field": "_open",
        "type": "bool",
        "declaration": "private bool _open;"
      }
    },
    "propertyAliases": {}
  },
  "awc-side-sheet": {
    "name": "MdSideSheet",
    "referenceType": "MdSideSheet",
    "label": "Side Sheet",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdButton Text=\"Open preview\" OnClick=\"() => _open = true\" />\n<MdSideSheet @bind-Open=\"_open\" Headline=\"Project details\" Text=\"This preview is controlled by C#.\"\n    BodyActionLabel=\"Confirm\" OnBodyAction=\"Confirm\" Variant=\"MdSideSheetVariant.Modal\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @((_open ? \"open\" : \"closed\") + \"; confirmed: \" + _confirmed)</output>\n\n@code {\n    private bool _open;\n    private int _confirmed;\n    private void Confirm() { _confirmed++; _open = false; }\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "BottomDivider": "bool",
      "Closeable": "bool",
      "Density": "int",
      "Detached": "bool",
      "Headline": "string",
      "ScrimDismissible": "bool",
      "SheetAriaLabel": "string",
      "ShowBack": "bool",
      "Side": "MdSideSheetSide",
      "TopDivider": "bool",
      "Variant": "MdSideSheetVariant",
      "Open": "bool",
      "OpenChanged": "EventCallback<bool>",
      "BlockUserClose": "bool",
      "Text": "string",
      "BodyActionLabel": "string",
      "OnBodyAction": "EventCallback",
      "OnCloseRequested": "EventCallback<MdSheetCloseReason>",
      "OnClosed": "EventCallback"
    },
    "enums": {
      "MdSideSheetSide": {
        "end": "End",
        "start": "Start"
      },
      "MdSideSheetVariant": {
        "modal": "Modal",
        "standard": "Standard"
      }
    },
    "slots": {
      "": "Text"
    },
    "methods": {
      "whenClosed": {
        "name": "WhenClosedAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {},
    "bindings": {
      "Open": {
        "field": "_open",
        "type": "bool",
        "declaration": "private bool _open;"
      }
    },
    "propertyAliases": {}
  },
  "awc-snackbar": {
    "name": "MdSnackbar",
    "referenceType": "MdSnackbar",
    "label": "Snackbar",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdButton Text=\"Show notification\" OnClick=\"ShowNotice\" />\n<MdSnackbar @ref=\"_notice\" Message=\"Project saved\" Action=\"Undo\" AutoHide=\"false\" OnMdAction=\"Undo\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n    private MdSnackbar? _notice;\n    private Task ShowNotice() => _notice!.ShowAsync();\n    private async Task Undo() { Record(); await _notice!.HideAsync(MdSnackbarCloseReason.Action); }\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Action": "string",
      "AutoHide": "bool",
      "AutoHideDuration": "int",
      "Closeable": "bool",
      "Density": "int",
      "DismissLabel": "string",
      "Message": "string",
      "Open": "bool",
      "Politeness": "MdSnackbarPoliteness",
      "Position": "MdSnackbarPosition",
      "Stacked": "bool",
      "OnMdAction": "EventCallback",
      "OnMdClose": "EventCallback<MdSnackbarCloseEventArgs>",
      "OnMdOpen": "EventCallback",
      "OnClosed": "EventCallback"
    },
    "enums": {
      "MdSnackbarPoliteness": {
        "assertive": "Assertive",
        "polite": "Polite"
      },
      "MdSnackbarPosition": {
        "bottom": "Bottom",
        "bottom-end": "BottomEnd",
        "bottom-start": "BottomStart",
        "center": "Center",
        "end": "End",
        "start": "Start",
        "top": "Top",
        "top-end": "TopEnd",
        "top-start": "TopStart"
      },
      "MdSnackbarCloseReason": {
        "auto": "Auto",
        "action": "Action",
        "close": "Close"
      }
    },
    "slots": {},
    "methods": {
      "show": {
        "name": "ShowAsync",
        "returnType": "Task<bool>",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "hide": {
        "name": "HideAsync",
        "returnType": "Task<bool>",
        "parameters": "MdSnackbarCloseReason reason = MdSnackbarCloseReason.Close,\n        CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {
      "MdSnackbarCloseEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Reason"
          }
        ],
        "declaration": "public sealed class MdSnackbarCloseEventArgs : EventArgs\n{\n    public required string Reason { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-tooltip": {
    "name": "MdTooltip",
    "referenceType": "MdTooltip",
    "label": "Tooltip",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdButton id=\"preview-tooltip-anchor\" Text=\"Hover or focus me\" />\n<MdTooltip AnchorId=\"preview-tooltip-anchor\" Text=\"Save this project\" />",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "AnchorId": "string",
      "AutoPosition": "bool",
      "CrossOffset": "double",
      "Density": "int",
      "Disabled": "bool",
      "HideDelay": "double",
      "Offset": "double",
      "Position": "MdTooltipPosition",
      "ShowDelay": "double",
      "Subhead": "string",
      "Text": "string",
      "Variant": "MdTooltipVariant",
      "OnMdClose": "EventCallback",
      "OnMdOpen": "EventCallback"
    },
    "enums": {
      "MdTooltipPosition": {
        "bottom": "Bottom",
        "bottom-end": "BottomEnd",
        "bottom-start": "BottomStart",
        "left": "Left",
        "left-end": "LeftEnd",
        "left-start": "LeftStart",
        "right": "Right",
        "right-end": "RightEnd",
        "right-start": "RightStart",
        "top": "Top",
        "top-end": "TopEnd",
        "top-start": "TopStart"
      },
      "MdTooltipVariant": {
        "plain": "Plain",
        "rich": "Rich"
      }
    },
    "slots": {
      "": "Text"
    },
    "methods": {
      "hide": {
        "name": "HideAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "show": {
        "name": "ShowAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {
      "anchor": "AnchorId"
    }
  },
  "awc-segmented-button-set": {
    "name": "MdSegmentedButtonSet",
    "referenceType": "MdSegmentedButtonSet",
    "label": "Segmented Button Set",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdSegmentedButtonSet aria-label=\"Project view\" @bind-Value=\"_views\">\n    <MdSegmentedButton Value=\"list\" Label=\"List\" Icon=\"list\" />\n    <MdSegmentedButton Value=\"grid\" Label=\"Grid\" Icon=\"grid_view\" />\n</MdSegmentedButtonSet>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(string.Join(\", \", _views))</output>\n\n@code {\n    private string[] _views = [\"list\"];\n}",
    "parameters": {
      "Value": "string[]",
      "ValueChanged": "EventCallback<string[]>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<string[]>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Density": "int",
      "Multiselect": "bool",
      "ChildContent": "RenderFragment?"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {
      "Value": {
        "field": "_views",
        "type": "string[]",
        "declaration": "private string[] _views = [\"list\"];"
      }
    },
    "propertyAliases": {
      "value": "Value"
    }
  },
  "awc-segmented-button": {
    "name": "MdSegmentedButton",
    "referenceType": "MdSegmentedButton",
    "label": "Segmented Button",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdSegmentedButtonSet aria-label=\"Project view\" @bind-Value=\"_views\">\n    <MdSegmentedButton Value=\"list\" Label=\"List\" Icon=\"list\" />\n    <MdSegmentedButton Value=\"grid\" Label=\"Grid\" Icon=\"grid_view\" />\n</MdSegmentedButtonSet>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(string.Join(\", \", _views))</output>\n\n@code {\n    private string[] _views = [\"list\"];\n}",
    "parameters": {
      "Density": "int",
      "Disabled": "bool",
      "Icon": "string",
      "Label": "string",
      "NoCheckmark": "bool",
      "Ripple": "bool",
      "SoftDisabled": "bool",
      "Value": "string",
      "AriaLabel": "string?"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-tabs": {
    "name": "MdTabs",
    "referenceType": "MdTabs",
    "label": "Tabs",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTabs AriaLabel=\"Project sections\" @bind-ActiveTabIndex=\"_tab\">\n    <ChildContent>\n        <MdTab Key=\"overview\" Label=\"Overview\" />\n        <MdTab Key=\"activity\" Label=\"Activity\" />\n    </ChildContent>\n    <Panels>\n        <MdTabPanels>\n            <MdTabPanel Key=\"overview\" Text=\"Project overview\" />\n            <MdTabPanel Key=\"activity\" Text=\"Recent project activity\" />\n        </MdTabPanels>\n    </Panels>\n</MdTabs>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_tab)</output>\n\n@code {\n    private int _tab;\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "AriaLabel": "string",
      "Divider": "MdTabsDivider",
      "TabWidth": "string",
      "Variant": "MdTabsVariant",
      "Width": "string",
      "ActiveTabIndex": "int",
      "ActiveTabIndexChanged": "EventCallback<int>",
      "OnStructureChanged": "EventCallback<int>",
      "Tabs": "IReadOnlyList<MdTabData>?",
      "ChildContent": "RenderFragment?",
      "Panels": "RenderFragment?"
    },
    "enums": {
      "MdTabsDivider": {
        "auto": "Auto",
        "full": "Full"
      },
      "MdTabsVariant": {
        "primary": "Primary",
        "secondary": "Secondary"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {
      "ActiveTabIndex": {
        "field": "_tab",
        "type": "int",
        "declaration": "private int _tab;"
      }
    },
    "propertyAliases": {
      "activeTabIndex": "ActiveTabIndex",
      "ariaLabelProp": "AriaLabel"
    }
  },
  "awc-tab": {
    "name": "MdTab",
    "referenceType": "MdTab",
    "label": "Tab",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTabs AriaLabel=\"Project sections\" @bind-ActiveTabIndex=\"_tab\">\n    <ChildContent>\n        <MdTab Key=\"overview\" Label=\"Overview\" />\n        <MdTab Key=\"activity\" Label=\"Activity\" />\n    </ChildContent>\n    <Panels>\n        <MdTabPanels>\n            <MdTabPanel Key=\"overview\" Text=\"Project overview\" />\n            <MdTabPanel Key=\"activity\" Text=\"Recent project activity\" />\n        </MdTabPanels>\n    </Panels>\n</MdTabs>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_tab)</output>\n\n@code {\n    private int _tab;\n}",
    "parameters": {
      "Badge": "string?",
      "Density": "int",
      "Disabled": "bool",
      "Icon": "string",
      "InlineIcon": "bool",
      "Label": "string",
      "Key": "string",
      "PanelText": "string"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-tab-panels": {
    "name": "MdTabPanels",
    "referenceType": "MdTabPanels",
    "label": "Tab Panels",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTabs AriaLabel=\"Project sections\" @bind-ActiveTabIndex=\"_tab\">\n    <ChildContent>\n        <MdTab Key=\"overview\" Label=\"Overview\" />\n        <MdTab Key=\"activity\" Label=\"Activity\" />\n    </ChildContent>\n    <Panels>\n        <MdTabPanels>\n            <MdTabPanel Key=\"overview\" Text=\"Project overview\" />\n            <MdTabPanel Key=\"activity\" Text=\"Recent project activity\" />\n        </MdTabPanels>\n    </Panels>\n</MdTabs>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_tab)</output>\n\n@code {\n    private int _tab;\n}",
    "parameters": {
      "Sizing": "MdTabPanelsSizing",
      "ChildContent": "RenderFragment?"
    },
    "enums": {
      "MdTabPanelsSizing": {
        "active": "Active",
        "stable": "Stable"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-tab-panel": {
    "name": "MdTabPanel",
    "referenceType": "MdTabPanel",
    "label": "Tab Panel",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTabs AriaLabel=\"Project sections\" @bind-ActiveTabIndex=\"_tab\">\n    <ChildContent>\n        <MdTab Key=\"overview\" Label=\"Overview\" />\n        <MdTab Key=\"activity\" Label=\"Activity\" />\n    </ChildContent>\n    <Panels>\n        <MdTabPanels>\n            <MdTabPanel Key=\"overview\" Text=\"Project overview\" />\n            <MdTabPanel Key=\"activity\" Text=\"Recent project activity\" />\n        </MdTabPanels>\n    </Panels>\n</MdTabs>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_tab)</output>\n\n@code {\n    private int _tab;\n}",
    "parameters": {
      "Key": "string",
      "Text": "string"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-navigation-bar": {
    "name": "MdNavigationBar",
    "referenceType": "MdNavigationBar",
    "label": "Navigation Bar",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdNavigationBar aria-label=\"Destinations\" ActiveIndex=\"_destination\">\n    <MdNavigationTab Key=\"home\" Label=\"Home\" Icon=\"home\" OnMdTabClick=\"() => _destination = 0\" />\n    <MdNavigationTab Key=\"projects\" Label=\"Projects\" Icon=\"folder\" OnMdTabClick=\"() => _destination = 1\" />\n</MdNavigationBar>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_destination)</output>\n\n@code {\n    private int _destination;\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "ActiveIndex": "int",
      "Density": "int",
      "LabelBehavior": "MdNavigationBarLabelBehavior",
      "ManualActivation": "bool",
      "OnMdChange": "EventCallback<MdNavigationBarChangeEventArgs>",
      "ChildContent": "RenderFragment?",
      "DisableEnhancedNavigation": "bool"
    },
    "enums": {
      "MdNavigationBarLabelBehavior": {
        "always": "Always",
        "none": "None",
        "selected": "Selected"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {
      "MdNavigationBarChangeEventArgs": {
        "fields": [
          {
            "type": "double",
            "name": "Index"
          },
          {
            "type": "double",
            "name": "PreviousIndex"
          }
        ],
        "declaration": "public sealed class MdNavigationBarChangeEventArgs : EventArgs\n{\n    public required double Index { get; init; }\n    public required double PreviousIndex { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-navigation-tab": {
    "name": "MdNavigationTab",
    "referenceType": "MdNavigationTab",
    "label": "Navigation Tab",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdNavigationBar aria-label=\"Destinations\" ActiveIndex=\"_destination\">\n    <MdNavigationTab Key=\"home\" Label=\"Home\" Icon=\"home\" OnMdTabClick=\"() => _destination = 0\" />\n    <MdNavigationTab Key=\"projects\" Label=\"Projects\" Icon=\"folder\" OnMdTabClick=\"() => _destination = 1\" />\n</MdNavigationBar>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_destination)</output>\n\n@code {\n    private int _destination;\n}",
    "parameters": {
      "ActiveIcon": "string",
      "Badge": "bool",
      "BadgeMax": "int",
      "BadgeValue": "string",
      "Density": "int",
      "Disabled": "bool",
      "Href": "string",
      "Icon": "string",
      "Label": "string",
      "LabelBehavior": "string?",
      "SoftDisabled": "bool",
      "Target": "string",
      "OnMdTabClick": "EventCallback<MdNavigationTabTabClickEventArgs>",
      "Key": "string",
      "Id": "string?",
      "DisableEnhancedNavigation": "bool"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {
      "MdNavigationTabTabClickEventArgs": {
        "fields": [
          {
            "type": "double",
            "name": "Index"
          }
        ],
        "declaration": "public sealed class MdNavigationTabTabClickEventArgs : EventArgs\n{\n    public required double Index { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-navigation-rail": {
    "name": "MdNavigationRail",
    "referenceType": "MdNavigationRail",
    "label": "Navigation Rail",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdNavigationRail Label=\"Workspace\" OnMdTabChange=\"args => _rail = args.Value\">\n    <MdNavigationRailTab Value=\"home\" Label=\"Home\" Icon=\"home\" />\n    <MdNavigationRailTab Value=\"projects\" Label=\"Projects\" Icon=\"folder\" />\n</MdNavigationRail>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_rail)</output>\n\n@code {\n    private string _rail = \"home\";\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Alignment": "MdNavigationRailAlignment",
      "Density": "int",
      "DisableFocusManagement": "bool",
      "Expandable": "bool",
      "FullHeight": "bool",
      "Label": "string",
      "LabelVisibility": "MdNavigationRailLabelVisibility",
      "MaxVisible": "double?",
      "Modal": "bool",
      "Orientation": "MdNavigationRailOrientation",
      "OverflowIcon": "string",
      "OverflowLabel": "string",
      "ToggleLabel": "string",
      "Variant": "MdNavigationRailVariant",
      "OnMdTabChange": "EventCallback<MdNavigationRailTabChangeEventArgs>",
      "ChildContent": "RenderFragment?"
    },
    "enums": {
      "MdNavigationRailAlignment": {
        "bottom": "Bottom",
        "middle": "Middle",
        "top": "Top"
      },
      "MdNavigationRailLabelVisibility": {
        "all": "All",
        "none": "None",
        "selected": "Selected"
      },
      "MdNavigationRailOrientation": {
        "horizontal": "Horizontal",
        "vertical": "Vertical"
      },
      "MdNavigationRailVariant": {
        "expanded": "Expanded",
        "standard": "Standard"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {
      "MdNavigationRailTabChangeEventArgs": {
        "fields": [
          {
            "type": "double",
            "name": "Index"
          },
          {
            "type": "string",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdNavigationRailTabChangeEventArgs : EventArgs\n{\n    public required double Index { get; init; }\n    public required string Value { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-navigation-rail-tab": {
    "name": "MdNavigationRailTab",
    "referenceType": "MdNavigationRailTab",
    "label": "Navigation Rail Tab",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdNavigationRail Label=\"Workspace\" OnMdTabChange=\"args => _rail = args.Value\">\n    <MdNavigationRailTab Value=\"home\" Label=\"Home\" Icon=\"home\" />\n    <MdNavigationRailTab Value=\"projects\" Label=\"Projects\" Icon=\"folder\" />\n</MdNavigationRail>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_rail)</output>\n\n@code {\n    private string _rail = \"home\";\n}",
    "parameters": {
      "Badge": "bool",
      "BadgeValue": "string",
      "Density": "int",
      "Disabled": "bool",
      "Href": "string",
      "Icon": "string",
      "Label": "string",
      "Target": "string",
      "Value": "string",
      "DisableEnhancedNavigation": "bool"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-breadcrumbs": {
    "name": "MdBreadcrumbs",
    "referenceType": "MdBreadcrumbs",
    "label": "Breadcrumbs",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdBreadcrumbs OnItemSelect=\"Record\">\n    <MdBreadcrumbItem Key=\"home\" Label=\"Home\" />\n    <MdBreadcrumbItem Key=\"projects\" Label=\"Projects\" />\n    <MdBreadcrumbItem Key=\"aurora\" Label=\"Aurora\" />\n</MdBreadcrumbs>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Density": "int",
      "ExpandLabel": "string",
      "ItemsAfterCollapse": "int",
      "ItemsBeforeCollapse": "int",
      "Label": "string",
      "MaxItems": "int",
      "Separator": "string",
      "OnMdExpand": "EventCallback<MdBreadcrumbsExpandEventArgs>",
      "Items": "IReadOnlyList<MdBreadcrumbItemData>?",
      "ChildContent": "RenderFragment?",
      "OnItemSelect": "EventCallback<MdBreadcrumbItemSelectEventArgs>"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {
      "MdBreadcrumbsExpandEventArgs": {
        "fields": [
          {
            "type": "bool",
            "name": "Expanded"
          },
          {
            "type": "double",
            "name": "ItemCount"
          }
        ],
        "declaration": "public sealed class MdBreadcrumbsExpandEventArgs : EventArgs\n{\n    public required bool Expanded { get; init; }\n    public required double ItemCount { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-breadcrumb-item": {
    "name": "MdBreadcrumbItem",
    "referenceType": "MdBreadcrumbItem",
    "label": "Breadcrumb Item",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdBreadcrumbs OnItemSelect=\"Record\">\n    <MdBreadcrumbItem Key=\"home\" Label=\"Home\" />\n    <MdBreadcrumbItem Key=\"projects\" Label=\"Projects\" />\n    <MdBreadcrumbItem Key=\"aurora\" Label=\"Aurora\" />\n</MdBreadcrumbs>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "Density": "int",
      "Disabled": "bool",
      "Href": "string",
      "Icon": "string",
      "Rel": "string",
      "Target": "string",
      "Label": "string?",
      "OnMdSelect": "EventCallback<MdBreadcrumbItemSelectEventArgs>",
      "Key": "string?",
      "DisableEnhancedNavigation": "bool"
    },
    "enums": {},
    "slots": {
      "": "Label"
    },
    "methods": {},
    "eventTypes": {
      "MdBreadcrumbItemSelectEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Key"
          },
          {
            "type": "string",
            "name": "Href"
          },
          {
            "type": "string",
            "name": "Label"
          }
        ],
        "declaration": "public sealed class MdBreadcrumbItemSelectEventArgs : EventArgs\n{\n    public required string Key { get; init; }\n    public required string Href { get; init; }\n    public required string Label { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-stepper": {
    "name": "MdStepper",
    "referenceType": "MdStepper",
    "label": "Stepper",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdStepper Label=\"Project setup\" @bind-Value=\"_step\">\n    <MdStep Key=\"details\" Label=\"Details\" ContentText=\"Describe your project.\" />\n    <MdStep Key=\"review\" Label=\"Review\" ContentText=\"Review your project.\" />\n</MdStepper>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_step)</output>\n\n@code {\n    private string _step = \"details\";\n}",
    "parameters": {
      "Value": "string?",
      "ValueChanged": "EventCallback<string?>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<string?>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "AutoComplete": "bool",
      "BackLabel": "string",
      "CompletedWord": "string",
      "CurrentWord": "string",
      "Density": "int",
      "ErrorWord": "string",
      "FinishLabel": "string",
      "Indicator": "MdStepperIndicator",
      "Label": "string",
      "Lazy": "bool",
      "Loading": "bool",
      "Mode": "MdStepperMode",
      "Nav": "bool",
      "NextDisabled": "bool",
      "NextLabel": "string",
      "OfWord": "string",
      "OptionalWord": "string",
      "Orientation": "MdStepperOrientation",
      "Readonly": "bool",
      "StepWord": "string",
      "Variant": "MdStepperVariant",
      "OnMdComplete": "EventCallback<MdStepperCompleteEventArgs>",
      "ChildContent": "RenderFragment?",
      "StepOrder": "IReadOnlyList<string>?",
      "OnStepChange": "EventCallback<MdStepperChangeEventArgs>"
    },
    "enums": {
      "MdStepperIndicator": {
        "dot": "Dot",
        "numbered": "Numbered"
      },
      "MdStepperMode": {
        "linear": "Linear",
        "non-linear": "NonLinear"
      },
      "MdStepperOrientation": {
        "horizontal": "Horizontal",
        "vertical": "Vertical"
      },
      "MdStepperVariant": {
        "default": "Default",
        "mobile": "Mobile"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {
      "MdStepperCompleteEventArgs": {
        "fields": [],
        "declaration": "public sealed class MdStepperCompleteEventArgs : EventArgs\n{\n}"
      }
    },
    "bindings": {
      "Value": {
        "field": "_step",
        "type": "string",
        "declaration": "private string _step = \"details\";"
      }
    },
    "propertyAliases": {
      "activeKey": "Value"
    }
  },
  "awc-step": {
    "name": "MdStep",
    "referenceType": "MdStep",
    "label": "Step",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdStepper Label=\"Project setup\" @bind-Value=\"_step\">\n    <MdStep Key=\"details\" Label=\"Details\" ContentText=\"Describe your project.\" />\n    <MdStep Key=\"review\" Label=\"Review\" ContentText=\"Review your project.\" />\n</MdStepper>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_step)</output>\n\n@code {\n    private string _step = \"details\";\n}",
    "parameters": {
      "AccessibleName": "string?",
      "Completed": "bool",
      "CompletedIcon": "string",
      "Density": "int",
      "Description": "string",
      "Disabled": "bool",
      "Editable": "bool",
      "Error": "bool",
      "ErrorIcon": "string",
      "ErrorText": "string",
      "HideActions": "bool",
      "Icon": "string",
      "Label": "string",
      "Optional": "bool",
      "Key": "string",
      "ContentText": "string?"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-accordion": {
    "name": "MdAccordion",
    "referenceType": "MdAccordion",
    "label": "Accordion",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdAccordion @bind-Value=\"_expanded\">\n    <MdAccordionItem Key=\"details\" HeadlineText=\"Project details\" ContentText=\"A collaborative workspace for your next idea.\" />\n    <MdAccordionItem Key=\"team\" HeadlineText=\"Team\" ContentText=\"Ada, Grace and Alan\" />\n</MdAccordion>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(string.Join(\", \", _expanded))</output>\n\n@code {\n    private string[] _expanded = [\"details\"];\n}",
    "parameters": {
      "Value": "string[]",
      "ValueChanged": "EventCallback<string[]>",
      "ValueExpression": "System.Linq.Expressions.Expression<System.Func<string[]>>?",
      "DisplayName": "string?",
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "BringToFront": "bool",
      "DefaultExpanded": "string",
      "Density": "int",
      "Elevation": "int",
      "Exclusive": "bool",
      "Floating": "bool",
      "HeadingLevel": "int",
      "InitialX": "double",
      "InitialY": "double",
      "KeepOneExpanded": "bool",
      "Region": "MdAccordionRegion",
      "RegionThreshold": "int",
      "Reorderable": "bool",
      "Transition": "MdAccordionTransition",
      "Variant": "MdAccordionVariant",
      "ChildContent": "RenderFragment?",
      "ItemOrder": "IReadOnlyList<string>?",
      "OnToggle": "EventCallback<MdAccordionToggleEventArgs>"
    },
    "enums": {
      "MdAccordionRegion": {
        "always": "Always",
        "auto": "Auto",
        "never": "Never"
      },
      "MdAccordionTransition": {
        "collapse": "Collapse",
        "expressive": "Expressive",
        "fade": "Fade",
        "none": "None",
        "standard": "Standard"
      },
      "MdAccordionVariant": {
        "filled": "Filled",
        "outlined": "Outlined"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {
      "Value": {
        "field": "_expanded",
        "type": "string[]",
        "declaration": "private string[] _expanded = [\"details\"];"
      }
    },
    "propertyAliases": {
      "value": "Value"
    }
  },
  "awc-accordion-item": {
    "name": "MdAccordionItem",
    "referenceType": "MdAccordionItem",
    "label": "Accordion Item",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdAccordion @bind-Value=\"_expanded\">\n    <MdAccordionItem Key=\"details\" HeadlineText=\"Project details\" ContentText=\"A collaborative workspace for your next idea.\" />\n    <MdAccordionItem Key=\"team\" HeadlineText=\"Team\" ContentText=\"Ada, Grace and Alan\" />\n</MdAccordion>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(string.Join(\", \", _expanded))</output>\n\n@code {\n    private string[] _expanded = [\"details\"];\n}",
    "parameters": {
      "ContentMaxHeight": "string",
      "Density": "int",
      "Disabled": "bool",
      "Headline": "string",
      "Icon": "string",
      "SupportingText": "string",
      "Key": "string",
      "HeadlineText": "string?",
      "ContentText": "string?"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-list": {
    "name": "MdList",
    "referenceType": "MdList",
    "label": "List",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdList aria-label=\"Projects\">\n    <MdListItem Key=\"aurora\" Headline=\"Aurora\" SupportingText=\"Design system\" Type=\"MdListItemType.Button\" OnMdClick=\"Record\" />\n    <MdListItem Key=\"orbit\" Headline=\"Orbit\" SupportingText=\"Mobile workspace\" Type=\"MdListItemType.Button\" OnMdClick=\"Record\" />\n</MdList>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Density": "int",
      "InteractionMode": "MdListInteractionMode",
      "Label": "string",
      "LabelledBy": "string",
      "ListStyle": "MdListListStyle",
      "Reorderable": "bool",
      "RoleOverride": "string",
      "SelectionMode": "MdListSelectionMode",
      "Items": "IReadOnlyList<MdListItemData>?",
      "OnMdActivate": "EventCallback<MdListActivateEventArgs>",
      "OnMdSelect": "EventCallback<MdListSelectEventArgs>",
      "ChildContent": "RenderFragment?",
      "OnItemClick": "EventCallback<MdListItemClickEventArgs>"
    },
    "enums": {
      "MdListInteractionMode": {
        "multi-action": "MultiAction",
        "single-action": "SingleAction"
      },
      "MdListListStyle": {
        "segmented": "Segmented",
        "standard": "Standard"
      },
      "MdListSelectionMode": {
        "multi-select": "MultiSelect",
        "none": "None",
        "single-select": "SingleSelect"
      }
    },
    "slots": {},
    "methods": {
      "focusItem": {
        "name": "FocusItemAsync",
        "returnType": "Task<bool>",
        "parameters": "string key, CancellationToken cancellationToken = default"
      },
      "selectItem": {
        "name": "SelectItemAsync",
        "returnType": "Task<bool>",
        "parameters": "string key, CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {
      "MdListActivateEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Key"
          }
        ],
        "declaration": "public sealed class MdListActivateEventArgs : EventArgs\n{\n    public required string Key { get; init; }\n}"
      },
      "MdListSelectEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Key"
          },
          {
            "type": "bool",
            "name": "Selected"
          }
        ],
        "declaration": "public sealed class MdListSelectEventArgs : EventArgs\n{\n    public required string Key { get; init; }\n    public required bool Selected { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {
      "labelledby": "LabelledBy"
    }
  },
  "awc-list-item": {
    "name": "MdListItem",
    "referenceType": "MdListItem",
    "label": "List Item",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdList aria-label=\"Projects\">\n    <MdListItem Key=\"aurora\" Headline=\"Aurora\" SupportingText=\"Design system\" Type=\"MdListItemType.Button\" OnMdClick=\"Record\" />\n    <MdListItem Key=\"orbit\" Headline=\"Orbit\" SupportingText=\"Mobile workspace\" Type=\"MdListItemType.Button\" OnMdClick=\"Record\" />\n</MdList>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "Density": "int",
      "Disabled": "bool",
      "Expandable": "bool",
      "Expanded": "bool",
      "Headline": "string",
      "Href": "string",
      "LeadingAvatar": "string",
      "LeadingAvatarAlt": "string",
      "LeadingAvatarLabel": "string",
      "LeadingAvatarName": "string",
      "LeadingIcon": "string",
      "LeadingImage": "string",
      "LeadingImageAlt": "string",
      "Lines": "int",
      "Overline": "string",
      "SoftDisabled": "bool",
      "SupportingText": "string",
      "Target": "string",
      "TrailingIcon": "string",
      "TrailingSupportingText": "string",
      "Type": "MdListItemType",
      "OnMdClick": "EventCallback<MdListItemClickEventArgs>",
      "Key": "string?"
    },
    "enums": {
      "MdListItemType": {
        "button": "Button",
        "link": "Link",
        "text": "Text"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {
      "MdListItemClickEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Key"
          }
        ],
        "declaration": "public sealed class MdListItemClickEventArgs : EventArgs\n{\n    public required string Key { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-avatar": {
    "name": "MdAvatar",
    "referenceType": "MdAvatar",
    "label": "Avatar",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdAvatar Name=\"Ada Lovelace\" />",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Alt": "string",
      "ColorFromName": "bool",
      "Crossorigin": "MdAvatarCrossorigin?",
      "Density": "int",
      "Initials": "string",
      "Label": "string",
      "Loading": "MdAvatarLoading",
      "Name": "string",
      "Shape": "MdAvatarShape",
      "Size": "string",
      "Src": "string",
      "OnMdError": "EventCallback<MdAvatarErrorEventArgs>",
      "OnMdLoad": "EventCallback<MdAvatarLoadEventArgs>"
    },
    "enums": {
      "MdAvatarCrossorigin": {
        "anonymous": "Anonymous",
        "use-credentials": "UseCredentials"
      },
      "MdAvatarLoading": {
        "eager": "Eager",
        "lazy": "Lazy"
      },
      "MdAvatarShape": {
        "circle": "Circle",
        "rounded": "Rounded",
        "square": "Square"
      }
    },
    "slots": {
      "crossorigin": "Crossorigin"
    },
    "methods": {},
    "eventTypes": {
      "MdAvatarErrorEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Src"
          }
        ],
        "declaration": "public sealed class MdAvatarErrorEventArgs : EventArgs\n{\n    public required string Src { get; init; }\n}"
      },
      "MdAvatarLoadEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Src"
          }
        ],
        "declaration": "public sealed class MdAvatarLoadEventArgs : EventArgs\n{\n    public required string Src { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-badge": {
    "name": "MdBadge",
    "referenceType": "MdBadge",
    "label": "Badge",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<div class=\"example-badge\">\n    <MdButton Text=\"Inbox\" OnClick=\"Record\" />\n    <MdBadge Value=\"3\" aria-label=\"3 unread messages\" />\n</div>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Density": "int",
      "Icon": "string",
      "Max": "double",
      "Shape": "MdBadgeShape",
      "Value": "string",
      "Variant": "MdBadgeVariant"
    },
    "enums": {
      "MdBadgeShape": {
        "circle": "Circle",
        "rect": "Rect"
      },
      "MdBadgeVariant": {
        "large": "Large",
        "small": "Small"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-divider": {
    "name": "MdDivider",
    "referenceType": "MdDivider",
    "label": "Divider",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<p>Project overview</p>\n<MdDivider />\n<p>Team activity</p>",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Inset": "bool",
      "InsetEnd": "bool",
      "InsetStart": "bool",
      "Vertical": "bool"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-meter": {
    "name": "MdMeter",
    "referenceType": "MdMeter",
    "label": "Meter",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdMeter Label=\"Project capacity\" Value=\"65\" Max=\"100\" ShowValue=\"true\" />",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Color": "string",
      "Density": "int",
      "FormatOptions": "MdMeterFormatOptions?",
      "Label": "string",
      "Locale": "string",
      "Max": "double",
      "Min": "double",
      "ShowLabel": "bool",
      "ShowValue": "bool",
      "Size": "double",
      "Thickness": "double",
      "Value": "double",
      "ValueText": "string",
      "Variant": "MdMeterVariant"
    },
    "enums": {
      "MdMeterVariant": {
        "circular": "Circular",
        "linear": "Linear"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-status-dot": {
    "name": "MdStatusDot",
    "referenceType": "MdStatusDot",
    "label": "Status Dot",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdStatusDot Inline=\"true\" State=\"MdStatusDotState.Online\" Label=\"Service online\" />",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Density": "int",
      "Inline": "bool",
      "Label": "string",
      "Live": "bool",
      "Shape": "MdStatusDotShape",
      "Size": "MdStatusDotSize",
      "State": "MdStatusDotState"
    },
    "enums": {
      "MdStatusDotShape": {
        "circle": "Circle",
        "rect": "Rect"
      },
      "MdStatusDotSize": {
        "large": "Large",
        "medium": "Medium",
        "small": "Small"
      },
      "MdStatusDotState": {
        "away": "Away",
        "busy": "Busy",
        "invisible": "Invisible",
        "neutral": "Neutral",
        "offline": "Offline",
        "online": "Online"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-skeleton": {
    "name": "MdSkeleton",
    "referenceType": "MdSkeleton",
    "label": "Skeleton",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdSkeleton Width=\"240px\" Lines=\"3\" Label=\"Loading project\" />",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Animation": "MdSkeletonAnimation",
      "Announce": "bool",
      "Label": "string",
      "Density": "int",
      "FullHeight": "bool",
      "FullWidth": "bool",
      "Height": "string",
      "Lines": "int",
      "Variant": "MdSkeletonVariant",
      "Width": "string"
    },
    "enums": {
      "MdSkeletonAnimation": {
        "none": "None",
        "pulse": "Pulse",
        "wave": "Wave"
      },
      "MdSkeletonVariant": {
        "circular": "Circular",
        "rectangular": "Rectangular",
        "rounded": "Rounded",
        "text": "Text"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {
      "ariaLabelProp": "Label"
    }
  },
  "awc-progress-indicator": {
    "name": "MdProgressIndicator",
    "referenceType": "MdProgressIndicator",
    "label": "Progress Indicator",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdProgressIndicator Label=\"Upload progress\" Value=\"65\" Max=\"100\" />",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Complete": "bool",
      "Density": "int",
      "FourColor": "bool",
      "Indeterminate": "bool",
      "Label": "string",
      "Max": "double",
      "Size": "double",
      "Thickness": "double",
      "Value": "double",
      "Variant": "MdProgressIndicatorVariant",
      "Wave": "bool",
      "WaveAmplitude": "double",
      "WaveLength": "double",
      "WaveSpeed": "double",
      "OnComplete": "EventCallback"
    },
    "enums": {
      "MdProgressIndicatorVariant": {
        "circular": "Circular",
        "linear": "Linear"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-loading-indicator": {
    "name": "MdLoadingIndicator",
    "referenceType": "MdLoadingIndicator",
    "label": "Loading Indicator",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdLoadingIndicator Label=\"Loading projects\" />",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Density": "int",
      "Label": "string",
      "Variant": "MdLoadingIndicatorVariant"
    },
    "enums": {
      "MdLoadingIndicatorVariant": {
        "contained": "Contained",
        "uncontained": "Uncontained"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-sparkline": {
    "name": "MdSparkline",
    "referenceType": "MdSparkline",
    "label": "Sparkline",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdSparkline Data=\"_spark\" NoAnimation=\"true\" OnMdSparkClick=\"Record\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n    private readonly double?[] _spark = [2, 5, 3, 8, 6, 10];\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "BarWidth": "double?",
      "Color": "string",
      "CornerRadius": "double",
      "Curve": "MdSparklineCurve",
      "Data": "IReadOnlyList<double?>",
      "HeightProp": "string?",
      "Labels": "IReadOnlyList<MdChartAxisValue?>?",
      "LineWidth": "double?",
      "MarkSize": "double?",
      "Max": "double?",
      "Min": "double?",
      "NoAnimation": "bool",
      "ReferenceAreas": "IReadOnlyList<MdSparklineReferenceArea>?",
      "ShowMarks": "MdSparklineShowMarks",
      "ShowTooltip": "bool",
      "Variant": "MdSparklineVariant",
      "OnMdSparkClick": "EventCallback<MdSparklineSparkClickEventArgs>",
      "ChildContent": "RenderFragment?"
    },
    "enums": {
      "MdSparklineCurve": {
        "linear": "Linear",
        "monotone": "Monotone",
        "smooth": "Smooth",
        "step": "Step",
        "step-before": "StepBefore",
        "step-middle": "StepMiddle"
      },
      "MdSparklineShowMarks": {
        "all": "All",
        "edges": "Edges",
        "extremes": "Extremes",
        "none": "None"
      },
      "MdSparklineVariant": {
        "area": "Area",
        "bar": "Bar",
        "line": "Line"
      }
    },
    "slots": {},
    "methods": {
      "refreshTheme": {
        "name": "RefreshThemeAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "resize": {
        "name": "ResizeAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {
      "MdSparklineSparkClickEventArgs": {
        "fields": [
          {
            "type": "double",
            "name": "DataIndex"
          },
          {
            "type": "double?",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdSparklineSparkClickEventArgs : EventArgs\n{\n    public required double DataIndex { get; init; }\n    public required double? Value { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-area-chart": {
    "name": "MdAreaChart",
    "referenceType": "MdAreaChart",
    "label": "Area Chart",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdAreaChart Label=\"Weekly activity\" Series=\"_series\" NoAnimation=\"true\" Height=\"220px\" />\n\n@code {\n    private readonly MdChartSeries[] _series = [new([2, 5, 3, 8]) { Label = \"Projects\" }];\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Animation": "MdAreaChartAnimation",
      "AnimationDuration": "double?",
      "AxisTicks": "bool",
      "ConnectNulls": "bool",
      "Curve": "MdAreaChartCurve",
      "Density": "int",
      "FillOpacity": "double",
      "Grid": "MdAreaChartGrid",
      "Height": "string?",
      "Inverted": "bool",
      "Label": "string",
      "LabelEmpty": "string",
      "LabelPlot": "string",
      "LabelPoint": "string",
      "LabelZoomEnd": "string",
      "LabelZoomStart": "string",
      "Legend": "MdAreaChartLegend",
      "LineWidth": "double?",
      "Loading": "bool",
      "LoadingLabel": "string",
      "Locale": "string",
      "MarkSize": "double?",
      "NoAnimation": "bool",
      "Series": "IReadOnlyList<MdChartSeries>",
      "SeriesLabels": "bool",
      "ShowLabels": "bool",
      "ShowLine": "bool",
      "ShowMarks": "bool",
      "Stack": "MdAreaChartStack",
      "Subtitle": "string?",
      "Summary": "string",
      "TableLabels": "MdChartTableLabels?",
      "TitleAlign": "MdAreaChartTitleAlign",
      "Tooltip": "MdAreaChartTooltip",
      "XAxis": "MdChartAxis?",
      "YAxis": "MdChartAxis?",
      "Zoom": "MdAreaChartZoom",
      "OnMdAxisClick": "EventCallback<MdAreaChartAxisClickEventArgs>",
      "OnMdZoom": "EventCallback<MdAreaChartZoomEventArgs>",
      "ChildContent": "RenderFragment?"
    },
    "enums": {
      "MdAreaChartAnimation": {
        "draw": "Draw",
        "expressive": "Expressive",
        "fade": "Fade",
        "grow": "Grow",
        "none": "None",
        "stagger": "Stagger"
      },
      "MdAreaChartCurve": {
        "linear": "Linear",
        "monotone": "Monotone",
        "smooth": "Smooth",
        "step": "Step",
        "step-before": "StepBefore",
        "step-middle": "StepMiddle"
      },
      "MdAreaChartGrid": {
        "both": "Both",
        "horizontal": "Horizontal",
        "none": "None",
        "vertical": "Vertical"
      },
      "MdAreaChartLegend": {
        "bottom": "Bottom",
        "bottom-end": "BottomEnd",
        "bottom-start": "BottomStart",
        "left": "Left",
        "none": "None",
        "right": "Right",
        "top": "Top",
        "top-end": "TopEnd",
        "top-start": "TopStart"
      },
      "MdAreaChartStack": {
        "none": "None",
        "normal": "Normal",
        "percentage": "Percentage",
        "silhouette": "Silhouette",
        "wiggle": "Wiggle"
      },
      "MdAreaChartTitleAlign": {
        "center": "Center",
        "end": "End",
        "start": "Start"
      },
      "MdAreaChartTooltip": {
        "axis": "Axis",
        "item": "Item",
        "none": "None"
      },
      "MdAreaChartZoom": {
        "both": "Both",
        "inside": "Inside",
        "none": "None",
        "slider": "Slider"
      }
    },
    "slots": {},
    "methods": {
      "refreshTheme": {
        "name": "RefreshThemeAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "resetZoom": {
        "name": "ResetZoomAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "resize": {
        "name": "ResizeAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "setZoom": {
        "name": "SetZoomAsync",
        "returnType": "Task",
        "parameters": "int startIndex, int endIndex, CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {
      "MdAreaChartAxisClickEventArgs": {
        "fields": [
          {
            "type": "double",
            "name": "DataIndex"
          }
        ],
        "declaration": "public sealed class MdAreaChartAxisClickEventArgs : EventArgs\n{\n    public required double DataIndex { get; init; }\n}"
      },
      "MdAreaChartZoomEventArgs": {
        "fields": [
          {
            "type": "double",
            "name": "StartIndex"
          },
          {
            "type": "double",
            "name": "EndIndex"
          },
          {
            "type": "bool",
            "name": "Reset"
          }
        ],
        "declaration": "public sealed class MdAreaChartZoomEventArgs : EventArgs\n{\n    public required double StartIndex { get; init; }\n    public required double EndIndex { get; init; }\n    public required bool Reset { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {
      "heightProp": "Height"
    }
  },
  "awc-bar-chart": {
    "name": "MdBarChart",
    "referenceType": "MdBarChart",
    "label": "Bar Chart",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdBarChart Label=\"Weekly activity\" Series=\"_series\" NoAnimation=\"true\" Height=\"220px\" Clickable=\"true\" OnMdBarClick=\"Record\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n    private readonly MdChartSeries[] _series = [new([2, 5, 3, 8]) { Label = \"Projects\" }];\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Animation": "MdBarChartAnimation",
      "AnimationDuration": "double?",
      "AxisTicks": "bool",
      "BarGap": "MdChartLength?",
      "BarWidth": "double?",
      "CategoryGap": "MdChartLength?",
      "Chevron": "bool",
      "Clickable": "bool",
      "CornerRadius": "double",
      "Density": "int",
      "Height": "string?",
      "Label": "string",
      "LabelPlot": "string",
      "LabelPoint": "string",
      "LabelZoomEnd": "string",
      "LabelZoomStart": "string",
      "Layout": "MdBarChartLayout",
      "Legend": "MdBarChartLegend",
      "Loading": "bool",
      "LoadingLabel": "string",
      "Locale": "string",
      "NoAnimation": "bool",
      "Polar": "bool",
      "PolarHole": "double?",
      "PolarSweep": "double?",
      "Series": "IReadOnlyList<MdChartSeries>",
      "ShowLabels": "bool",
      "ShowTotals": "bool",
      "Stack": "MdBarChartStack",
      "Subtitle": "string?",
      "TitleAlign": "MdBarChartTitleAlign",
      "Tooltip": "MdBarChartTooltip",
      "XAxis": "MdChartAxis?",
      "YAxis": "MdChartAxis?",
      "YAxis2": "MdChartAxis?",
      "Zoom": "MdBarChartZoom",
      "OnMdBarClick": "EventCallback<MdBarChartBarClickEventArgs>",
      "OnMdZoom": "EventCallback<MdBarChartZoomEventArgs>",
      "ChildContent": "RenderFragment?"
    },
    "enums": {
      "MdBarChartAnimation": {
        "draw": "Draw",
        "expressive": "Expressive",
        "fade": "Fade",
        "grow": "Grow",
        "none": "None",
        "stagger": "Stagger"
      },
      "MdBarChartLayout": {
        "horizontal": "Horizontal",
        "vertical": "Vertical"
      },
      "MdBarChartLegend": {
        "bottom": "Bottom",
        "bottom-end": "BottomEnd",
        "bottom-start": "BottomStart",
        "left": "Left",
        "none": "None",
        "right": "Right",
        "top": "Top",
        "top-end": "TopEnd",
        "top-start": "TopStart"
      },
      "MdBarChartStack": {
        "none": "None",
        "normal": "Normal",
        "percentage": "Percentage",
        "silhouette": "Silhouette",
        "wiggle": "Wiggle"
      },
      "MdBarChartTitleAlign": {
        "center": "Center",
        "end": "End",
        "start": "Start"
      },
      "MdBarChartTooltip": {
        "axis": "Axis",
        "item": "Item",
        "none": "None"
      },
      "MdBarChartZoom": {
        "both": "Both",
        "inside": "Inside",
        "none": "None",
        "slider": "Slider"
      }
    },
    "slots": {},
    "methods": {
      "refreshTheme": {
        "name": "RefreshThemeAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "resetZoom": {
        "name": "ResetZoomAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "resize": {
        "name": "ResizeAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "setZoom": {
        "name": "SetZoomAsync",
        "returnType": "Task",
        "parameters": "int startIndex, int endIndex, CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {
      "MdBarChartBarClickEventArgs": {
        "fields": [
          {
            "type": "double",
            "name": "DataIndex"
          },
          {
            "type": "double",
            "name": "SeriesIndex"
          },
          {
            "type": "double?",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdBarChartBarClickEventArgs : EventArgs\n{\n    public required double DataIndex { get; init; }\n    public required double SeriesIndex { get; init; }\n    public required double? Value { get; init; }\n}"
      },
      "MdBarChartZoomEventArgs": {
        "fields": [
          {
            "type": "double",
            "name": "StartIndex"
          },
          {
            "type": "double",
            "name": "EndIndex"
          },
          {
            "type": "bool",
            "name": "Reset"
          }
        ],
        "declaration": "public sealed class MdBarChartZoomEventArgs : EventArgs\n{\n    public required double StartIndex { get; init; }\n    public required double EndIndex { get; init; }\n    public required bool Reset { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {
      "heightProp": "Height"
    }
  },
  "awc-line-chart": {
    "name": "MdLineChart",
    "referenceType": "MdLineChart",
    "label": "Line Chart",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdLineChart Label=\"Weekly activity\" Series=\"_line\" NoAnimation=\"true\" Height=\"220px\" />\n\n@code {\n    private readonly MdLineChartSeries[] _line = [new([new(1, 2), new(2, 5), new(3, 3), new(4, 8)]) { Label = \"Projects\" }];\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Animation": "MdLineChartAnimation",
      "AnimationDuration": "double?",
      "Area": "bool",
      "AxisTicks": "bool",
      "ConnectNulls": "bool",
      "Curve": "MdLineChartCurve",
      "Density": "int",
      "Grid": "MdLineChartGrid",
      "Height": "string?",
      "Inverted": "bool",
      "Label": "string",
      "LabelEmpty": "string",
      "LabelPlot": "string",
      "LabelPoint": "string",
      "LabelZoomEnd": "string",
      "LabelZoomStart": "string",
      "Legend": "MdLineChartLegend",
      "LineWidth": "double?",
      "Loading": "bool",
      "LoadingLabel": "string",
      "Locale": "string",
      "MarkLines": "IReadOnlyList<MdChartMarkLine>?",
      "MarkSize": "double?",
      "NoAnimation": "bool",
      "Series": "IReadOnlyList<MdLineChartSeries>",
      "SeriesLabels": "bool",
      "ShowLabels": "bool",
      "ShowLine": "bool",
      "ShowMarks": "bool",
      "Stack": "MdLineChartStack",
      "Subtitle": "string?",
      "Summary": "string",
      "TableLabels": "MdChartTableLabels?",
      "TitleAlign": "MdLineChartTitleAlign",
      "Tooltip": "MdLineChartTooltip",
      "XAxis": "MdChartAxis?",
      "YAxes": "IReadOnlyList<MdChartAxis>?",
      "YAxis": "MdChartAxis?",
      "Zoom": "MdLineChartZoom",
      "OnMdAxisClick": "EventCallback<MdLineChartAxisClickEventArgs>",
      "OnMdZoom": "EventCallback<MdLineChartZoomEventArgs>",
      "ChildContent": "RenderFragment?"
    },
    "enums": {
      "MdLineChartAnimation": {
        "draw": "Draw",
        "expressive": "Expressive",
        "fade": "Fade",
        "grow": "Grow",
        "none": "None",
        "stagger": "Stagger"
      },
      "MdLineChartCurve": {
        "linear": "Linear",
        "monotone": "Monotone",
        "smooth": "Smooth",
        "step": "Step",
        "step-before": "StepBefore",
        "step-middle": "StepMiddle"
      },
      "MdLineChartGrid": {
        "both": "Both",
        "horizontal": "Horizontal",
        "none": "None",
        "vertical": "Vertical"
      },
      "MdLineChartLegend": {
        "bottom": "Bottom",
        "bottom-end": "BottomEnd",
        "bottom-start": "BottomStart",
        "left": "Left",
        "none": "None",
        "right": "Right",
        "top": "Top",
        "top-end": "TopEnd",
        "top-start": "TopStart"
      },
      "MdLineChartStack": {
        "none": "None",
        "normal": "Normal",
        "percentage": "Percentage",
        "silhouette": "Silhouette",
        "wiggle": "Wiggle"
      },
      "MdLineChartTitleAlign": {
        "center": "Center",
        "end": "End",
        "start": "Start"
      },
      "MdLineChartTooltip": {
        "axis": "Axis",
        "item": "Item",
        "none": "None"
      },
      "MdLineChartZoom": {
        "both": "Both",
        "inside": "Inside",
        "none": "None",
        "slider": "Slider"
      }
    },
    "slots": {},
    "methods": {
      "refreshTheme": {
        "name": "RefreshThemeAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "resetZoom": {
        "name": "ResetZoomAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "resize": {
        "name": "ResizeAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "setZoom": {
        "name": "SetZoomAsync",
        "returnType": "Task",
        "parameters": "int startIndex, int endIndex, CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {
      "MdLineChartAxisClickEventArgs": {
        "fields": [
          {
            "type": "double",
            "name": "DataIndex"
          }
        ],
        "declaration": "public sealed class MdLineChartAxisClickEventArgs : EventArgs\n{\n    public required double DataIndex { get; init; }\n}"
      },
      "MdLineChartZoomEventArgs": {
        "fields": [
          {
            "type": "double",
            "name": "StartIndex"
          },
          {
            "type": "double",
            "name": "EndIndex"
          },
          {
            "type": "bool",
            "name": "Reset"
          }
        ],
        "declaration": "public sealed class MdLineChartZoomEventArgs : EventArgs\n{\n    public required double StartIndex { get; init; }\n    public required double EndIndex { get; init; }\n    public required bool Reset { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {
      "heightProp": "Height"
    }
  },
  "awc-pie-chart": {
    "name": "MdPieChart",
    "referenceType": "MdPieChart",
    "label": "Pie Chart",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdPieChart Label=\"Project allocation\" Data=\"_pie\" NoAnimation=\"true\" Height=\"220px\" OnMdSliceClick=\"Record\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_actions)</output>\n\n@code {\n    private int _actions;\n    private void Record() => _actions++;\n    private readonly MdPieDatum[] _pie = [new(\"Design\", 6), new(\"Code\", 4)];\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Animation": "MdPieChartAnimation",
      "AnimationDuration": "double?",
      "CornerRadius": "double",
      "Data": "IReadOnlyList<MdPieDatum>",
      "Density": "int",
      "EndAngle": "double",
      "Gradient": "bool",
      "Height": "string?",
      "Highlight": "MdPieChartHighlight",
      "InnerRadius": "MdChartLength?",
      "Label": "string",
      "LabelEmpty": "string",
      "LabelMode": "MdPieChartLabelMode?",
      "LabelPlot": "string",
      "LabelPoint": "string",
      "Legend": "MdPieChartLegend",
      "Loading": "bool",
      "LoadingLabel": "string",
      "Locale": "string",
      "Monochrome": "string?",
      "NoAnimation": "bool",
      "OuterRadius": "MdChartLength?",
      "PaddingAngle": "double",
      "RingWidths": "IReadOnlyList<double>?",
      "ShowLabels": "bool",
      "StartAngle": "double",
      "Subtitle": "string?",
      "Summary": "string",
      "TableLabels": "MdChartTableLabels?",
      "TitleAlign": "MdPieChartTitleAlign",
      "Tooltip": "MdPieChartTooltip",
      "OnMdSliceClick": "EventCallback<MdPieChartSliceClickEventArgs>",
      "ChildContent": "RenderFragment?"
    },
    "enums": {
      "MdPieChartAnimation": {
        "draw": "Draw",
        "expressive": "Expressive",
        "fade": "Fade",
        "grow": "Grow",
        "none": "None",
        "stagger": "Stagger"
      },
      "MdPieChartHighlight": {
        "none": "None",
        "series": "Series",
        "slice": "Slice"
      },
      "MdPieChartLabelMode": {
        "both": "Both",
        "name": "Name",
        "value": "Value"
      },
      "MdPieChartLegend": {
        "bottom": "Bottom",
        "bottom-end": "BottomEnd",
        "bottom-start": "BottomStart",
        "left": "Left",
        "none": "None",
        "right": "Right",
        "top": "Top",
        "top-end": "TopEnd",
        "top-start": "TopStart"
      },
      "MdPieChartTitleAlign": {
        "center": "Center",
        "end": "End",
        "start": "Start"
      },
      "MdPieChartTooltip": {
        "axis": "Axis",
        "item": "Item",
        "none": "None"
      }
    },
    "slots": {
      "labelMode": "LabelMode"
    },
    "methods": {
      "refreshTheme": {
        "name": "RefreshThemeAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      },
      "resize": {
        "name": "ResizeAsync",
        "returnType": "Task",
        "parameters": "CancellationToken cancellationToken = default"
      }
    },
    "eventTypes": {
      "MdPieChartSliceClickEventArgs": {
        "fields": [
          {
            "type": "double",
            "name": "DataIndex"
          },
          {
            "type": "double",
            "name": "SeriesIndex"
          },
          {
            "type": "double?",
            "name": "Value"
          }
        ],
        "declaration": "public sealed class MdPieChartSliceClickEventArgs : EventArgs\n{\n    public required double DataIndex { get; init; }\n    public required double SeriesIndex { get; init; }\n    public required double? Value { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {
      "heightProp": "Height"
    }
  },
  "awc-organization-chart": {
    "name": "MdOrganizationChart",
    "referenceType": "MdOrganizationChart",
    "label": "Organization Chart",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdOrganizationChart Label=\"Project team\" Nodes=\"_team\" SelectionMode=\"MdOrganizationChartSelectionMode.Single\" OnMdSelectionChange=\"args => _person = args.Id\" />\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(_person)</output>\n\n@code {\n    private string _person = \"\";\n    private readonly MdOrganizationChartNode[] _team = [new(\"ada\", \"Ada\") { Children = [new(\"grace\", \"Grace\"), new(\"alan\", \"Alan\")] }];\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "CollapseLabel": "string",
      "Collapsible": "bool",
      "Density": "int",
      "ExpandLabel": "string",
      "Label": "string",
      "Orientation": "MdOrganizationChartOrientation",
      "SelectionMode": "MdOrganizationChartSelectionMode",
      "OnMdNodeToggle": "EventCallback<MdOrganizationChartNodeToggleEventArgs>",
      "OnMdSelectionChange": "EventCallback<MdOrganizationChartSelectionChangeEventArgs>",
      "Nodes": "IReadOnlyList<MdOrganizationChartNode>"
    },
    "enums": {
      "MdOrganizationChartOrientation": {
        "horizontal": "Horizontal",
        "vertical": "Vertical"
      },
      "MdOrganizationChartSelectionMode": {
        "multiple": "Multiple",
        "none": "None",
        "single": "Single"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {
      "MdOrganizationChartNodeToggleEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Id"
          },
          {
            "type": "bool",
            "name": "Expanded"
          }
        ],
        "declaration": "public sealed class MdOrganizationChartNodeToggleEventArgs : EventArgs\n{\n    public required string Id { get; init; }\n    public required bool Expanded { get; init; }\n}"
      },
      "MdOrganizationChartSelectionChangeEventArgs": {
        "fields": [
          {
            "type": "string",
            "name": "Id"
          },
          {
            "type": "string[]",
            "name": "SelectedIds"
          }
        ],
        "declaration": "public sealed class MdOrganizationChartSelectionChangeEventArgs : EventArgs\n{\n    public required string Id { get; init; }\n    public required string[] SelectedIds { get; init; }\n}"
      }
    },
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-table": {
    "name": "MdTable",
    "referenceType": "MdTable",
    "label": "Table",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTableContainer Table=\"_table\" @bind-Sort=\"_sort\" OnExpandRequest=\"change => _expanded = change.Expanded\">\n    <Toolbar><MdTableToolbar Headline=\"Projects\" SupportingText=\"Team workspace\" /></Toolbar>\n    <Pagination><MdTablePagination Count=\"4\" @bind-Value=\"_page\" RowsPerPageOptions=\"2,4\" /></Pagination>\n    <ChildContent>\n        <MdTableHead><MdTableRow Key=\"heading\">\n            <MdTableCell><MdTableSortLabel Column=\"name\" Label=\"Project\" /></MdTableCell>\n            <MdTableCell Text=\"Details\" />\n        </MdTableRow></MdTableHead>\n        <MdTableBody>\n            @foreach (var name in VisibleRows)\n            {\n                <MdTableRow @key=\"name\" Key=\"@name\" Details=\"Project workspace\" Expanded=\"_expanded\">\n                    <MdTableCell Text=\"@name\" RowHeader=\"true\" />\n                    <MdTableCell><MdTableExpandToggle ButtonLabel=\"Project details\" /></MdTableCell>\n                </MdTableRow>\n            }\n        </MdTableBody>\n        <MdTableFoot><MdTableRow Key=\"footer\"><MdTableCell Text=\"4 projects\" /><MdTableCell Text=\"\" /></MdTableRow></MdTableFoot>\n    </ChildContent>\n</MdTableContainer>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(\"page \" + (_page.Page + 1) + \"; sort \" + _sort.Direction + \"; expanded \" + _expanded)</output>\n\n@code {\n    private readonly MdTableSettings _table = new() { Label = \"Projects\", ColumnTemplate = \"1fr 100px\" };\n    private MdTableSortState _sort = new(\"\", MdTableSortDirection.None);\n    private MdTablePageState _page = new(0, 2);\n    private bool _expanded;\n    private static readonly string[] Projects = [\"Aurora\", \"Orbit\", \"Atlas\", \"Nova\"];\n    private IEnumerable<string> VisibleRows => (_sort.Direction switch\n    {\n        MdTableSortDirection.Ascending => Projects.Order(StringComparer.Ordinal),\n        MdTableSortDirection.Descending => Projects.OrderDescending(StringComparer.Ordinal),\n        _ => Projects.AsEnumerable()\n    }).Skip(_page.Page * _page.RowsPerPage).Take(_page.RowsPerPage);\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Caption": "string",
      "ColumnTemplate": "string",
      "Columns": "int",
      "Density": "MdTableDensity",
      "Empty": "bool",
      "FrozenHeader": "bool",
      "Hoverable": "bool",
      "KeepHeight": "bool",
      "Label": "string",
      "Loading": "bool",
      "LoadingMode": "MdTableLoadingMode",
      "LoadingRows": "double",
      "MinWidth": "string",
      "Motion": "MdTableMotion",
      "NoDividers": "bool",
      "PinIcon": "string",
      "PinMode": "MdTablePinMode",
      "RowCount": "double",
      "RowOffset": "double",
      "Scrollbar": "MdTableScrollbar",
      "SortBy": "string",
      "SortOrder": "MdTableSortOrder",
      "StickyFooter": "bool",
      "StickyHeader": "bool",
      "Striped": "bool",
      "Summary": "string",
      "ChildContent": "RenderFragment?",
      "Data": "MdTableData?",
      "Sort": "MdTableSortState",
      "SortChanged": "EventCallback<MdTableSortState>",
      "Selection": "MdTableSelectionMode",
      "OnExpandRequest": "EventCallback<MdTableExpansion>",
      "OnSelectionChange": "EventCallback<MdTableSelection>"
    },
    "enums": {
      "MdTableLoadingMode": {
        "overlay": "Overlay",
        "skeleton": "Skeleton"
      },
      "MdTableMotion": {
        "expressive": "Expressive",
        "none": "None"
      },
      "MdTablePinMode": {
        "stack": "Stack",
        "static": "Static"
      },
      "MdTableScrollbar": {
        "gutter": "Gutter",
        "overlay": "Overlay"
      },
      "MdTableSortOrder": {
        "asc": "Asc",
        "desc": "Desc",
        "none": "None"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-table-container": {
    "name": "MdTableContainer",
    "referenceType": "MdTableContainer",
    "label": "Table Container",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTableContainer Table=\"_table\" @bind-Sort=\"_sort\" OnExpandRequest=\"change => _expanded = change.Expanded\">\n    <Toolbar><MdTableToolbar Headline=\"Projects\" SupportingText=\"Team workspace\" /></Toolbar>\n    <Pagination><MdTablePagination Count=\"4\" @bind-Value=\"_page\" RowsPerPageOptions=\"2,4\" /></Pagination>\n    <ChildContent>\n        <MdTableHead><MdTableRow Key=\"heading\">\n            <MdTableCell><MdTableSortLabel Column=\"name\" Label=\"Project\" /></MdTableCell>\n            <MdTableCell Text=\"Details\" />\n        </MdTableRow></MdTableHead>\n        <MdTableBody>\n            @foreach (var name in VisibleRows)\n            {\n                <MdTableRow @key=\"name\" Key=\"@name\" Details=\"Project workspace\" Expanded=\"_expanded\">\n                    <MdTableCell Text=\"@name\" RowHeader=\"true\" />\n                    <MdTableCell><MdTableExpandToggle ButtonLabel=\"Project details\" /></MdTableCell>\n                </MdTableRow>\n            }\n        </MdTableBody>\n        <MdTableFoot><MdTableRow Key=\"footer\"><MdTableCell Text=\"4 projects\" /><MdTableCell Text=\"\" /></MdTableRow></MdTableFoot>\n    </ChildContent>\n</MdTableContainer>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(\"page \" + (_page.Page + 1) + \"; sort \" + _sort.Direction + \"; expanded \" + _expanded)</output>\n\n@code {\n    private readonly MdTableSettings _table = new() { Label = \"Projects\", ColumnTemplate = \"1fr 100px\" };\n    private MdTableSortState _sort = new(\"\", MdTableSortDirection.None);\n    private MdTablePageState _page = new(0, 2);\n    private bool _expanded;\n    private static readonly string[] Projects = [\"Aurora\", \"Orbit\", \"Atlas\", \"Nova\"];\n    private IEnumerable<string> VisibleRows => (_sort.Direction switch\n    {\n        MdTableSortDirection.Ascending => Projects.Order(StringComparer.Ordinal),\n        MdTableSortDirection.Descending => Projects.OrderDescending(StringComparer.Ordinal),\n        _ => Projects.AsEnumerable()\n    }).Skip(_page.Page * _page.RowsPerPage).Take(_page.RowsPerPage);\n}",
    "parameters": {
      "AdditionalAttributes": "IReadOnlyDictionary<string, object>?",
      "Elevation": "int?",
      "MaxHeight": "string",
      "MinHeight": "string",
      "Shape": "MdTableContainerShape",
      "Variant": "MdTableContainerVariant",
      "Vibrant": "bool",
      "ChildContent": "RenderFragment?",
      "Data": "MdTableData?",
      "Table": "MdTableSettings",
      "Sort": "MdTableSortState",
      "SortChanged": "EventCallback<MdTableSortState>",
      "Selection": "MdTableSelectionMode",
      "OnExpandRequest": "EventCallback<MdTableExpansion>",
      "OnSelectionChange": "EventCallback<MdTableSelection>",
      "Toolbar": "RenderFragment?",
      "Pagination": "RenderFragment?"
    },
    "enums": {
      "MdTableContainerShape": {
        "extra-large": "ExtraLarge",
        "large": "Large",
        "medium": "Medium",
        "none": "None",
        "small": "Small"
      },
      "MdTableContainerVariant": {
        "elevated": "Elevated",
        "filled": "Filled",
        "flat": "Flat",
        "outlined": "Outlined"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {
      "Sort": {
        "field": "_sort",
        "type": "MdTableSortState",
        "declaration": "private MdTableSortState _sort = new(\"\", MdTableSortDirection.None);"
      }
    },
    "propertyAliases": {}
  },
  "awc-table-head": {
    "name": "MdTableHead",
    "referenceType": "MdTableHead",
    "label": "Table Head",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTableContainer Table=\"_table\" @bind-Sort=\"_sort\" OnExpandRequest=\"change => _expanded = change.Expanded\">\n    <Toolbar><MdTableToolbar Headline=\"Projects\" SupportingText=\"Team workspace\" /></Toolbar>\n    <Pagination><MdTablePagination Count=\"4\" @bind-Value=\"_page\" RowsPerPageOptions=\"2,4\" /></Pagination>\n    <ChildContent>\n        <MdTableHead><MdTableRow Key=\"heading\">\n            <MdTableCell><MdTableSortLabel Column=\"name\" Label=\"Project\" /></MdTableCell>\n            <MdTableCell Text=\"Details\" />\n        </MdTableRow></MdTableHead>\n        <MdTableBody>\n            @foreach (var name in VisibleRows)\n            {\n                <MdTableRow @key=\"name\" Key=\"@name\" Details=\"Project workspace\" Expanded=\"_expanded\">\n                    <MdTableCell Text=\"@name\" RowHeader=\"true\" />\n                    <MdTableCell><MdTableExpandToggle ButtonLabel=\"Project details\" /></MdTableCell>\n                </MdTableRow>\n            }\n        </MdTableBody>\n        <MdTableFoot><MdTableRow Key=\"footer\"><MdTableCell Text=\"4 projects\" /><MdTableCell Text=\"\" /></MdTableRow></MdTableFoot>\n    </ChildContent>\n</MdTableContainer>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(\"page \" + (_page.Page + 1) + \"; sort \" + _sort.Direction + \"; expanded \" + _expanded)</output>\n\n@code {\n    private readonly MdTableSettings _table = new() { Label = \"Projects\", ColumnTemplate = \"1fr 100px\" };\n    private MdTableSortState _sort = new(\"\", MdTableSortDirection.None);\n    private MdTablePageState _page = new(0, 2);\n    private bool _expanded;\n    private static readonly string[] Projects = [\"Aurora\", \"Orbit\", \"Atlas\", \"Nova\"];\n    private IEnumerable<string> VisibleRows => (_sort.Direction switch\n    {\n        MdTableSortDirection.Ascending => Projects.Order(StringComparer.Ordinal),\n        MdTableSortDirection.Descending => Projects.OrderDescending(StringComparer.Ordinal),\n        _ => Projects.AsEnumerable()\n    }).Skip(_page.Page * _page.RowsPerPage).Take(_page.RowsPerPage);\n}",
    "parameters": {
      "ChildContent": "RenderFragment?"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-table-body": {
    "name": "MdTableBody",
    "referenceType": "MdTableBody",
    "label": "Table Body",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTableContainer Table=\"_table\" @bind-Sort=\"_sort\" OnExpandRequest=\"change => _expanded = change.Expanded\">\n    <Toolbar><MdTableToolbar Headline=\"Projects\" SupportingText=\"Team workspace\" /></Toolbar>\n    <Pagination><MdTablePagination Count=\"4\" @bind-Value=\"_page\" RowsPerPageOptions=\"2,4\" /></Pagination>\n    <ChildContent>\n        <MdTableHead><MdTableRow Key=\"heading\">\n            <MdTableCell><MdTableSortLabel Column=\"name\" Label=\"Project\" /></MdTableCell>\n            <MdTableCell Text=\"Details\" />\n        </MdTableRow></MdTableHead>\n        <MdTableBody>\n            @foreach (var name in VisibleRows)\n            {\n                <MdTableRow @key=\"name\" Key=\"@name\" Details=\"Project workspace\" Expanded=\"_expanded\">\n                    <MdTableCell Text=\"@name\" RowHeader=\"true\" />\n                    <MdTableCell><MdTableExpandToggle ButtonLabel=\"Project details\" /></MdTableCell>\n                </MdTableRow>\n            }\n        </MdTableBody>\n        <MdTableFoot><MdTableRow Key=\"footer\"><MdTableCell Text=\"4 projects\" /><MdTableCell Text=\"\" /></MdTableRow></MdTableFoot>\n    </ChildContent>\n</MdTableContainer>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(\"page \" + (_page.Page + 1) + \"; sort \" + _sort.Direction + \"; expanded \" + _expanded)</output>\n\n@code {\n    private readonly MdTableSettings _table = new() { Label = \"Projects\", ColumnTemplate = \"1fr 100px\" };\n    private MdTableSortState _sort = new(\"\", MdTableSortDirection.None);\n    private MdTablePageState _page = new(0, 2);\n    private bool _expanded;\n    private static readonly string[] Projects = [\"Aurora\", \"Orbit\", \"Atlas\", \"Nova\"];\n    private IEnumerable<string> VisibleRows => (_sort.Direction switch\n    {\n        MdTableSortDirection.Ascending => Projects.Order(StringComparer.Ordinal),\n        MdTableSortDirection.Descending => Projects.OrderDescending(StringComparer.Ordinal),\n        _ => Projects.AsEnumerable()\n    }).Skip(_page.Page * _page.RowsPerPage).Take(_page.RowsPerPage);\n}",
    "parameters": {
      "ChildContent": "RenderFragment?"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-table-foot": {
    "name": "MdTableFoot",
    "referenceType": "MdTableFoot",
    "label": "Table Foot",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTableContainer Table=\"_table\" @bind-Sort=\"_sort\" OnExpandRequest=\"change => _expanded = change.Expanded\">\n    <Toolbar><MdTableToolbar Headline=\"Projects\" SupportingText=\"Team workspace\" /></Toolbar>\n    <Pagination><MdTablePagination Count=\"4\" @bind-Value=\"_page\" RowsPerPageOptions=\"2,4\" /></Pagination>\n    <ChildContent>\n        <MdTableHead><MdTableRow Key=\"heading\">\n            <MdTableCell><MdTableSortLabel Column=\"name\" Label=\"Project\" /></MdTableCell>\n            <MdTableCell Text=\"Details\" />\n        </MdTableRow></MdTableHead>\n        <MdTableBody>\n            @foreach (var name in VisibleRows)\n            {\n                <MdTableRow @key=\"name\" Key=\"@name\" Details=\"Project workspace\" Expanded=\"_expanded\">\n                    <MdTableCell Text=\"@name\" RowHeader=\"true\" />\n                    <MdTableCell><MdTableExpandToggle ButtonLabel=\"Project details\" /></MdTableCell>\n                </MdTableRow>\n            }\n        </MdTableBody>\n        <MdTableFoot><MdTableRow Key=\"footer\"><MdTableCell Text=\"4 projects\" /><MdTableCell Text=\"\" /></MdTableRow></MdTableFoot>\n    </ChildContent>\n</MdTableContainer>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(\"page \" + (_page.Page + 1) + \"; sort \" + _sort.Direction + \"; expanded \" + _expanded)</output>\n\n@code {\n    private readonly MdTableSettings _table = new() { Label = \"Projects\", ColumnTemplate = \"1fr 100px\" };\n    private MdTableSortState _sort = new(\"\", MdTableSortDirection.None);\n    private MdTablePageState _page = new(0, 2);\n    private bool _expanded;\n    private static readonly string[] Projects = [\"Aurora\", \"Orbit\", \"Atlas\", \"Nova\"];\n    private IEnumerable<string> VisibleRows => (_sort.Direction switch\n    {\n        MdTableSortDirection.Ascending => Projects.Order(StringComparer.Ordinal),\n        MdTableSortDirection.Descending => Projects.OrderDescending(StringComparer.Ordinal),\n        _ => Projects.AsEnumerable()\n    }).Skip(_page.Page * _page.RowsPerPage).Take(_page.RowsPerPage);\n}",
    "parameters": {
      "ChildContent": "RenderFragment?"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-table-row": {
    "name": "MdTableRow",
    "referenceType": "MdTableRow",
    "label": "Table Row",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTableContainer Table=\"_table\" @bind-Sort=\"_sort\" OnExpandRequest=\"change => _expanded = change.Expanded\">\n    <Toolbar><MdTableToolbar Headline=\"Projects\" SupportingText=\"Team workspace\" /></Toolbar>\n    <Pagination><MdTablePagination Count=\"4\" @bind-Value=\"_page\" RowsPerPageOptions=\"2,4\" /></Pagination>\n    <ChildContent>\n        <MdTableHead><MdTableRow Key=\"heading\">\n            <MdTableCell><MdTableSortLabel Column=\"name\" Label=\"Project\" /></MdTableCell>\n            <MdTableCell Text=\"Details\" />\n        </MdTableRow></MdTableHead>\n        <MdTableBody>\n            @foreach (var name in VisibleRows)\n            {\n                <MdTableRow @key=\"name\" Key=\"@name\" Details=\"Project workspace\" Expanded=\"_expanded\">\n                    <MdTableCell Text=\"@name\" RowHeader=\"true\" />\n                    <MdTableCell><MdTableExpandToggle ButtonLabel=\"Project details\" /></MdTableCell>\n                </MdTableRow>\n            }\n        </MdTableBody>\n        <MdTableFoot><MdTableRow Key=\"footer\"><MdTableCell Text=\"4 projects\" /><MdTableCell Text=\"\" /></MdTableRow></MdTableFoot>\n    </ChildContent>\n</MdTableContainer>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(\"page \" + (_page.Page + 1) + \"; sort \" + _sort.Direction + \"; expanded \" + _expanded)</output>\n\n@code {\n    private readonly MdTableSettings _table = new() { Label = \"Projects\", ColumnTemplate = \"1fr 100px\" };\n    private MdTableSortState _sort = new(\"\", MdTableSortDirection.None);\n    private MdTablePageState _page = new(0, 2);\n    private bool _expanded;\n    private static readonly string[] Projects = [\"Aurora\", \"Orbit\", \"Atlas\", \"Nova\"];\n    private IEnumerable<string> VisibleRows => (_sort.Direction switch\n    {\n        MdTableSortDirection.Ascending => Projects.Order(StringComparer.Ordinal),\n        MdTableSortDirection.Descending => Projects.OrderDescending(StringComparer.Ordinal),\n        _ => Projects.AsEnumerable()\n    }).Skip(_page.Page * _page.RowsPerPage).Take(_page.RowsPerPage);\n}",
    "parameters": {
      "Clickable": "bool",
      "Disabled": "bool",
      "Expandable": "bool",
      "Highlight": "bool",
      "Selectable": "bool",
      "Selected": "bool",
      "Value": "string",
      "Key": "string",
      "ChildContent": "RenderFragment?",
      "Details": "string?",
      "Expanded": "bool"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-table-cell": {
    "name": "MdTableCell",
    "referenceType": "MdTableCell",
    "label": "Table Cell",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTableContainer Table=\"_table\" @bind-Sort=\"_sort\" OnExpandRequest=\"change => _expanded = change.Expanded\">\n    <Toolbar><MdTableToolbar Headline=\"Projects\" SupportingText=\"Team workspace\" /></Toolbar>\n    <Pagination><MdTablePagination Count=\"4\" @bind-Value=\"_page\" RowsPerPageOptions=\"2,4\" /></Pagination>\n    <ChildContent>\n        <MdTableHead><MdTableRow Key=\"heading\">\n            <MdTableCell><MdTableSortLabel Column=\"name\" Label=\"Project\" /></MdTableCell>\n            <MdTableCell Text=\"Details\" />\n        </MdTableRow></MdTableHead>\n        <MdTableBody>\n            @foreach (var name in VisibleRows)\n            {\n                <MdTableRow @key=\"name\" Key=\"@name\" Details=\"Project workspace\" Expanded=\"_expanded\">\n                    <MdTableCell Text=\"@name\" RowHeader=\"true\" />\n                    <MdTableCell><MdTableExpandToggle ButtonLabel=\"Project details\" /></MdTableCell>\n                </MdTableRow>\n            }\n        </MdTableBody>\n        <MdTableFoot><MdTableRow Key=\"footer\"><MdTableCell Text=\"4 projects\" /><MdTableCell Text=\"\" /></MdTableRow></MdTableFoot>\n    </ChildContent>\n</MdTableContainer>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(\"page \" + (_page.Page + 1) + \"; sort \" + _sort.Direction + \"; expanded \" + _expanded)</output>\n\n@code {\n    private readonly MdTableSettings _table = new() { Label = \"Projects\", ColumnTemplate = \"1fr 100px\" };\n    private MdTableSortState _sort = new(\"\", MdTableSortDirection.None);\n    private MdTablePageState _page = new(0, 2);\n    private bool _expanded;\n    private static readonly string[] Projects = [\"Aurora\", \"Orbit\", \"Atlas\", \"Nova\"];\n    private IEnumerable<string> VisibleRows => (_sort.Direction switch\n    {\n        MdTableSortDirection.Ascending => Projects.Order(StringComparer.Ordinal),\n        MdTableSortDirection.Descending => Projects.OrderDescending(StringComparer.Ordinal),\n        _ => Projects.AsEnumerable()\n    }).Skip(_page.Page * _page.RowsPerPage).Take(_page.RowsPerPage);\n}",
    "parameters": {
      "Align": "MdTableCellAlign",
      "ColSpan": "double",
      "Density": "int",
      "Ellipsis": "bool",
      "NoPinIndicator": "bool",
      "Numeric": "bool",
      "Padding": "MdTableCellPadding",
      "PinIcon": "string",
      "RowSpan": "double",
      "Sticky": "MdTableCellSticky?",
      "Variant": "MdTableCellVariant",
      "Text": "string?",
      "Key": "string?",
      "ChildContent": "RenderFragment?",
      "SelectionLabel": "string?",
      "RowHeader": "bool"
    },
    "enums": {
      "MdTableCellAlign": {
        "center": "Center",
        "end": "End",
        "justify": "Justify",
        "start": "Start"
      },
      "MdTableCellPadding": {
        "checkbox": "Checkbox",
        "default": "Default",
        "none": "None"
      },
      "MdTableCellSticky": {
        "end": "End",
        "start": "Start"
      },
      "MdTableCellVariant": {
        "body": "Body",
        "meta": "Meta"
      }
    },
    "slots": {
      "": "Text"
    },
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-table-toolbar": {
    "name": "MdTableToolbar",
    "referenceType": "MdTableToolbar",
    "label": "Table Toolbar",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTableContainer Table=\"_table\" @bind-Sort=\"_sort\" OnExpandRequest=\"change => _expanded = change.Expanded\">\n    <Toolbar><MdTableToolbar Headline=\"Projects\" SupportingText=\"Team workspace\" /></Toolbar>\n    <Pagination><MdTablePagination Count=\"4\" @bind-Value=\"_page\" RowsPerPageOptions=\"2,4\" /></Pagination>\n    <ChildContent>\n        <MdTableHead><MdTableRow Key=\"heading\">\n            <MdTableCell><MdTableSortLabel Column=\"name\" Label=\"Project\" /></MdTableCell>\n            <MdTableCell Text=\"Details\" />\n        </MdTableRow></MdTableHead>\n        <MdTableBody>\n            @foreach (var name in VisibleRows)\n            {\n                <MdTableRow @key=\"name\" Key=\"@name\" Details=\"Project workspace\" Expanded=\"_expanded\">\n                    <MdTableCell Text=\"@name\" RowHeader=\"true\" />\n                    <MdTableCell><MdTableExpandToggle ButtonLabel=\"Project details\" /></MdTableCell>\n                </MdTableRow>\n            }\n        </MdTableBody>\n        <MdTableFoot><MdTableRow Key=\"footer\"><MdTableCell Text=\"4 projects\" /><MdTableCell Text=\"\" /></MdTableRow></MdTableFoot>\n    </ChildContent>\n</MdTableContainer>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(\"page \" + (_page.Page + 1) + \"; sort \" + _sort.Direction + \"; expanded \" + _expanded)</output>\n\n@code {\n    private readonly MdTableSettings _table = new() { Label = \"Projects\", ColumnTemplate = \"1fr 100px\" };\n    private MdTableSortState _sort = new(\"\", MdTableSortDirection.None);\n    private MdTablePageState _page = new(0, 2);\n    private bool _expanded;\n    private static readonly string[] Projects = [\"Aurora\", \"Orbit\", \"Atlas\", \"Nova\"];\n    private IEnumerable<string> VisibleRows => (_sort.Direction switch\n    {\n        MdTableSortDirection.Ascending => Projects.Order(StringComparer.Ordinal),\n        MdTableSortDirection.Descending => Projects.OrderDescending(StringComparer.Ordinal),\n        _ => Projects.AsEnumerable()\n    }).Skip(_page.Page * _page.RowsPerPage).Take(_page.RowsPerPage);\n}",
    "parameters": {
      "AutoBind": "bool",
      "Compact": "bool",
      "Density": "int",
      "Headline": "string",
      "LabelSelected": "string",
      "NumSelected": "double",
      "SupportingText": "string"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-table-sort-label": {
    "name": "MdTableSortLabel",
    "referenceType": "MdTableSortLabel",
    "label": "Table Sort Label",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTableContainer Table=\"_table\" @bind-Sort=\"_sort\" OnExpandRequest=\"change => _expanded = change.Expanded\">\n    <Toolbar><MdTableToolbar Headline=\"Projects\" SupportingText=\"Team workspace\" /></Toolbar>\n    <Pagination><MdTablePagination Count=\"4\" @bind-Value=\"_page\" RowsPerPageOptions=\"2,4\" /></Pagination>\n    <ChildContent>\n        <MdTableHead><MdTableRow Key=\"heading\">\n            <MdTableCell><MdTableSortLabel Column=\"name\" Label=\"Project\" /></MdTableCell>\n            <MdTableCell Text=\"Details\" />\n        </MdTableRow></MdTableHead>\n        <MdTableBody>\n            @foreach (var name in VisibleRows)\n            {\n                <MdTableRow @key=\"name\" Key=\"@name\" Details=\"Project workspace\" Expanded=\"_expanded\">\n                    <MdTableCell Text=\"@name\" RowHeader=\"true\" />\n                    <MdTableCell><MdTableExpandToggle ButtonLabel=\"Project details\" /></MdTableCell>\n                </MdTableRow>\n            }\n        </MdTableBody>\n        <MdTableFoot><MdTableRow Key=\"footer\"><MdTableCell Text=\"4 projects\" /><MdTableCell Text=\"\" /></MdTableRow></MdTableFoot>\n    </ChildContent>\n</MdTableContainer>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(\"page \" + (_page.Page + 1) + \"; sort \" + _sort.Direction + \"; expanded \" + _expanded)</output>\n\n@code {\n    private readonly MdTableSettings _table = new() { Label = \"Projects\", ColumnTemplate = \"1fr 100px\" };\n    private MdTableSortState _sort = new(\"\", MdTableSortDirection.None);\n    private MdTablePageState _page = new(0, 2);\n    private bool _expanded;\n    private static readonly string[] Projects = [\"Aurora\", \"Orbit\", \"Atlas\", \"Nova\"];\n    private IEnumerable<string> VisibleRows => (_sort.Direction switch\n    {\n        MdTableSortDirection.Ascending => Projects.Order(StringComparer.Ordinal),\n        MdTableSortDirection.Descending => Projects.OrderDescending(StringComparer.Ordinal),\n        _ => Projects.AsEnumerable()\n    }).Skip(_page.Page * _page.RowsPerPage).Take(_page.RowsPerPage);\n}",
    "parameters": {
      "Column": "string",
      "DefaultOrder": "MdTableSortLabelDefaultOrder",
      "Density": "int",
      "Disabled": "bool",
      "Icon": "string",
      "IconPosition": "MdTableSortLabelIconPosition",
      "InactiveIcon": "MdTableSortLabelInactiveIcon",
      "SortedAscendingLabel": "string",
      "SortedDescendingLabel": "string",
      "Label": "string"
    },
    "enums": {
      "MdTableSortLabelDefaultOrder": {
        "asc": "Asc",
        "desc": "Desc"
      },
      "MdTableSortLabelIconPosition": {
        "end": "End",
        "start": "Start"
      },
      "MdTableSortLabelInactiveIcon": {
        "always": "Always",
        "hover": "Hover"
      }
    },
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-table-expand-toggle": {
    "name": "MdTableExpandToggle",
    "referenceType": "MdTableExpandToggle",
    "label": "Table Expand Toggle",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTableContainer Table=\"_table\" @bind-Sort=\"_sort\" OnExpandRequest=\"change => _expanded = change.Expanded\">\n    <Toolbar><MdTableToolbar Headline=\"Projects\" SupportingText=\"Team workspace\" /></Toolbar>\n    <Pagination><MdTablePagination Count=\"4\" @bind-Value=\"_page\" RowsPerPageOptions=\"2,4\" /></Pagination>\n    <ChildContent>\n        <MdTableHead><MdTableRow Key=\"heading\">\n            <MdTableCell><MdTableSortLabel Column=\"name\" Label=\"Project\" /></MdTableCell>\n            <MdTableCell Text=\"Details\" />\n        </MdTableRow></MdTableHead>\n        <MdTableBody>\n            @foreach (var name in VisibleRows)\n            {\n                <MdTableRow @key=\"name\" Key=\"@name\" Details=\"Project workspace\" Expanded=\"_expanded\">\n                    <MdTableCell Text=\"@name\" RowHeader=\"true\" />\n                    <MdTableCell><MdTableExpandToggle ButtonLabel=\"Project details\" /></MdTableCell>\n                </MdTableRow>\n            }\n        </MdTableBody>\n        <MdTableFoot><MdTableRow Key=\"footer\"><MdTableCell Text=\"4 projects\" /><MdTableCell Text=\"\" /></MdTableRow></MdTableFoot>\n    </ChildContent>\n</MdTableContainer>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(\"page \" + (_page.Page + 1) + \"; sort \" + _sort.Direction + \"; expanded \" + _expanded)</output>\n\n@code {\n    private readonly MdTableSettings _table = new() { Label = \"Projects\", ColumnTemplate = \"1fr 100px\" };\n    private MdTableSortState _sort = new(\"\", MdTableSortDirection.None);\n    private MdTablePageState _page = new(0, 2);\n    private bool _expanded;\n    private static readonly string[] Projects = [\"Aurora\", \"Orbit\", \"Atlas\", \"Nova\"];\n    private IEnumerable<string> VisibleRows => (_sort.Direction switch\n    {\n        MdTableSortDirection.Ascending => Projects.Order(StringComparer.Ordinal),\n        MdTableSortDirection.Descending => Projects.OrderDescending(StringComparer.Ordinal),\n        _ => Projects.AsEnumerable()\n    }).Skip(_page.Page * _page.RowsPerPage).Take(_page.RowsPerPage);\n}",
    "parameters": {
      "ButtonLabel": "string",
      "Icon": "string"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-table-pagination": {
    "name": "MdTablePagination",
    "referenceType": "MdTablePagination",
    "label": "Table Pagination",
    "snippet": "@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n<MdTableContainer Table=\"_table\" @bind-Sort=\"_sort\" OnExpandRequest=\"change => _expanded = change.Expanded\">\n    <Toolbar><MdTableToolbar Headline=\"Projects\" SupportingText=\"Team workspace\" /></Toolbar>\n    <Pagination><MdTablePagination Count=\"4\" @bind-Value=\"_page\" RowsPerPageOptions=\"2,4\" /></Pagination>\n    <ChildContent>\n        <MdTableHead><MdTableRow Key=\"heading\">\n            <MdTableCell><MdTableSortLabel Column=\"name\" Label=\"Project\" /></MdTableCell>\n            <MdTableCell Text=\"Details\" />\n        </MdTableRow></MdTableHead>\n        <MdTableBody>\n            @foreach (var name in VisibleRows)\n            {\n                <MdTableRow @key=\"name\" Key=\"@name\" Details=\"Project workspace\" Expanded=\"_expanded\">\n                    <MdTableCell Text=\"@name\" RowHeader=\"true\" />\n                    <MdTableCell><MdTableExpandToggle ButtonLabel=\"Project details\" /></MdTableCell>\n                </MdTableRow>\n            }\n        </MdTableBody>\n        <MdTableFoot><MdTableRow Key=\"footer\"><MdTableCell Text=\"4 projects\" /><MdTableCell Text=\"\" /></MdTableRow></MdTableFoot>\n    </ChildContent>\n</MdTableContainer>\n<output data-testid=\"managed-value\" aria-live=\"polite\">C# model: @(\"page \" + (_page.Page + 1) + \"; sort \" + _sort.Direction + \"; expanded \" + _expanded)</output>\n\n@code {\n    private readonly MdTableSettings _table = new() { Label = \"Projects\", ColumnTemplate = \"1fr 100px\" };\n    private MdTableSortState _sort = new(\"\", MdTableSortDirection.None);\n    private MdTablePageState _page = new(0, 2);\n    private bool _expanded;\n    private static readonly string[] Projects = [\"Aurora\", \"Orbit\", \"Atlas\", \"Nova\"];\n    private IEnumerable<string> VisibleRows => (_sort.Direction switch\n    {\n        MdTableSortDirection.Ascending => Projects.Order(StringComparer.Ordinal),\n        MdTableSortDirection.Descending => Projects.OrderDescending(StringComparer.Ordinal),\n        _ => Projects.AsEnumerable()\n    }).Skip(_page.Page * _page.RowsPerPage).Take(_page.RowsPerPage);\n}",
    "parameters": {
      "Compact": "bool",
      "Count": "int",
      "Density": "int",
      "Disabled": "bool",
      "LabelAll": "string",
      "LabelDisplayedRows": "string",
      "LabelFirstPage": "string",
      "LabelLastPage": "string",
      "LabelNextPage": "string",
      "LabelPreviousPage": "string",
      "LabelRowsPerPage": "string",
      "RowsPerPageOptions": "string",
      "ShowFirstLast": "bool",
      "Value": "MdTablePageState",
      "ValueChanged": "EventCallback<MdTablePageState>"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {
      "Value": {
        "field": "_page",
        "type": "MdTablePageState",
        "declaration": "private MdTablePageState _page = new(0, 2);"
      }
    },
    "propertyAliases": {}
  },
  "awc-chart-series": {
    "name": "MdChartSeriesContent",
    "referenceType": "MdChartSeriesContent",
    "label": "Chart series",
    "snippet": "@using Awc.Blazor.Components\n<MdChartSeriesContent />",
    "parameters": {
      "Data": "IReadOnlyList<double?>",
      "Points": "IReadOnlyList<MdChartPoint>?",
      "Range": "IReadOnlyList<MdChartRangePoint?>?",
      "SeriesId": "string?",
      "Label": "string?",
      "Color": "string?",
      "Stroke": "bool?",
      "Fill": "bool?",
      "Stack": "string?",
      "Curve": "string?",
      "Dash": "string?",
      "Hidden": "bool?",
      "ConnectNulls": "bool?",
      "ShowMarks": "bool?",
      "Symbol": "string?",
      "PointSymbols": "IReadOnlyDictionary<int, string>?",
      "PointColors": "IReadOnlyDictionary<int, string>?",
      "PointWidths": "IReadOnlyDictionary<int, double>?",
      "Overlay": "bool?",
      "WidthRatio": "double?",
      "YAxisIndex": "int?",
      "DashAfter": "int?",
      "Hollow": "bool?",
      "LineWidth": "double?",
      "MarkSize": "double?"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-pie-slice": {
    "name": "MdPieSlice",
    "referenceType": "MdPieSlice",
    "label": "Pie slice",
    "snippet": "@using Awc.Blazor.Components\n<MdPieSlice />",
    "parameters": {
      "Label": "string",
      "Value": "double",
      "Color": "string?",
      "Selected": "bool?",
      "Radius": "double?",
      "SliceId": "string?",
      "Hidden": "bool?",
      "ChildSlices": "IReadOnlyList<MdPieDatum>?",
      "ChildContent": "RenderFragment?"
    },
    "enums": {},
    "slots": {
      "": "ChildContent"
    },
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  },
  "awc-sparkline-point": {
    "name": "MdSparklinePoint",
    "referenceType": "MdSparklinePoint",
    "label": "Sparkline point",
    "snippet": "@using Awc.Blazor.Components\n<MdSparklinePoint />",
    "parameters": {
      "Value": "double?",
      "Label": "MdChartAxisValue?",
      "HasLabel": "bool"
    },
    "enums": {},
    "slots": {},
    "methods": {},
    "eventTypes": {},
    "bindings": {},
    "propertyAliases": {}
  }
};
