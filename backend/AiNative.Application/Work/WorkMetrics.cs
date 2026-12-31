using AiNative.Application.Abstractions;
using AiNative.Application.Access;
using AiNative.Application.Agents.Actions;
using AiNative.Application.Analytics;
using AiNative.Application.Projects;
using AiNative.Contracts.Analytics;
using AiNative.Domain.Work;

namespace AiNative.Application.Work;

internal static class WorkDimensions
{
    /// <summary>
    /// 按项目拆分会显示项目名称，所以还要求能看项目、项目管理模块已启用。
    /// </summary>
    public static MetricDimension Project => new("project", L("links.project"), ProjectFeatures.View, ProjectsModule.ModuleKey, L("metrics.noProject"));

    public static MetricDimension Agent => new("agent", L("metrics.assignedAgent"), Features.Agents.View, EmptyLabel: L("metrics.noAgent"));

    public static MetricDimension Priority => new("priority", L("params.priority"));

    public static IReadOnlyDictionary<string, string> PriorityNames => new Dictionary<string, string>
    {
        [nameof(WorkItemPriority.Low)] = L("priority.low"),
        [nameof(WorkItemPriority.Medium)] = L("priority.medium"),
        [nameof(WorkItemPriority.High)] = L("priority.high"),
        [nameof(WorkItemPriority.Urgent)] = L("priority.urgent"),
    };

    public static Task<IReadOnlyDictionary<string, string>> LabelsAsync(MetricLabels labels, string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken) => dimension switch
    {
        "project" => labels.ProjectsAsync(keys, cancellationToken),
        "agent" => labels.AgentsAsync(keys, cancellationToken),
        _ => Task.FromResult(PriorityNames),
    };
}

internal sealed class TasksCreatedMetric(IAppDbContext db, MetricLabels labels) : PlatformMetric
{
    public override string Key => "tasks.created";

    public override string ModuleKey => AgentsModuleKeys.Agents;

    public override string Name => L("metrics.newTasks");

    public override string Description => L("hints.metricNewTasks");

    public override string RequiredFeature => Features.Tasks.View;

    public override MetricUnit Unit => MetricUnit.Count;

    public override IReadOnlyList<MetricDimension> Dimensions => [WorkDimensions.Project, WorkDimensions.Agent, WorkDimensions.Priority];

    public override Task<IReadOnlyList<MetricSample>> SampleAsync(MetricScope scope, CancellationToken cancellationToken)
    {
        var tasks = db.WorkItems.AsQueryable().Where(t => t.CreatedAt >= scope.From && t.CreatedAt < scope.To);
        var rows = scope.Breakdown switch
        {
            "project" => tasks.Select(t => new MetricRow { At = t.CreatedAt, Group = t.ProjectId.ToString()!, Value = 1 }),
            "agent" => tasks.Select(t => new MetricRow { At = t.CreatedAt, Group = t.AssigneeAgentId.ToString()!, Value = 1 }),
            "priority" => tasks.Select(t => new MetricRow { At = t.CreatedAt, Group = t.Priority.ToString(), Value = 1 }),
            _ => tasks.Select(t => new MetricRow { At = t.CreatedAt, Value = 1 }),
        };
        return rows.ByDayAsync(scope.TimeZone, cancellationToken);
    }

    public override Task<IReadOnlyDictionary<string, string>> LabelsAsync(string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken)
        => WorkDimensions.LabelsAsync(labels, dimension, keys, cancellationToken);
}

internal sealed class TasksCompletedMetric(IAppDbContext db, MetricLabels labels) : PlatformMetric
{
    public override string Key => "tasks.completed";

    public override string ModuleKey => AgentsModuleKeys.Agents;

    public override string Name => L("metrics.doneTasks");

    public override string Description => L("hints.metricDoneTasks");

    public override string RequiredFeature => Features.Tasks.View;

    public override MetricUnit Unit => MetricUnit.Count;

    public override IReadOnlyList<MetricDimension> Dimensions => [WorkDimensions.Project, WorkDimensions.Agent, WorkDimensions.Priority];

    public override Task<IReadOnlyList<MetricSample>> SampleAsync(MetricScope scope, CancellationToken cancellationToken)
    {
        var tasks = db.WorkItems.AsQueryable()
            .Where(t => t.Status == WorkItemStatus.Done && t.CompletedAt >= scope.From && t.CompletedAt < scope.To);
        var rows = scope.Breakdown switch
        {
            "project" => tasks.Select(t => new MetricRow { At = t.CompletedAt!.Value, Group = t.ProjectId.ToString()!, Value = 1 }),
            "agent" => tasks.Select(t => new MetricRow { At = t.CompletedAt!.Value, Group = t.AssigneeAgentId.ToString()!, Value = 1 }),
            "priority" => tasks.Select(t => new MetricRow { At = t.CompletedAt!.Value, Group = t.Priority.ToString(), Value = 1 }),
            _ => tasks.Select(t => new MetricRow { At = t.CompletedAt!.Value, Value = 1 }),
        };
        return rows.ByDayAsync(scope.TimeZone, cancellationToken);
    }

    public override Task<IReadOnlyDictionary<string, string>> LabelsAsync(string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken)
        => WorkDimensions.LabelsAsync(labels, dimension, keys, cancellationToken);
}
