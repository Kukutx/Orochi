using AiNative.Application.Abstractions;
using AiNative.Application.Access;
using AiNative.Application.Actions;
using AiNative.Contracts.Agents;
using AiNative.Domain.Agents;

namespace AiNative.Application.Agents.Actions;

public sealed record TeamMember(Guid Id, string Name, string Title, AgentStatus Status, Guid? ReportsToId, bool IsMe);

public sealed class ListTeamInput;

internal sealed class ListTeamAction(IRequestDispatcher dispatcher) : PlatformAction<ListTeamInput, IReadOnlyList<TeamMember>>
{
    public override string Key => "agents.list_team";

    public override string ModuleKey => AgentsModuleKeys.Agents;

    public override string Title => L("titles.agentsList");

    public override string Description => L("hints.agentsList");

    public override string RequiredFeature => Features.Agents.View;

    public override bool IsMutation => false;

    protected override async Task<IReadOnlyList<TeamMember>> ExecuteAsync(ListTeamInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var agents = await dispatcher.SendAsync(new ListAgentsQuery(), cancellationToken).ConfigureAwait(false);
        return [.. agents
            .Where(a => a.Status != AgentStatus.Terminated)
            .Select(a => new TeamMember(a.Id, a.Name, a.Title, a.Status, a.ReportsToId, context.Actor.IsAgent && context.Actor.Id == a.Id))];
    }
}

public sealed class WakeAgentInput
{
    [Explained("params.wakeAgent")]
    public required Guid AgentId { get; init; }

    [Explained("params.wakeReason")]
    public required string Reason { get; init; }

    [Explained("params.relatedTask")]
    public Guid? TaskId { get; init; }
}

internal sealed class WakeAgentAction(IRequestDispatcher dispatcher) : PlatformAction<WakeAgentInput, WakeupDto>
{
    public override string Key => "agents.wake";

    public override string ModuleKey => AgentsModuleKeys.Agents;

    public override string Title => L("titles.agentsWake");

    public override string Description => L("hints.agentsWake");

    public override string RequiredFeature => Features.Agents.Wake;

    protected override Task<WakeupDto> ExecuteAsync(WakeAgentInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(
            new WakeAgentCommand(input.AgentId, new WakeAgentRequest { Reason = input.Reason, WorkItemId = input.TaskId }),
            cancellationToken);
}

public sealed class HireAgentInput
{
    [Explained("params.agentName")]
    public required string Name { get; init; }

    [Explained("params.agentTitle")]
    public required string Title { get; init; }

    [Explained("params.agentCharter")]
    public required string Instructions { get; init; }

    [Explained("params.reportsTo")]
    public Guid? ReportsToId { get; init; }

    [Explained("params.agentBudget")]
    public decimal MonthlyBudgetUsd { get; init; }
}

internal sealed class HireAgentAction(IRequestDispatcher dispatcher) : PlatformAction<HireAgentInput, AgentDto>
{
    public override string Key => "agents.hire";

    public override string ModuleKey => AgentsModuleKeys.Agents;

    public override string Title => L("titles.agentsHire");

    public override string Description => L("hints.agentsHire");

    public override string RequiredFeature => Features.Agents.Manage;

    public override ApprovalPolicy ApprovalPolicy => ApprovalPolicy.RequiredForAgents;

    protected override Task<AgentDto> ExecuteAsync(HireAgentInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(
            new CreateAgentCommand(new SaveAgentRequest
            {
                Name = input.Name,
                Title = input.Title,
                Instructions = input.Instructions,
                ReportsToId = input.ReportsToId ?? (context.Actor.IsAgent ? context.Actor.Id : null),
                MonthlyBudgetUsd = input.MonthlyBudgetUsd,
            }),
            cancellationToken);
}

public static class AgentsModuleKeys
{
    public const string Agents = "agents";
}
