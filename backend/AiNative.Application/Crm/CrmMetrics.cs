using AiNative.Application.Abstractions;
using AiNative.Application.Analytics;
using AiNative.Contracts.Analytics;
using AiNative.Domain.Common;
using AiNative.Domain.Crm;

namespace AiNative.Application.Crm;

internal static class CrmDimensions
{
    public static MetricDimension Owner => new("owner", L("fields.owner"), EmptyLabel: L("metrics.noOwner"));

    public static MetricDimension Company => new("company", L("fields.company"), EmptyLabel: L("metrics.noCompany"));
}

internal sealed class DealsCreatedMetric(IAppDbContext db, MetricLabels labels) : PlatformMetric
{
    public override string Key => "crm.deals_created";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Name => L("metrics.newDeals");

    public override string Description => L("hints.metricNewDeals");

    public override string RequiredFeature => CrmFeatures.View;

    public override MetricUnit Unit => MetricUnit.Count;

    public override IReadOnlyList<MetricDimension> Dimensions => [CrmDimensions.Owner, CrmDimensions.Company];

    public override Task<IReadOnlyList<MetricSample>> SampleAsync(MetricScope scope, CancellationToken cancellationToken)
    {
        var deals = db.CrmDeals.AsQueryable().Where(d => d.CreatedAt >= scope.From && d.CreatedAt < scope.To);
        var rows = scope.Breakdown switch
        {
            "owner" => deals.Select(d => new MetricRow { At = d.CreatedAt, Group = d.OwnerUserId.ToString()!, Value = 1 }),
            "company" => deals.Select(d => new MetricRow { At = d.CreatedAt, Group = d.CompanyId.ToString()!, Value = 1 }),
            _ => deals.Select(d => new MetricRow { At = d.CreatedAt, Value = 1 }),
        };
        return rows.ByDayAsync(scope.TimeZone, cancellationToken);
    }

    public override Task<IReadOnlyDictionary<string, string>> LabelsAsync(string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken)
        => dimension == "company" ? labels.CompaniesAsync(keys, cancellationToken) : labels.UsersAsync(keys, cancellationToken);
}

internal sealed class DealsWonMetric(IAppDbContext db, MetricLabels labels) : PlatformMetric
{
    public override string Key => "crm.deals_won";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Name => L("metrics.wonAmount");

    public override string Description => L("hints.metricWonAmount");

    public override string RequiredFeature => CrmFeatures.View;

    public override MetricUnit Unit => MetricUnit.Amount;

    public override IReadOnlyList<MetricDimension> Dimensions => [CrmDimensions.Owner, CrmDimensions.Company];

    public override Task<IReadOnlyList<MetricSample>> SampleAsync(MetricScope scope, CancellationToken cancellationToken)
    {
        var deals = db.CrmDeals.AsQueryable()
            .Where(d => d.Status == CrmDealStatus.Won && d.Amount != null && d.ClosedAt >= scope.From && d.ClosedAt < scope.To);
        var rows = scope.Breakdown switch
        {
            "owner" => deals.Select(d => new MetricRow { At = d.ClosedAt!.Value, Group = d.OwnerUserId.ToString()!, Currency = d.Currency, Value = d.Amount!.Value }),
            "company" => deals.Select(d => new MetricRow { At = d.ClosedAt!.Value, Group = d.CompanyId.ToString()!, Currency = d.Currency, Value = d.Amount!.Value }),
            _ => deals.Select(d => new MetricRow { At = d.ClosedAt!.Value, Currency = d.Currency, Value = d.Amount!.Value }),
        };
        return rows.ByDayAsync(scope.TimeZone, cancellationToken);
    }

    public override Task<IReadOnlyDictionary<string, string>> LabelsAsync(string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken)
        => dimension == "company" ? labels.CompaniesAsync(keys, cancellationToken) : labels.UsersAsync(keys, cancellationToken);
}

internal sealed class DealsWonCountMetric(IAppDbContext db, MetricLabels labels) : PlatformMetric
{
    public override string Key => "crm.deals_won_count";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Name => L("metrics.wonDeals");

    public override string Description => L("hints.metricWonDeals");

    public override string RequiredFeature => CrmFeatures.View;

    public override MetricUnit Unit => MetricUnit.Count;

    public override IReadOnlyList<MetricDimension> Dimensions => [CrmDimensions.Owner, CrmDimensions.Company];

