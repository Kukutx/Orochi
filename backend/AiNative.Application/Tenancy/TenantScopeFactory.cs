using AiNative.Application.Abstractions;
using AiNative.Domain.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace AiNative.Application.Tenancy;

/// <summary>
/// 在独立的依赖注入作用域里以指定身份执行一段工作。后台执行、实时通道和工具调用都用它，
/// 每次工具调用拥有自己的数据库上下文，一个动作失败不会污染调用方正在跟踪的实体。
/// </summary>
public interface ITenantScopeFactory
{
    Task<T> RunAsync<T>(Guid tenantId, Actor actor, IEnumerable<string> features, Func<IServiceProvider, Task<T>> work);
}

internal static class TenantLanguage
{
    /// <summary>
    /// The language of a workspace: for work in the background, and for texts that are stored and read by everybody there.
    /// </summary>
    public static async Task<string> LanguageOfAsync(this IAppDbContext db, Guid tenantId, CancellationToken cancellationToken)
        => await db.Tenants.AsNoTracking().Where(t => t.Id == tenantId).Select(t => t.Language).FirstOrDefaultAsync(cancellationToken).ConfigureAwait(false)
           ?? Texts.Language;

    /// <summary>
    /// A text that is stored for everybody in the workspace (a note on a stock movement, why an agent woke up), in the
    /// language of the workspace and not in that of the member who happened to click.
    /// </summary>
    public static async Task<string> SharedTextAsync(this IAppDbContext db, Guid tenantId, Func<string> text, CancellationToken cancellationToken)
        => Texts.In(await db.LanguageOfAsync(tenantId, cancellationToken).ConfigureAwait(false), text);
}

internal sealed class TenantScopeFactory(IServiceScopeFactory scopes) : ITenantScopeFactory
{
    public async Task<T> RunAsync<T>(Guid tenantId, Actor actor, IEnumerable<string> features, Func<IServiceProvider, Task<T>> work)
    {
        await using var scope = scopes.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<TenantContext>().Enter(tenantId, actor, features);
        if (actor.Kind == ActorKind.System)
        {
            // Work nobody asked for in person speaks the language of the workspace.
            Use(await scope.ServiceProvider.GetRequiredService<IAppDbContext>().LanguageOfAsync(tenantId, CancellationToken.None).ConfigureAwait(false));
        }

        return await work(scope.ServiceProvider).ConfigureAwait(false);
    }
}
