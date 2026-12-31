using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;

namespace AiNative.Infrastructure.Security;

public sealed class AuthOptions
{
    public const string SectionName = "Auth";

    /// <summary>Not the product name: changing the issuer or the audience signs everyone out.</summary>
    public string Issuer { get; set; } = "ai-native-platform";

    public string Audience { get; set; } = "ai-native-platform";

    /// <summary>
    /// HMAC 签名密钥，至少 32 个字符。生产环境必须通过环境变量（Auth__SigningKey）或密钥管理注入。
    /// </summary>
    public string SigningKey { get; set; } = string.Empty;

    public TimeSpan AccessTokenLifetime { get; set; } = TimeSpan.FromDays(7);
}

/// <summary>
/// 启动时检查签名密钥：缺失、太短，或在开发环境以外沿用了仓库里公开的开发密钥，都拒绝启动。
/// 密钥泄露意味着任何人都能伪造任意成员的登录令牌，宁可起不来也不能带着它上线。
/// </summary>
internal sealed class AuthOptionsValidator(IHostEnvironment environment) : IValidateOptions<AuthOptions>
{
    /// <summary>
    /// 仓库里的开发密钥都以此开头（见 appsettings.Development.json）。
    /// </summary>
    public const string DevelopmentKeyPrefix = "dev-only-";

    public const int MinimumKeyLength = 32;

    public ValidateOptionsResult Validate(string? name, AuthOptions options)
    {
        if (string.IsNullOrWhiteSpace(options.SigningKey))
        {
            return ValidateOptionsResult.Fail(
                "The key that signs tokens is missing: set Auth:SigningKey (environment variable Auth__SigningKey) to at least 32 random characters, for example the output of openssl rand -base64 48.");
        }

        if (options.SigningKey.Length < MinimumKeyLength)
        {
            return ValidateOptionsResult.Fail($"The key that signs tokens, Auth:SigningKey, is too short: it needs at least {MinimumKeyLength} characters.");
        }

        if (!environment.IsDevelopment() && options.SigningKey.StartsWith(DevelopmentKeyPrefix, StringComparison.Ordinal))
        {
            return ValidateOptionsResult.Fail(
                "The key that signs tokens, Auth:SigningKey, is still the public development key of the repository: anybody could forge a sign-in with it. Outside development, set a random key of your own.");
        }

        return ValidateOptionsResult.Success;
    }
}
