using AiNative.Application.Abstractions;
using AiNative.Application.Access;
using AiNative.Application.Actions;
using AiNative.Application.Agents.Actions;
using AiNative.Application.Common;
using AiNative.Contracts.Work;
using AiNative.Domain.Work;
using Microsoft.EntityFrameworkCore;

namespace AiNative.Application.Work.Actions;

public sealed class ListTasksInput
{
    [Explained("params.tasksOfAgent")]
    public Guid? AssigneeAgentId { get; init; }

    [Explained("params.tasksOfAll")]
    public bool AllAssignees { get; init; }

    [Explained("params.taskStatusFilter")]
    public WorkItemStatus? Status { get; init; }

    [Explained("params.openOnly")]
    public bool OpenOnly { get; init; } = true;

    [Explained("params.taskSearch")]
    public string? Search { get; init; }

    [Explained("params.tasksOfProject")]
    public Guid? ProjectId { get; init; }

    [Explained("params.tasksOfMilestone")]
    public Guid? MilestoneId { get; init; }

    [Explained("params.limit20")]
    public int Limit { get; init; } = 20;
}

internal sealed class ListTasksAction(IRequestDispatcher dispatcher) : PlatformAction<ListTasksInput, IReadOnlyList<WorkItemDto>>
{
    public override string Key => "tasks.list";

    public override string ModuleKey => AgentsModuleKeys.Agents;

    public override string Title => L("titles.tasksList");

    public override string Description => L("hints.tasksList");

    public override string RequiredFeature => Features.Tasks.View;

    public override bool IsMutation => false;

    protected override async Task<IReadOnlyList<WorkItemDto>> ExecuteAsync(ListTasksInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var scoped = input.ProjectId is not null || input.MilestoneId is not null;
        var assignee = input.AllAssignees ? null : input.AssigneeAgentId ?? (context.Actor.IsAgent && !scoped ? context.Actor.Id : null);
        var result = await dispatcher.SendAsync(
            new ListWorkItemsQuery(input.Status, assignee, null, input.Search, input.OpenOnly, 1, Math.Clamp(input.Limit, 1, 100), input.ProjectId, input.MilestoneId),
            cancellationToken).ConfigureAwait(false);
        return result.Items;
    }
}

public sealed class GetTaskInput
{
    [Explained("params.taskId")]
    public required Guid TaskId { get; init; }
}

internal sealed class GetTaskAction(IRequestDispatcher dispatcher) : PlatformAction<GetTaskInput, WorkItemDetailDto>
{
    public override string Key => "tasks.get";

    public override string ModuleKey => AgentsModuleKeys.Agents;

    public override string Title => L("titles.tasksGet");

    public override string Description => L("hints.tasksGet");

    public override string RequiredFeature => Features.Tasks.View;

    public override bool IsMutation => false;

    protected override Task<WorkItemDetailDto> ExecuteAsync(GetTaskInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new GetWorkItemQuery(input.TaskId), cancellationToken);
}

public sealed class CreateTaskInput
{
    [Explained("params.taskTitle")]
    public required string Title { get; init; }

    [Explained("params.taskDescription")]
    public string Description { get; init; } = string.Empty;

    [Explained("params.priority")]
    public WorkItemPriority Priority { get; init; } = WorkItemPriority.Medium;

    [Explained("params.parentTask")]
    public Guid? ParentId { get; init; }

    [Explained("params.taskAgent")]
    public Guid? AssigneeAgentId { get; init; }

    [Explained("params.taskProject")]
    public Guid? ProjectId { get; init; }

    [Explained("params.taskMilestone")]
    public Guid? MilestoneId { get; init; }

    [Explained("params.taskStart")]
    public DateOnly? StartDate { get; init; }

    [Explained("params.dueDate")]
    public DateOnly? DueDate { get; init; }

    [Explained("params.dependsOn")]
    public IReadOnlyList<Guid> DependsOn { get; init; } = [];
}

internal sealed class CreateTaskAction(IRequestDispatcher dispatcher) : PlatformAction<CreateTaskInput, WorkItemDto>
{
    public override string Key => "tasks.create";

    public override string ModuleKey => AgentsModuleKeys.Agents;

    public override string Title => L("titles.tasksCreate");

    public override string Description => L("hints.tasksCreate");

