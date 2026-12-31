using AiNative.Domain.Localization;
using FluentValidation;

namespace AiNative.Application.Tenancy;

public static class LanguageRules
{
    /// <summary>
    /// May be empty; otherwise it has to be one of the languages of the product.
    /// </summary>
    public static IRuleBuilderOptions<T, string?> Language<T>(this IRuleBuilder<T, string?> rule)
        => rule.Must(l => string.IsNullOrWhiteSpace(l) || Languages.Normalize(l) is not null)
            .WithMessage(_ => L("settings.language_unknown", ("languages", string.Join(", ", Languages.Supported))));
}
