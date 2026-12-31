using System.Text.Json;
using AiNative.Application.Abstractions;
using AiNative.Application.Access;
using AiNative.Application.Actions;
using AiNative.Contracts.Workflows;
using AiNative.Domain.Workflows;

namespace AiNative.Application.Workflows.Actions;

public sealed record WorkflowBrief(
    Guid Id,
    string Name,
    string Description,
    bool IsEnabled,
    WorkflowTriggerDto Trigger,
    int StepCount,
    WorkflowRunStatus? LastRunStatus,
    DateTimeOffset? LastRunAt,
    DateTimeOffset? NextRunAt);

public sealed class ListWorkflowsInput;

internal sealed class ListWorkflowsAction(IRequestDispatcher dispatcher) : PlatformAction<ListWorkflowsInput, IReadOnlyList<WorkflowBrief>>
{
    public override string Key => "workflows.list";

    public override string ModuleKey => WorkflowsModule.ModuleKey;

    public override string Title => L("titles.workflowsList");

    public override string Description => L("hints.workflowsList");

    public override string RequiredFeature => Features.Workflows.View;

    public override bool IsMutation => false;

    protected override async Task<IReadOnlyList<WorkflowBrief>> ExecuteAsync(ListWorkflowsInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var workflows = await dispatcher.SendAsync(new ListWorkflowsQuery(), cancellationToken).ConfigureAwait(false);
        return
        [
            .. workflows.Select(w => new WorkflowBrief(
                w.Id, w.Name, w.Description, w.IsEnabled, w.Trigger, w.Steps.Count, w.LastRun?.Status, w.LastRun?.CreatedAt, w.NextRunAt)),
        ];
    }
}

public sealed class ListWorkflowEventsInput;

internal sealed class ListWorkflowEventsAction(IRequestDispatcher dispatcher) : PlatformAction<ListWorkflowEventsInput, WorkflowCatalogDto>
{
    public override string Key => "workflows.list_events";

    public override string ModuleKey => WorkflowsModule.ModuleKey;

    public override string Title => L("titles.workflowsEvents");

    public override string Description => L("hints.workflowsEvents");

    public override string RequiredFeature => Features.Workflows.View;

    public override bool IsMutation => false;

    protected override Task<WorkflowCatalogDto> ExecuteAsync(ListWorkflowEventsInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new GetWorkflowCatalogQuery(), cancellationToken);
}

public sealed class GetWorkflowInput
{
    [Explained("params.workflowId")]
    public required Guid WorkflowId { get; init; }
}

internal sealed class GetWorkflowAction(IRequestDispatcher dispatcher) : PlatformAction<GetWorkflowInput, WorkflowDto>
{
    public override string Key => "workflows.get";

    public override string ModuleKey => WorkflowsModule.ModuleKey;

    public override string Title => L("titles.workflowsGet");

    public override string Description => L("hints.workflowsGet");

    public override string RequiredFeature => Features.Workflows.View;

    public override bool IsMutation => false;

    protected override Task<WorkflowDto> ExecuteAsync(GetWorkflowInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new GetWorkflowQuery(input.WorkflowId), cancellationToken);
}

public class WorkflowDefinitionInput
{
    [Explained("params.workflowName")]
    public required string Name { get; init; }

    [Explained("params.workflowDescription")]
    public string Description { get; init; } = string.Empty;

    [Explained("params.workflowEnabled")]
    public bool IsEnabled { get; init; } = true;

    [Explained("params.workflowTrigger")]
    public required WorkflowTriggerDto Trigger { get; init; }

    [Explained("params.workflowSteps")]
    public required List<WorkflowStep> Steps { get; init; }

    public SaveWorkflowRequest ToRequest(DateTimeOffset? expectedUpdatedAt = null) => new()
    {
        Name = Name,
        Description = Description,
        IsEnabled = IsEnabled,
        Trigger = Trigger,
        Steps = Steps,
        ExpectedUpdatedAt = expectedUpdatedAt,
    };
}

