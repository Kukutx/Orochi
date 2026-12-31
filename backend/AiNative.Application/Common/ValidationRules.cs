using FluentValidation;

namespace AiNative.Application.Common;

/// <summary>
/// 各模块共用的校验规则，错误提示统一措辞。
/// </summary>
internal static class ValidationRules
{
    public static IRuleBuilderOptions<T, string> Text<T>(this IRuleBuilder<T, string> rule, int max, string fieldKey)
        => rule.MaximumLength(max).WithMessage(_ => L("validation.tooLong", ("field", L(fieldKey)), ("max", max)));
}
