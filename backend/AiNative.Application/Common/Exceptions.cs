namespace AiNative.Application.Common;

/// <summary>
/// 应用层错误的基类，API 统一转换成 ProblemDetails，Code 供前端做精确处理。
/// </summary>
public abstract class AppException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}

public sealed class NotFoundException(string entity, object id, string? message = null)
    : AppException($"{entity}.not_found", message ?? L("error.not_found", ("entity", entity), ("id", id)));

public sealed class ForbiddenException(string? message = null, string code = "forbidden")
    : AppException(code, message ?? L("auth.forbidden"));

public sealed class ConflictException(string code, string message) : AppException(code, message);

/// <summary>
/// 调用过于频繁（API 映射为 429）。
/// </summary>
public sealed class RateLimitedException(string code, string message) : AppException(code, message);

public sealed class UnauthorizedException(string? message = null)
    : AppException("unauthorized", message ?? L("auth.failed"));

public sealed class ValidationFailedException(IReadOnlyDictionary<string, string[]> errors)
    : AppException("validation_failed", L("error.validation"))
{
    public IReadOnlyDictionary<string, string[]> Errors { get; } = errors;
}
