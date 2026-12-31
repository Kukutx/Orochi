using AiNative.Application.Abstractions;
using AiNative.Application.Access;
using AiNative.Application.Agents.Actions;
using AiNative.Application.Analytics;
using AiNative.Application.Modules;
using AiNative.Contracts.Analytics;
using AiNative.Domain.Agents;
using AiNative.Domain.Common;

namespace AiNative.Application.Agents;

internal static class RunDimensions
{
    public static MetricDimension Agent => new("agent", L("common.agent"), Features.Agents.View);

    public static IReadOnlyDictionary<string, string> StatusNames => new Dictionary<string, string>
    {
        [nameof(RunStatus.Queued)] = L("runs.queued"),
        [nameof(RunStatus.Running)] = L("runs.running"),
        [nameof(RunStatus.Succeeded)] = L("runs.succeeded"),
        [nameof(RunStatus.Failed)] = L("runs.failed"),
        [nameof(RunStatus.Cancelled)] = L("runs.cancelled"),
        [nameof(RunStatus.TimedOut)] = L("runs.timedOut"),
    };
}

internal sealed class AgentRunsMetric(IAppDbContext db, MetricLabels labels) : PlatformMetric
{
    public override string Key => "agents.runs";

    public override string ModuleKey => AgentsModuleKeys.Agents;

    public override string Name => L("metrics.agentRuns");

    public override string Description => L("hints.metricAgentRuns");

    public override string RequiredFeature => Features.Runs.View;

    public override MetricUnit Unit => MetricUnit.Count;

    public override IReadOnlyList<MetricDimension> Dimensions => [RunDimensions.Agent, new("status", L("metrics.outcome"))];

    public override Task<IReadOnlyList<MetricSample>> SampleAsync(MetricScope scope, CancellationToken cancellationToken)
    {
        var runs = db.HeartbeatRuns.AsQueryable().Where(r => r.CreatedAt >= scope.From && r.CreatedAt < scope.To);
        var rows = scope.Breakdown switch
        {
            "agent" => runs.Select(r => new MetricRow { At = r.CreatedAt, Group = r.AgentId.ToString(), Value = 1 }),
            "status" => runs.Select(r => new MetricRow { At = r.CreatedAt, Group = r.Status.ToString(), Value = 1 }),
            _ => runs.Select(r => new MetricRow { At = r.CreatedAt, Value = 1 }),
        };
        return rows.ByDayAsync(scope.TimeZone, cancellationToken);
    }

    public override Task<IReadOnlyDictionary<string, string>> LabelsAsync(string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken)
        => dimension == "status" ? Fixed(RunDimensions.StatusNames) : labels.AgentsAsync(keys, cancellationToken);
}

internal sealed class AgentRunSuccessRateMetric(IAppDbContext db, MetricLabels labels) : PlatformMetric
{
    public override string Key => "agents.run_success_rate";

    public override string ModuleKey => AgentsModuleKeys.Agents;

    public override string Name => L("metrics.agentSuccessRate");

    public override string Description => L("hints.metricAgentSuccess");

    public override string RequiredFeature => Features.Runs.View;

    public override MetricUnit Unit => MetricUnit.Percent;

    public override bool IsRatio => true;

    public override IReadOnlyList<MetricDimension> Dimensions => [RunDimensions.Agent];

    public override Task<IReadOnlyList<MetricSample>> SampleAsync(MetricScope scope, CancellationToken cancellationToken)
    {
        var runs = db.HeartbeatRuns.AsQueryable()
            .Where(r => (r.Status == RunStatus.Succeeded || r.Status == RunStatus.Failed || r.Status == RunStatus.TimedOut)
                        && r.CreatedAt >= scope.From && r.CreatedAt < scope.To);
        var rows = scope.Breakdown == "agent"
            ? runs.Select(r => new MetricRow { At = r.CreatedAt, Group = r.AgentId.ToString(), Value = r.Status == RunStatus.Succeeded ? 1 : 0, Weight = 1 })
            : runs.Select(r => new MetricRow { At = r.CreatedAt, Value = r.Status == RunStatus.Succeeded ? 1 : 0, Weight = 1 });
        return rows.ByDayAsync(scope.TimeZone, cancellationToken);
    }

    public override Task<IReadOnlyDictionary<string, string>> LabelsAsync(string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken)
        => labels.AgentsAsync(keys, cancellationToken);
}

internal static class UsageDimensions
{
    public static IReadOnlyList<MetricDimension> All =>
    [
        new("actor", L("metrics.usedBy"), EmptyLabel: L("common.system")),
        new("model", L("metrics.model")),
        new("source", L("metrics.source")),
    ];