    public override string RequiredFeature => Features.Tasks.Manage;

    protected override Task<WorkItemDto> ExecuteAsync(CreateTaskInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(
            new CreateWorkItemCommand(new CreateWorkItemRequest
            {
                Title = input.Title,
                Description = input.Description,
                Priority = input.Priority,
                ParentId = input.ParentId,
                AssigneeAgentId = input.AssigneeAgentId,
                ProjectId = input.ProjectId,
                MilestoneId = input.MilestoneId,
                StartDate = input.StartDate,
                DueDate = input.DueDate,
                DependsOn = input.DependsOn,
            }),
            cancellationToken);
}

public sealed class ScheduleTaskInput
{
    [Explained("params.taskId")]
    public required Guid TaskId { get; init; }

    [Explained("params.taskProjectKeep")]
    public Guid? ProjectId { get; init; }

    [Explained("params.taskMilestoneNew")]
    public Guid? MilestoneId { get; init; }

    [Explained("params.taskOutOfProject")]
    public bool RemoveFromProject { get; init; }

    [Explained("params.taskStartKeep")]
    public DateOnly? StartDate { get; init; }

    [Explained("params.clearStart")]
    public bool ClearStartDate { get; init; }

    [Explained("params.taskDueKeep")]
    public DateOnly? DueDate { get; init; }

    [Explained("params.clearDue")]
    public bool ClearDueDate { get; init; }

    [Explained("params.shiftDependents")]
    public bool ShiftDependents { get; init; }
}

internal sealed class ScheduleTaskAction(IRequestDispatcher dispatcher, IAppDbContext db) : PlatformAction<ScheduleTaskInput, ScheduleWorkItemResultDto>
{
    public override string Key => "tasks.schedule";

    public override string ModuleKey => AgentsModuleKeys.Agents;

    public override string Title => L("titles.tasksSchedule");

    public override string Description => L("hints.tasksSchedule");

    public override string RequiredFeature => Features.Tasks.Manage;

    protected override async Task<ScheduleWorkItemResultDto> ExecuteAsync(ScheduleTaskInput input, ActionContext context, CancellationToken cancellationToken)
    {
        // 直接查库读取当前内容，只要求本动作声明的权限。
        var item = await db.WorkItems.AsNoTracking().FirstOrDefaultAsync(w => w.Id == input.TaskId, cancellationToken).ConfigureAwait(false)
                   ?? throw new NotFoundException("work_item", input.TaskId);
        var (projectId, milestoneId) = input.RemoveFromProject
            ? (null, null)
            : input.ProjectId is not null || input.MilestoneId is not null
                ? (input.ProjectId, input.MilestoneId)
                : (item.ProjectId, item.MilestoneId);
        var startDate = input.ClearStartDate ? null : input.StartDate ?? item.StartDate;
        var dueDate = input.ClearDueDate ? null : input.DueDate ?? item.DueDate;

        // 基于读到的版本修改，期间被别人改过就返回冲突，不会覆盖别人的修改。
        DateTimeOffset? expected = item.UpdatedAt;
        if (projectId != item.ProjectId || milestoneId != item.MilestoneId)
        {
            var moved = await dispatcher.SendAsync(
                new UpdateWorkItemCommand(item.Id, new UpdateWorkItemRequest
                {
                    Title = item.Title,
                    Description = item.Description,
                    Status = item.Status,
                    Priority = item.Priority,
                    ProjectId = projectId,
                    MilestoneId = milestoneId,
                    StartDate = startDate,
                    DueDate = dueDate,
                    AssigneeAgentId = item.AssigneeAgentId,
                    AssigneeUserId = item.AssigneeUserId,
                    ExpectedUpdatedAt = expected,
                }),
                cancellationToken).ConfigureAwait(false);
            if (!input.ShiftDependents)
            {
                return new ScheduleWorkItemResultDto(moved, []);
            }

            // 同一事务里刚检查并改过，接着顺延不用再比对版本。
            expected = null;
        }

        return await dispatcher.SendAsync(
            new ScheduleWorkItemCommand(item.Id, new ScheduleWorkItemRequest
            {
                StartDate = startDate,
                DueDate = dueDate,
                ShiftDependents = input.ShiftDependents,
                ExpectedUpdatedAt = expected,
            }),
            cancellationToken).ConfigureAwait(false);
    }
}

public sealed class TaskDependencyInput
{
    [Explained("params.waitingTask")]
    public required Guid TaskId { get; init; }

