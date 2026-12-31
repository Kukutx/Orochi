using AiNative.Application.Platform;
using AiNative.Domain.Localization;
using Microsoft.Extensions.Options;

namespace AiNative.Api.Security;

/// <summary>
/// The language of a request: a signed-in member has their own (or that of the workspace), everybody else gets the first
/// supported language of Accept-Language, and otherwise the language of the deployment.
/// </summary>
internal static class RequestLanguage
{
    public static void Apply(HttpContext context)
        => Use(context.Features.Get<ResolvedAccess>()?.Language
               ?? Languages.Match(context.Request.GetTypedHeaders().AcceptLanguage.OrderByDescending(l => l.Quality ?? 1).Select(l => l.Value.Value))
               ?? Languages.Normalize(context.RequestServices.GetRequiredService<IOptions<RegistrationOptions>>().Value.DefaultLanguage)!);
}

/// <summary>
/// Sets the language before anybody is signed in; <see cref="TenantContextMiddleware"/> switches to that of the member.
/// </summary>
internal sealed class RequestLanguageMiddleware(RequestDelegate next)
{
    public Task InvokeAsync(HttpContext context)
    {
        RequestLanguage.Apply(context);
        return next(context);
    }
}
