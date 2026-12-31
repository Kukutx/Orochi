using AiNative.Application.Abstractions;
using AiNative.Application.Access;
using AiNative.Application.Analytics;
using AiNative.Contracts.Analytics;
using AiNative.Domain.Workflows;

namespace AiNative.Application.Workflows;

internal sealed class WorkflowRunsMetric(IAppDbContext db, MetricLabels labels) : PlatformMetric
{
    private static IReadOnlyDictionary<string, string> StatusNames => new Dictionary<string, string>
    {
        [nameof(WorkflowRunStatus.Queued)] = L("runs.queued"),
        [nameof(WorkflowRunStatus.Running)] = L("workflowRuns.running"),
        [nameof(WorkflowRunStatus.Waiting)] = L("workflowRuns.waiting"),
        [nameof(WorkflowRunStatus.Succeeded)] = L("runs.succeeded"),
        [nameof(WorkflowRunStatus.Failed)] = L("runs.failed"),
        [nameof(WorkflowRunStatus.Cancelled)] = L("runs.cancelled"),
    };

    private static IReadOnlyDictionary<string, string> TriggerNames => new Dictionary<string, string>
    {
        [nameof(WorkflowTriggerKind.Manual)] = L("workflowRuns.manual"),
        [nameof(WorkflowTriggerKind.Event)] = L("workflowRuns.event"),
        [nameof(WorkflowTriggerKind.Schedule)] = L("workflowRuns.schedule"),
    };

    public override string Key => "workflows.runs";

    public override string ModuleKey => WorkflowsModule.ModuleKey;

    public override string Name => L("metrics.workflowRuns");

    public override string Description => L("hints.metricWorkflowRuns");

    public override string RequiredFeature => Features.Workflows.View;

    public override MetricUnit Unit => MetricUnit.Count;

    public override IReadOnlyList<MetricDimension> Dimensions =>
    [
        new("workflow", L("metrics.workflow")),
        new("status", L("metrics.outcome")),
        new("trigger", L("params.workflowTrigger")),
    ];

    public override Task<IReadOnlyList<MetricSample>> SampleAsync(MetricScope scope, CancellationToken cancellationToken)
    {
        var runs = db.WorkflowRuns.AsQueryable().Where(r => r.CreatedAt >= scope.From && r.CreatedAt < scope.To);
        var rows = scope.Breakdown switch
        {
            "workflow" => runs.Select(r => new MetricRow { At = r.CreatedAt, Group = r.WorkflowId.ToString(), Value = 1 }),
            "status" => runs.Select(r => new MetricRow { At = r.CreatedAt, Group = r.Status.ToString(), Value = 1 }),
            "trigger" => runs.Select(r => new MetricRow { At = r.CreatedAt, Group = r.TriggerKind.ToString(), Value = 1 }),
            _ => runs.Select(r => new MetricRow { At = r.CreatedAt, Value = 1 }),
        };
        return rows.ByDayAsync(scope.TimeZone, cancellationToken);
    }

    public override Task<IReadOnlyDictionary<string, string>> LabelsAsync(string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken) => dimension switch
    {
        "status" => Fixed(StatusNames),
        "trigger" => Fixed(TriggerNames),
        _ => labels.WorkflowsAsync(keys, cancellationToken),
    };
}

internal sealed class WorkflowSuccessRateMetric(IAppDbContext db, MetricLabels labels) : PlatformMetric
{
    public override string Key => "workflows.success_rate";

    public override string ModuleKey => WorkflowsModule.ModuleKey;

    public override string Name => L("metrics.workflowSuccessRate");

    public override string Description => L("hints.metricWorkflowSuccess");

    public override string RequiredFeature => Features.Workflows.View;

    public override MetricUnit Unit => MetricUnit.Percent;

    public override bool IsRatio => true;

    public override IReadOnlyList<MetricDimension> Dimensions => [new("workflow", L("metrics.workflow"))];

    public override Task<IReadOnlyList<MetricSample>> SampleAsync(MetricScope scope, CancellationToken cancellationToken)
    {
        var runs = db.WorkflowRuns.AsQueryable()
            .Where(r => (r.Status == WorkflowRunStatus.Succeeded || r.Status == WorkflowRunStatus.Failed) && r.CreatedAt >= scope.From && r.CreatedAt < scope.To);
        var rows = scope.Breakdown == "workflow"
            ? runs.Select(r => new MetricRow { At = r.CreatedAt, Group = r.WorkflowId.ToString(), Value = r.Status == WorkflowRunStatus.Succeeded ? 1 : 0, Weight = 1 })
            : runs.Select(r => new MetricRow { At = r.CreatedAt, Value = r.Status == WorkflowRunStatus.Succeeded ? 1 : 0, Weight = 1 });
        return rows.ByDayAsync(scope.TimeZone, cancellationToken);
    }

    public override Task<IReadOnlyDictionary<string, string>> LabelsAsync(string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken)
        => labels.WorkflowsAsync(keys, cancellationToken);
}
