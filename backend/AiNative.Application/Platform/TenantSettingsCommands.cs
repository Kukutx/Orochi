using AiNative.Application.Abstractions;
using AiNative.Application.Access;
using AiNative.Application.Common;
using AiNative.Application.Realtime;
using AiNative.Application.Tenancy;
using AiNative.Contracts.Platform;
using AiNative.Domain.Localization;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace AiNative.Application.Platform;

/// <summary>
/// 空间设置变化时推送的实体类型，客户端据此刷新会话（空间名称、时区、默认货币、语言）。
/// </summary>
public static class TenantRealtime
{
    public const string Tenant = "tenant";
}

[RequireFeature(Features.Platform.SettingsManage)]
public sealed record UpdateTenantSettingsCommand(UpdateTenantSettingsRequest Request) : ICommand<TenantSettingsDto>;

public sealed class UpdateTenantSettingsCommandValidator : AbstractValidator<UpdateTenantSettingsCommand>
{
    public UpdateTenantSettingsCommandValidator()
    {
        RuleFor(x => x.Request.Name).NotEmpty().WithMessage(_ => L("settings.workspace_name_required")).MaximumLength(100).WithName(_ => L("settings.workspace_name"));
        RuleFor(x => x.Request.TimeZone).NotEmpty().WithMessage(_ => L("settings.time_zone_required"))
            .Must(id => TimeZones.Normalize(id) is not null).WithMessage(_ => L("settings.time_zone_unknown"));
        RuleFor(x => x.Request.DefaultCurrency).Currency();
        RuleFor(x => x.Request.Language).Language();
    }
}

internal sealed class TenantSettingsHandler(IAppDbContext db, ITenantContext tenant, TenantCalendar calendar, IChangeFeed changes, IdentityCache cache, IPostCommitActions postCommit, IClusterBus cluster)
    : IRequestHandler<UpdateTenantSettingsCommand, TenantSettingsDto>
{
    public async Task<TenantSettingsDto> HandleAsync(UpdateTenantSettingsCommand request, CancellationToken cancellationToken)
    {
        var current = await db.Tenants.FirstOrDefaultAsync(t => t.Id == tenant.TenantId, cancellationToken).ConfigureAwait(false)
                      ?? throw new NotFoundException("tenant", tenant.TenantId);
        current.Name = request.Request.Name.Trim();
        current.TimeZone = TimeZones.Normalize(request.Request.TimeZone)!;
        current.DefaultCurrency = Currencies.Normalize(request.Request.DefaultCurrency) ?? current.DefaultCurrency;
        if (Languages.Normalize(request.Request.Language) is { } language && language != current.Language)
        {
            // 成员的语言和权限缓存在一起：没有自己选语言的成员从下一个请求起就用新的。
            current.Language = language;
            var membershipIds = await db.Memberships.AsNoTracking().Select(m => m.Id).ToListAsync(cancellationToken).ConfigureAwait(false);
            AccessResolver.InvalidateAfterCommit(cache, postCommit, cluster, membershipIds);
        }

        calendar.Reset();
        changes.Publish(TenantRealtime.Tenant, current.Id, RealtimeChangeKind.Updated);
        return new TenantSettingsDto(current.Id, current.Name, current.Slug, current.TimeZone, current.DefaultCurrency, current.Language);
    }
}