public sealed class UpdateWorkflowInput : WorkflowDefinitionInput
{
    [Explained("params.workflowEditId")]
    public required Guid WorkflowId { get; init; }

    [Explained("params.workflowUpdatedAt")]
    public required DateTimeOffset ExpectedUpdatedAt { get; init; }
}

internal static class WorkflowActionText
{
    public static string DefinitionGuide => L("hints.workflowDefinition");
}

internal sealed class CreateWorkflowAction(IRequestDispatcher dispatcher) : PlatformAction<WorkflowDefinitionInput, WorkflowDto>
{
    public override string Key => "workflows.create";

    public override string ModuleKey => WorkflowsModule.ModuleKey;

    public override string Title => L("titles.workflowsCreate");

    public override string Description => L("hints.workflowsCreate") + WorkflowActionText.DefinitionGuide;

    public override string RequiredFeature => Features.Workflows.Manage;

    // 自动化会在无人值守时反复执行，智能体搭建的工作流需要人确认后才生效。
    public override ApprovalPolicy ApprovalPolicy => ApprovalPolicy.RequiredForAgents;

    protected override Task<WorkflowDto> ExecuteAsync(WorkflowDefinitionInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new CreateWorkflowCommand(input.ToRequest()), cancellationToken);
}

internal sealed class UpdateWorkflowAction(IRequestDispatcher dispatcher) : PlatformAction<UpdateWorkflowInput, WorkflowDto>
{
    public override string Key => "workflows.update";

    public override string ModuleKey => WorkflowsModule.ModuleKey;

    public override string Title => L("titles.workflowsUpdate");

    public override string Description => L("hints.workflowsUpdate") + WorkflowActionText.DefinitionGuide;

    public override string RequiredFeature => Features.Workflows.Manage;

    public override ApprovalPolicy ApprovalPolicy => ApprovalPolicy.RequiredForAgents;

    protected override Task<WorkflowDto> ExecuteAsync(UpdateWorkflowInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new UpdateWorkflowCommand(input.WorkflowId, input.ToRequest(input.ExpectedUpdatedAt)), cancellationToken);
}

public sealed class RunWorkflowInput
{
    [Explained("params.workflowId")]
    public required Guid WorkflowId { get; init; }

    [Explained("params.workflowInput")]
    public JsonElement? Input { get; init; }
}

internal sealed class RunWorkflowAction(IRequestDispatcher dispatcher) : PlatformAction<RunWorkflowInput, WorkflowRunSummaryDto>
{
    public override string Key => "workflows.run";

    public override string ModuleKey => WorkflowsModule.ModuleKey;

    public override string Title => L("titles.workflowsRun");

    public override string Description => L("hints.workflowsRun");

    public override string RequiredFeature => Features.Workflows.Run;

    // 工作流按所有者的权限执行，里面的步骤不再走智能体的审批策略；不审批的话智能体可以借工作流绕开审批和自己的权限范围。
    public override ApprovalPolicy ApprovalPolicy => ApprovalPolicy.RequiredForAgents;

    protected override Task<WorkflowRunSummaryDto> ExecuteAsync(RunWorkflowInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new StartWorkflowRunCommand(input.WorkflowId, input.Input), cancellationToken);
}

public sealed class GetWorkflowRunInput
{
    [Explained("params.runId")]
    public required Guid RunId { get; init; }
}

internal sealed class GetWorkflowRunAction(IRequestDispatcher dispatcher) : PlatformAction<GetWorkflowRunInput, WorkflowRunDto>
{
    public override string Key => "workflows.get_run";

    public override string ModuleKey => WorkflowsModule.ModuleKey;

    public override string Title => L("titles.workflowsGetRun");

    public override string Description => L("hints.workflowsGetRun");

    public override string RequiredFeature => Features.Workflows.View;

    public override bool IsMutation => false;

    protected override Task<WorkflowRunDto> ExecuteAsync(GetWorkflowRunInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new GetWorkflowRunQuery(input.RunId), cancellationToken);
}