    [Explained("params.predecessor")]
    public required Guid DependsOnTaskId { get; init; }
}

internal sealed class AddTaskDependencyAction(IRequestDispatcher dispatcher) : PlatformAction<TaskDependencyInput, WorkItemLinkDto>
{
    public override string Key => "tasks.add_dependency";

    public override string ModuleKey => AgentsModuleKeys.Agents;

    public override string Title => L("titles.tasksAddPredecessor");

    public override string Description => L("hints.tasksAddPredecessor");

    public override string RequiredFeature => Features.Tasks.Manage;

    protected override Task<WorkItemLinkDto> ExecuteAsync(TaskDependencyInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new AddWorkItemDependencyCommand(input.TaskId, input.DependsOnTaskId), cancellationToken);
}

internal sealed class RemoveTaskDependencyAction(IRequestDispatcher dispatcher) : PlatformAction<TaskDependencyInput, WorkItemLinkDto>
{
    public override string Key => "tasks.remove_dependency";

    public override string ModuleKey => AgentsModuleKeys.Agents;

    public override string Title => L("titles.tasksRemovePredecessor");

    public override string Description => L("hints.tasksRemovePredecessor");

    public override string RequiredFeature => Features.Tasks.Manage;

    protected override Task<WorkItemLinkDto> ExecuteAsync(TaskDependencyInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new RemoveWorkItemDependencyCommand(input.TaskId, input.DependsOnTaskId), cancellationToken);
}

public sealed class UpdateTaskStatusInput
{
    [Explained("params.taskId")]
    public required Guid TaskId { get; init; }

    [Explained("params.newStatus")]
    public required WorkItemStatus Status { get; init; }

    [Explained("params.statusComment")]
    public string? Comment { get; init; }
}

internal sealed class UpdateTaskStatusAction(IRequestDispatcher dispatcher) : PlatformAction<UpdateTaskStatusInput, WorkItemDto>
{
    public override string Key => "tasks.update_status";

    public override string ModuleKey => AgentsModuleKeys.Agents;

    public override string Title => L("titles.tasksUpdateStatus");

    public override string Description => L("hints.tasksUpdateStatus");

    public override string RequiredFeature => Features.Tasks.Manage;

    protected override Task<WorkItemDto> ExecuteAsync(UpdateTaskStatusInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new ChangeWorkItemStatusCommand(input.TaskId, input.Status, input.Comment, context.RunId), cancellationToken);
}

public sealed class AssignTaskInput
{
    [Explained("params.taskId")]
    public required Guid TaskId { get; init; }

    [Explained("params.newAgent")]
    public Guid? AssigneeAgentId { get; init; }
}

internal sealed class AssignTaskAction(IRequestDispatcher dispatcher) : PlatformAction<AssignTaskInput, WorkItemDto>
{
    public override string Key => "tasks.assign";

    public override string ModuleKey => AgentsModuleKeys.Agents;

    public override string Title => L("titles.tasksAssign");

    public override string Description => L("hints.tasksAssign");

    public override string RequiredFeature => Features.Tasks.Manage;

    protected override Task<WorkItemDto> ExecuteAsync(AssignTaskInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new AssignWorkItemCommand(input.TaskId, input.AssigneeAgentId, null), cancellationToken);
}

public sealed class CommentTaskInput
{
    [Explained("params.taskId")]
    public required Guid TaskId { get; init; }

    [Explained("params.commentBody")]
    public required string Body { get; init; }
}

internal sealed class CommentTaskAction(IRequestDispatcher dispatcher) : PlatformAction<CommentTaskInput, CommentDto>
{
    public override string Key => "tasks.comment";

    public override string ModuleKey => AgentsModuleKeys.Agents;

    public override string Title => L("permissions.tasksComment");

    public override string Description => L("hints.tasksComment");

    public override string RequiredFeature => Features.Tasks.Comment;

    protected override Task<CommentDto> ExecuteAsync(CommentTaskInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new AddCommentCommand(input.TaskId, input.Body, context.RunId), cancellationToken);
}
