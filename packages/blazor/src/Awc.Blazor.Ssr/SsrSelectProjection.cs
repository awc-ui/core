using System.Text;
using Awc.Blazor.Components;
using Awc.Blazor.Prerendering;

namespace Awc.Blazor.Ssr;

internal sealed record SelectOptionProps(
    string Key, string Value, string Label, string Icon, string IconColor, string SupportingText, bool Disabled);

internal sealed record SelectProps(
    string Value, string Label, string Placeholder, string Variant, int Density, bool FullWidth,
    bool Disabled, bool Required, bool Error, string ErrorText, string SupportingText, bool ReserveSupportingSpace,
    SelectOptionProps[] Children) : ISsrProps
{
    private const int MaximumOptions = 100;
    private const int MaximumOptionFieldLength = 512;
    private const int MaximumTextBytes = 8 * 1024;
    private static readonly UTF8Encoding StrictUtf8 = new(false, true);

    internal static SelectProps? Project(MdSelectPrerenderRequest select)
    {
        if (select.Children.Count > MaximumOptions || select.Density is < -4 or > 0 ||
            select.Variant is not (MdSelectVariant.Filled or MdSelectVariant.Outlined) ||
            select != new MdSelectPrerenderRequest
            {
                Value = select.Value,
                Label = select.Label,
                Placeholder = select.Placeholder,
                Variant = select.Variant,
                Density = select.Density,
                FullWidth = select.FullWidth,
                Disabled = select.Disabled,
                Required = select.Required,
                Error = select.Error,
                ErrorText = select.ErrorText,
                SupportingText = select.SupportingText,
                ReserveSupportingSpace = select.ReserveSupportingSpace,
                Children = select.Children,
            })
        {
            return null;
        }

        var children = new SelectOptionProps[select.Children.Count];
        for (var index = 0; index < children.Length; index++)
        {
            var child = select.Children[index];
            if (child?.Data is not MdSelectOptionPrerenderRequest option ||
                option != new MdSelectOptionPrerenderRequest
                {
                    Value = option.Value,
                    Label = option.Label,
                    Icon = option.Icon,
                    IconColor = option.IconColor,
                    SupportingText = option.SupportingText,
                    Disabled = option.Disabled,
                })
            {
                return null;
            }

            children[index] = new(child.Key, option.Value, option.Label, option.Icon, option.IconColor,
                option.SupportingText, option.Disabled);
        }

        return new(select.Value, select.Label, select.Placeholder,
            select.Variant == MdSelectVariant.Filled ? "filled" : "outlined", select.Density, select.FullWidth,
            select.Disabled, select.Required, select.Error, select.ErrorText, select.SupportingText,
            select.ReserveSupportingSpace, children);
    }

    bool ISsrProps.Fits
    {
        get
        {
            var remaining = MaximumTextBytes;
            var keys = new HashSet<string>(StringComparer.Ordinal);
            try
            {
                return FitsText(ref remaining, MaximumTextBytes, Value, Label, Placeholder, ErrorText, SupportingText) &&
                    Children.All(option => !string.IsNullOrEmpty(option.Key) && keys.Add(option.Key) &&
                        FitsText(ref remaining, MaximumOptionFieldLength, option.Key, option.Value,
                            option.Label, option.Icon, option.IconColor, option.SupportingText));
            }
            catch (EncoderFallbackException)
            {
                return false;
            }
        }
    }

    private static bool FitsText(ref int remaining, int maximumLength, params string[] fields)
    {
        foreach (var field in fields)
        {
            if (field is null || field.Length > maximumLength || field.Contains('\0'))
                return false;
            remaining -= StrictUtf8.GetByteCount(field);
            if (remaining < 0)
                return false;
        }

        return true;
    }
}