    public static IReadOnlyDictionary<string, string> SourceNames => new Dictionary<string, string>
    {
        ["run"] = L("metrics.sourceAgentRuns"),
        ["chat"] = L("metrics.sourceChat"),
        ["other"] = L("metrics.sourceOther"),
    };

    public static Task<IReadOnlyDictionary<string, string>> LabelsAsync(MetricLabels labels, string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken) => dimension switch
    {
        "actor" => labels.ActorsAsync(keys, cancellationToken),
        "source" => Task.FromResult(SourceNames),
        _ => Task.FromResult<IReadOnlyDictionary<string, string>>(keys.ToDictionary(k => k, k => k)),
    };
}

internal sealed class AiCostMetric(IAppDbContext db, MetricLabels labels) : PlatformMetric
{
    public override string Key => "ai.cost";

    public override string ModuleKey => PlatformCoreModule.ModuleKey;

    public override string Name => L("metrics.aiCost");

    public override string Description => L("hints.metricAiCost");

    public override string RequiredFeature => Features.Platform.UsageView;

    public override MetricUnit Unit => MetricUnit.Usd;

    public override IReadOnlyList<MetricDimension> Dimensions => UsageDimensions.All;

    public override Task<IReadOnlyList<MetricSample>> SampleAsync(MetricScope scope, CancellationToken cancellationToken)
    {
        var events = db.CostEvents.AsQueryable().Where(c => c.OccurredAt >= scope.From && c.OccurredAt < scope.To);
        var rows = scope.Breakdown switch
        {
            "actor" => events.Select(c => new MetricRow { At = c.OccurredAt, Group = c.Actor.Kind == ActorKind.System ? string.Empty : c.Actor.Id.ToString()!, Value = c.CostUsd }),
            "model" => events.Select(c => new MetricRow { At = c.OccurredAt, Group = c.Provider + "/" + c.Model, Value = c.CostUsd }),
            "source" => events.Select(c => new MetricRow { At = c.OccurredAt, Group = c.RunId != null ? "run" : c.ConversationId != null ? "chat" : "other", Value = c.CostUsd }),
            _ => events.Select(c => new MetricRow { At = c.OccurredAt, Value = c.CostUsd }),
        };
        return rows.ByDayAsync(scope.TimeZone, cancellationToken);
    }

    public override Task<IReadOnlyDictionary<string, string>> LabelsAsync(string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken)
        => UsageDimensions.LabelsAsync(labels, dimension, keys, cancellationToken);
}

internal sealed class AiTokensMetric(IAppDbContext db, MetricLabels labels) : PlatformMetric
{
    public override string Key => "ai.tokens";

    public override string ModuleKey => PlatformCoreModule.ModuleKey;

    public override string Name => L("metrics.tokens");

    public override string Description => L("hints.metricTokens");

    public override string RequiredFeature => Features.Platform.UsageView;

    public override MetricUnit Unit => MetricUnit.Tokens;

    public override IReadOnlyList<MetricDimension> Dimensions => UsageDimensions.All;

    public override Task<IReadOnlyList<MetricSample>> SampleAsync(MetricScope scope, CancellationToken cancellationToken)
    {
        var events = db.CostEvents.AsQueryable().Where(c => c.OccurredAt >= scope.From && c.OccurredAt < scope.To);
        var rows = scope.Breakdown switch
        {
            "actor" => events.Select(c => new MetricRow { At = c.OccurredAt, Group = c.Actor.Kind == ActorKind.System ? string.Empty : c.Actor.Id.ToString()!, Value = c.InputTokens + c.OutputTokens }),
            "model" => events.Select(c => new MetricRow { At = c.OccurredAt, Group = c.Provider + "/" + c.Model, Value = c.InputTokens + c.OutputTokens }),
            "source" => events.Select(c => new MetricRow { At = c.OccurredAt, Group = c.RunId != null ? "run" : c.ConversationId != null ? "chat" : "other", Value = c.InputTokens + c.OutputTokens }),
            _ => events.Select(c => new MetricRow { At = c.OccurredAt, Value = c.InputTokens + c.OutputTokens }),
        };
        return rows.ByDayAsync(scope.TimeZone, cancellationToken);
    }

    public override Task<IReadOnlyDictionary<string, string>> LabelsAsync(string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken)
        => UsageDimensions.LabelsAsync(labels, dimension, keys, cancellationToken);
}
