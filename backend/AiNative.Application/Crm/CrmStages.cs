using AiNative.Application.Abstractions;
using AiNative.Application.Access;
using AiNative.Application.Common;
using AiNative.Application.Modules;
using AiNative.Application.Realtime;
using AiNative.Application.Tenancy;
using AiNative.Contracts.Crm;
using AiNative.Domain.Crm;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace AiNative.Application.Crm;

[RequireFeature(CrmFeatures.View)]
public sealed record ListCrmStagesQuery : IQuery<IReadOnlyList<CrmStageDto>>;

[RequireFeature(CrmFeatures.Configure)]
public sealed record SaveCrmStagesCommand(SaveCrmStagesRequest Request) : ICommand<IReadOnlyList<CrmStageDto>>;

public static class CrmDefaultStages
{
    public const int MaxStages = 20;

    public static IReadOnlyList<(string Name, int Probability, CrmStageKind Kind)> All { get; } =
    [
        (L("seed.stageLead"), 10, CrmStageKind.Open),
        (L("seed.stageQualified"), 25, CrmStageKind.Open),
        (L("seed.stageProposal"), 50, CrmStageKind.Open),
        (L("seed.stageNegotiation"), 75, CrmStageKind.Open),
        (L("seed.stageWon"), 100, CrmStageKind.Won),
        (L("seed.stageLost"), 0, CrmStageKind.Lost),
    ];
}

public sealed class SaveCrmStagesCommandValidator : AbstractValidator<SaveCrmStagesCommand>
{
    public SaveCrmStagesCommandValidator()
    {
        RuleFor(x => x.Request.Stages).NotEmpty().WithMessage(_ => L("crm.stageMissing"))
            .Must(s => s.Count <= CrmDefaultStages.MaxStages).WithMessage(_ => L("crm.stagesMax", ("max", CrmDefaultStages.MaxStages)))
            .Must(s => s.Any(x => x.Kind == CrmStageKind.Open)).WithMessage(_ => L("crm.openStageMissing"))
            .Must(s => s.Select(x => x.Name.Trim().ToUpperInvariant()).Distinct().Count() == s.Count).WithMessage(_ => L("crm.stageNameTwice"))
            .Must(s => s.Where(x => x.Id.HasValue).Select(x => x.Id).Distinct().Count() == s.Count(x => x.Id.HasValue)).WithMessage(_ => L("crm.stageTwice"))
            .OverridePropertyName("stages");
        RuleForEach(x => x.Request.Stages).ChildRules(stage =>
        {
            stage.RuleFor(s => s.Name).NotEmpty().WithMessage(_ => L("crm.stageNameMissing")).MaximumLength(50).WithMessage(_ => L("crm.stageNameTooLong"));
            stage.RuleFor(s => s.Probability).InclusiveBetween(0, 100).WithMessage(_ => L("crm.probabilityRange"));
        }).OverridePropertyName("stages");
    }
}

internal sealed class CrmStageHandlers(
    IAppDbContext db,
    ITenantContext tenant,
    ITransactionLock locks,
    IChangeFeed changes) :
    IRequestHandler<ListCrmStagesQuery, IReadOnlyList<CrmStageDto>>,
    IRequestHandler<SaveCrmStagesCommand, IReadOnlyList<CrmStageDto>>
{
    public async Task<IReadOnlyList<CrmStageDto>> HandleAsync(ListCrmStagesQuery request, CancellationToken cancellationToken)
        => [.. (await db.CrmStages.AsNoTracking().OrderBy(s => s.Position).ToListAsync(cancellationToken).ConfigureAwait(false)).Select(s => s.ToDto())];

    /// <summary>
    /// 按提交的顺序整体替换阶段列表。去掉的阶段、改变类型的阶段里都不能还有商机。
    /// </summary>
    public async Task<IReadOnlyList<CrmStageDto>> HandleAsync(SaveCrmStagesCommand request, CancellationToken cancellationToken)
    {
        // 两个人同时保存时串行执行，后保存的基于先保存的结果判断。
        await locks.AcquireAsync($"crm-stages:{tenant.TenantId}", cancellationToken).ConfigureAwait(false);
        var existing = await db.CrmStages.ToDictionaryAsync(s => s.Id, cancellationToken).ConfigureAwait(false);
        foreach (var item in request.Request.Stages)
        {
            if (item.Id is { } id && !existing.ContainsKey(id))
            {
                throw new NotFoundException("crm_stage", id);
            }
        }

        var kept = request.Request.Stages.Where(s => s.Id.HasValue).Select(s => s.Id!.Value).ToHashSet();
        var removed = existing.Values.Where(s => !kept.Contains(s.Id)).ToList();
        if (removed.Count > 0)
        {
            var removedIds = removed.Select(s => s.Id).ToList();
            var inUse = await db.CrmDeals.Where(d => removedIds.Contains(d.StageId))
                .GroupBy(d => d.StageId).Select(g => new { g.Key, Count = g.Count() })
                .FirstOrDefaultAsync(cancellationToken).ConfigureAwait(false);
            if (inUse is not null)
            {
                throw new ConflictException("crm_stage.in_use", L("crm.stageInUse", ("stage", existing[inUse.Key].Name), ("count", inUse.Count)));
            }

            db.CrmStages.RemoveRange(removed);
        }

        // 商机的状态、结束时间、阶段变化记录和事件都随"推进"产生；直接改有商机的阶段类型会绕过这些，所以不允许。
        var kindChanged = request.Request.Stages
            .Where(s => s.Id is { } id && existing[id].Kind != s.Kind)
            .Select(s => s.Id!.Value)
            .ToList();
        if (kindChanged.Count > 0)
        {
            var occupied = await db.CrmDeals.Where(d => kindChanged.Contains(d.StageId))
                .GroupBy(d => d.StageId).Select(g => new { g.Key, Count = g.Count() })
                .FirstOrDefaultAsync(cancellationToken).ConfigureAwait(false);
            if (occupied is not null)
            {
                throw new ConflictException(
                    "crm_stage.kind_in_use",
                    L("crm.stageKindInUse", ("stage", existing[occupied.Key].Name), ("count", occupied.Count)));
            }
        }

        var result = new List<CrmStage>();
        for (var position = 0; position < request.Request.Stages.Count; position++)
        {
            var item = request.Request.Stages[position];
            CrmStage stage;
            if (item.Id is { } id)
            {
                stage = existing[id];
            }
            else
            {
                stage = new CrmStage { Name = item.Name.Trim() };
                db.CrmStages.Add(stage);
            }

            stage.Name = item.Name.Trim();
            stage.Position = position;
            stage.Probability = item.Probability;
            stage.Kind = item.Kind;
            result.Add(stage);
        }

        changes.Publish(CrmRealtime.Stage, tenant.TenantId, RealtimeChangeKind.Updated);
        return [.. result.Select(s => s.ToDto())];
    }

}

/// <summary>
/// 新空间自带一套常用销售阶段，开箱即可录入商机。
/// </summary>
internal sealed class CrmTenantInitializer(IAppDbContext db) : ITenantInitializer
{
    public Task InitializeAsync(Guid tenantId, CancellationToken cancellationToken)
    {
        db.CrmStages.AddRange(CrmDefaultStages.All.Select((s, i) => new CrmStage
        {
            TenantId = tenantId,
            Name = s.Name,
            Position = i,
            Probability = s.Probability,
            Kind = s.Kind,
        }));
        return Task.CompletedTask;
    }
}
