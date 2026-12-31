using AiNative.Application.Abstractions;
using AiNative.Application.Actions;
using AiNative.Contracts.Analytics;
using AiNative.Domain.Analytics;

namespace AiNative.Application.Analytics.Actions;

public sealed class ListMetricsInput;

internal sealed class ListMetricsAction(IRequestDispatcher dispatcher) : PlatformAction<ListMetricsInput, IReadOnlyList<MetricDefinitionDto>>
{
    public override string Key => "analytics.list_metrics";

    public override string ModuleKey => AnalyticsModule.ModuleKey;

    public override string Title => L("titles.analyticsMetrics");

    public override string Description => L("hints.analyticsMetrics");

    public override string RequiredFeature => AnalyticsFeatures.View;

    public override bool IsMutation => false;

    protected override Task<IReadOnlyList<MetricDefinitionDto>> ExecuteAsync(ListMetricsInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new ListMetricsQuery(), cancellationToken);
}

public sealed class QueryMetricInput
{
    [Explained("params.metric")]
    public required string Metric { get; init; }

    [Explained("params.range")]
    public AnalyticsRange? Range { get; init; }

    [Explained("params.rangeFrom")]
    public DateOnly? From { get; init; }

    [Explained("params.rangeTo")]
    public DateOnly? To { get; init; }

    [Explained("params.interval")]
    public AnalyticsInterval? Interval { get; init; }

    [Explained("params.breakdown")]
    public string? Breakdown { get; init; }

    [Explained("params.metricCurrency")]
    public string? Currency { get; init; }

    [Explained("params.top")]
    public int Limit { get; init; } = 5;
}

public sealed record MetricGroupOutput(string Label, decimal? Total);

/// <param name="ChangePercent">与上一个可比区间相比的变化百分比；上一区间为 0 或没有数据时为空。比率类指标是百分点差。</param>
public sealed record QueryMetricOutput(
    string Metric,
    string Name,
    MetricUnit Unit,
    string? Currency,
    IReadOnlyList<string> OtherCurrencies,
    DateOnly From,
    DateOnly To,
    string TimeZone,
    AnalyticsInterval Interval,
    decimal? Total,
    decimal? PreviousTotal,
    decimal? ChangePercent,
    IReadOnlyList<MetricPointDto> Trend,
    string? Breakdown,
    IReadOnlyList<MetricGroupOutput> Groups);

internal sealed class QueryMetricAction(IRequestDispatcher dispatcher, AnalyticsEngine engine) : PlatformAction<QueryMetricInput, QueryMetricOutput>
{
    public override string Key => "analytics.query";

    public override string ModuleKey => AnalyticsModule.ModuleKey;

    public override string Title => L("titles.analyticsQuery");

    public override string Description =>
        L("hints.analyticsQuery1") +
        L("hints.analyticsQuery2");

    public override string RequiredFeature => AnalyticsFeatures.View;

    public override bool IsMutation => false;

    protected override async Task<QueryMetricOutput> ExecuteAsync(QueryMetricInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var request = new MetricQueryRequest
        {
            Metric = input.Metric,
            Range = input.From is null && input.To is null ? input.Range ?? AnalyticsRange.Last30Days : null,
            From = input.From,
            To = input.To,
            Breakdown = input.Breakdown,
            Currency = input.Currency,
            Limit = Math.Clamp(input.Limit, 1, 20),
        };

        // 不指定粒度时按区间长短选，趋势保持在几十个点以内，不把上百个数据点塞给模型。
        var (_, period, _) = await engine.ResolvePeriodAsync(request.From, request.To, request.Range, null, cancellationToken).ConfigureAwait(false);
        var interval = input.Interval ?? (period.Days <= 31 ? AnalyticsInterval.Day : period.Days <= 180 ? AnalyticsInterval.Week : AnalyticsInterval.Month);
        var result = await dispatcher.SendAsync(new QueryMetricQuery(request with { Interval = interval }), cancellationToken).ConfigureAwait(false);

        decimal? change = null;
        if (result.Total is { } total && result.PreviousTotal is { } previous)
        {
            change = result.IsRatio ? Math.Round(total - previous, 1) : previous == 0 ? null : Math.Round((total - previous) * 100m / previous, 1);
        }

        return new QueryMetricOutput(
            result.Metric,
            result.Name,
            result.Unit,
            result.Currency,
            [.. result.Currencies.Where(c => c != result.Currency)],
            result.From,
            result.To,
            result.TimeZone,
            result.Interval,
            result.Total,
            result.PreviousTotal,
            change,
            result.Points,
            result.Breakdown,
            [.. result.Series.Select(s => new MetricGroupOutput(s.Label, s.Total))]);
    }
}

public sealed class GetOverviewInput
{
    [Explained("params.overviewRange")]
    public AnalyticsRange? Range { get; init; }

    [Explained("params.overviewFrom")]
    public DateOnly? From { get; init; }

    [Explained("params.overviewTo")]
    public DateOnly? To { get; init; }
}

internal sealed class GetOverviewAction(IRequestDispatcher dispatcher) : PlatformAction<GetOverviewInput, AnalyticsOverviewDto>
{
    public override string Key => "analytics.get_overview";

    public override string ModuleKey => AnalyticsModule.ModuleKey;

    public override string Title => L("titles.analyticsOverview");

    public override string Description =>
        L("hints.analyticsOverview1") +
        L("hints.analyticsOverview2");

    public override string RequiredFeature => AnalyticsFeatures.View;

    public override bool IsMutation => false;

    protected override Task<AnalyticsOverviewDto> ExecuteAsync(GetOverviewInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(
            new GetAnalyticsOverviewQuery(input.From, input.To, input.From is null && input.To is null ? input.Range ?? AnalyticsRange.Last30Days : null),
            cancellationToken);
}