    public override Task<IReadOnlyList<MetricSample>> SampleAsync(MetricScope scope, CancellationToken cancellationToken)
    {
        var deals = db.CrmDeals.AsQueryable().Where(d => d.Status == CrmDealStatus.Won && d.ClosedAt >= scope.From && d.ClosedAt < scope.To);
        var rows = scope.Breakdown switch
        {
            "owner" => deals.Select(d => new MetricRow { At = d.ClosedAt!.Value, Group = d.OwnerUserId.ToString()!, Value = 1 }),
            "company" => deals.Select(d => new MetricRow { At = d.ClosedAt!.Value, Group = d.CompanyId.ToString()!, Value = 1 }),
            _ => deals.Select(d => new MetricRow { At = d.ClosedAt!.Value, Value = 1 }),
        };
        return rows.ByDayAsync(scope.TimeZone, cancellationToken);
    }

    public override Task<IReadOnlyDictionary<string, string>> LabelsAsync(string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken)
        => dimension == "company" ? labels.CompaniesAsync(keys, cancellationToken) : labels.UsersAsync(keys, cancellationToken);
}

internal sealed class WinRateMetric(IAppDbContext db, MetricLabels labels) : PlatformMetric
{
    public override string Key => "crm.win_rate";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Name => L("metrics.winRate");

    public override string Description => L("hints.metricWinRate");

    public override string RequiredFeature => CrmFeatures.View;

    public override MetricUnit Unit => MetricUnit.Percent;

    public override bool IsRatio => true;

    public override IReadOnlyList<MetricDimension> Dimensions => [CrmDimensions.Owner];

    public override Task<IReadOnlyList<MetricSample>> SampleAsync(MetricScope scope, CancellationToken cancellationToken)
    {
        var deals = db.CrmDeals.AsQueryable().Where(d => d.Status != CrmDealStatus.Open && d.ClosedAt >= scope.From && d.ClosedAt < scope.To);
        var rows = scope.Breakdown == "owner"
            ? deals.Select(d => new MetricRow { At = d.ClosedAt!.Value, Group = d.OwnerUserId.ToString()!, Value = d.Status == CrmDealStatus.Won ? 1 : 0, Weight = 1 })
            : deals.Select(d => new MetricRow { At = d.ClosedAt!.Value, Value = d.Status == CrmDealStatus.Won ? 1 : 0, Weight = 1 });
        return rows.ByDayAsync(scope.TimeZone, cancellationToken);
    }

    public override Task<IReadOnlyDictionary<string, string>> LabelsAsync(string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken)
        => labels.UsersAsync(keys, cancellationToken);
}

internal sealed class ActivitiesMetric(IAppDbContext db, MetricLabels labels) : PlatformMetric
{
    private static IReadOnlyDictionary<string, string> KindNames => new Dictionary<string, string>
    {
        [nameof(CrmActivityKind.Note)] = L("fields.note"),
        [nameof(CrmActivityKind.Call)] = L("metrics.call"),
        [nameof(CrmActivityKind.Meeting)] = L("metrics.meeting"),
        [nameof(CrmActivityKind.Email)] = L("metrics.email"),
    };

    public override string Key => "crm.activities";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Name => L("metrics.activities");

    public override string Description => L("hints.metricActivities");

    public override string RequiredFeature => CrmFeatures.View;

    public override MetricUnit Unit => MetricUnit.Count;

    public override IReadOnlyList<MetricDimension> Dimensions =>
    [
        new("kind", L("metrics.kind")),
        new("author", L("metrics.loggedBy")),
    ];

    public override Task<IReadOnlyList<MetricSample>> SampleAsync(MetricScope scope, CancellationToken cancellationToken)
    {
        var activities = db.CrmActivities.AsQueryable()
            .Where(a => a.Kind != CrmActivityKind.StageChange && a.OccurredAt >= scope.From && a.OccurredAt < scope.To);
        var rows = scope.Breakdown switch
        {
            "kind" => activities.Select(a => new MetricRow { At = a.OccurredAt, Group = a.Kind.ToString(), Value = 1 }),
            "author" => activities.Select(a => new MetricRow { At = a.OccurredAt, Group = a.Author.Kind == ActorKind.System ? string.Empty : a.Author.Id.ToString()!, Value = 1 }),
            _ => activities.Select(a => new MetricRow { At = a.OccurredAt, Value = 1 }),
        };
        return rows.ByDayAsync(scope.TimeZone, cancellationToken);
    }

    public override Task<IReadOnlyDictionary<string, string>> LabelsAsync(string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken)
        => dimension == "kind" ? Fixed(KindNames) : labels.ActorsAsync(keys, cancellationToken);
}
