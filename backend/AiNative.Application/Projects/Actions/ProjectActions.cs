using AiNative.Application.Abstractions;
using AiNative.Application.Actions;
using AiNative.Application.Common;
using AiNative.Contracts.Projects;
using AiNative.Domain.Projects;
using Microsoft.EntityFrameworkCore;

namespace AiNative.Application.Projects.Actions;

public sealed class ListProjectsInput
{
    [Explained("params.projectSearch")]
    public string? Search { get; init; }

    [Explained("params.projectStatus")]
    public ProjectStatus? Status { get; init; }

    [Explained("params.projectsEnded")]
    public bool IncludeClosed { get; init; }

    [Explained("params.limit20")]
    public int Limit { get; init; } = 20;
}

internal sealed class ListProjectsAction(IRequestDispatcher dispatcher) : PlatformAction<ListProjectsInput, IReadOnlyList<ProjectDto>>
{
    public override string Key => "projects.list";

    public override string ModuleKey => ProjectsModule.ModuleKey;

    public override string Title => L("titles.projectsList");

    public override string Description => L("hints.projectsList");

    public override string RequiredFeature => ProjectFeatures.View;

    public override bool IsMutation => false;

    protected override async Task<IReadOnlyList<ProjectDto>> ExecuteAsync(ListProjectsInput input, ActionContext context, CancellationToken cancellationToken)
        => (await dispatcher.SendAsync(
            new ListProjectsQuery(input.Search, input.Status, !input.IncludeClosed && input.Status is null, 1, Math.Clamp(input.Limit, 1, 100)),
            cancellationToken).ConfigureAwait(false)).Items;
}

public sealed class GetProjectInput
{
    [Explained("params.projectRef")]
    public required string Project { get; init; }
}

internal sealed class GetProjectAction(IRequestDispatcher dispatcher, ProjectRefs refs) : PlatformAction<GetProjectInput, ProjectDetailDto>
{
    public override string Key => "projects.get";

    public override string ModuleKey => ProjectsModule.ModuleKey;

    public override string Title => L("titles.projectsGet");

    public override string Description => L("hints.projectsGet");

    public override string RequiredFeature => ProjectFeatures.View;

    public override bool IsMutation => false;

    protected override async Task<ProjectDetailDto> ExecuteAsync(GetProjectInput input, ActionContext context, CancellationToken cancellationToken)
        => await dispatcher.SendAsync(new GetProjectQuery(await refs.ProjectIdAsync(input.Project, cancellationToken).ConfigureAwait(false)), cancellationToken)
            .ConfigureAwait(false);
}

internal sealed class GetProjectScheduleAction(IRequestDispatcher dispatcher, ProjectRefs refs) : PlatformAction<GetProjectInput, ProjectScheduleDto>
{
    public override string Key => "projects.get_schedule";

    public override string ModuleKey => ProjectsModule.ModuleKey;

    public override string Title => L("titles.projectsSchedule");

    public override string Description => L("hints.projectsSchedule");

    public override string RequiredFeature => ProjectFeatures.View;

    public override bool IsMutation => false;

    protected override async Task<ProjectScheduleDto> ExecuteAsync(GetProjectInput input, ActionContext context, CancellationToken cancellationToken)
        => await dispatcher.SendAsync(new GetProjectScheduleQuery(await refs.ProjectIdAsync(input.Project, cancellationToken).ConfigureAwait(false)), cancellationToken)
            .ConfigureAwait(false);
}

public sealed class ProjectMilestoneInput
{
    [Explained("params.milestoneNameExample")]
    public required string Name { get; init; }

    [Explained("params.milestoneDescription")]
    public string Description { get; init; } = string.Empty;

    [Explained("params.dueDate")]
    public DateOnly? DueDate { get; init; }
}

public sealed class CreateProjectInput
{
    [Explained("params.projectName")]
    public required string Name { get; init; }

    [Explained("params.projectGoal")]
    public string Description { get; init; } = string.Empty;

    [Explained("params.leadAgent")]
    public Guid? LeadAgentId { get; init; }

    [Explained("params.leadUser")]
    public Guid? LeadUserId { get; init; }

    [Explained("params.startDate")]
    public DateOnly? StartDate { get; init; }

    [Explained("params.targetDate")]
    public DateOnly? TargetDate { get; init; }

    [Explained("params.projectInitialStatus")]
    public ProjectStatus Status { get; init; } = ProjectStatus.Active;

    [Explained("params.projectMilestones")]
    public IReadOnlyList<ProjectMilestoneInput> Milestones { get; init; } = [];
}

internal sealed class CreateProjectAction(IRequestDispatcher dispatcher) : PlatformAction<CreateProjectInput, ProjectDetailDto>
{
    public override string Key => "projects.create";

    public override string ModuleKey => ProjectsModule.ModuleKey;

    public override string Title => L("titles.projectsCreate");

    public override string Description => L("hints.projectsCreate");

    public override string RequiredFeature => ProjectFeatures.Manage;

    protected override async Task<ProjectDetailDto> ExecuteAsync(CreateProjectInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var (leadUser, leadAgent) = (input.LeadUserId, input.LeadAgentId);
        if (leadUser is null && leadAgent is null)
        {
            leadUser = context.Actor.IsUser ? context.Actor.Id : null;
            leadAgent = context.Actor.IsAgent ? context.Actor.Id : null;
        }

        return await dispatcher.SendAsync(
            new CreateProjectCommand(
                new SaveProjectRequest
                {
                    Name = input.Name,
                    Description = input.Description,
                    Status = input.Status,
                    LeadUserId = leadUser,
                    LeadAgentId = leadAgent,
                    StartDate = input.StartDate,
                    TargetDate = input.TargetDate,
                },
                [.. input.Milestones.Select(m => new SaveProjectMilestoneRequest { Name = m.Name, Description = m.Description, DueDate = m.DueDate })]),
            cancellationToken).ConfigureAwait(false);
    }
}

public sealed class UpdateProjectInput
{
    [Explained("params.project")]
    public required string Project { get; init; }

    [Explained("params.newNameKeep")]
    public string? Name { get; init; }

    [Explained("params.projectGoalKeep")]
    public string? Description { get; init; }

    [Explained("params.projectStatusNew")]
    public ProjectStatus? Status { get; init; }

    [Explained("params.leadAgentNew")]
    public Guid? LeadAgentId { get; init; }

    [Explained("params.leadUserNew")]
    public Guid? LeadUserId { get; init; }

    [Explained("params.startDateNew")]
    public DateOnly? StartDate { get; init; }

    [Explained("params.targetDateNew")]
    public DateOnly? TargetDate { get; init; }
}

internal sealed class UpdateProjectAction(IRequestDispatcher dispatcher, ProjectRefs refs) : PlatformAction<UpdateProjectInput, ProjectDto>
{
    public override string Key => "projects.update";

    public override string ModuleKey => ProjectsModule.ModuleKey;

    public override string Title => L("titles.projectsUpdate");

    public override string Description => L("hints.projectsUpdate");

    public override string RequiredFeature => ProjectFeatures.Manage;

    protected override async Task<ProjectDto> ExecuteAsync(UpdateProjectInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var current = await refs.ProjectAsync(input.Project, cancellationToken).ConfigureAwait(false);
        var (leadUser, leadAgent) = input.LeadAgentId is not null || input.LeadUserId is not null
            ? (input.LeadUserId, input.LeadAgentId)
            : (current.LeadUserId, current.LeadAgentId);
        return await dispatcher.SendAsync(
            new UpdateProjectCommand(current.Id, new SaveProjectRequest
            {
                Name = input.Name ?? current.Name,
                Description = input.Description ?? current.Description,
                Status = input.Status ?? current.Status,
                LeadUserId = leadUser,
                LeadAgentId = leadAgent,
                StartDate = input.StartDate ?? current.StartDate,
                TargetDate = input.TargetDate ?? current.TargetDate,

                // 基于读到的版本修改，期间被别人改过就返回冲突，不会覆盖别人的修改。
                ExpectedUpdatedAt = current.UpdatedAt,
            }),
            cancellationToken).ConfigureAwait(false);
    }
}

public sealed class AddProjectMilestoneInput
{
    [Explained("params.project")]
    public required string Project { get; init; }

    [Explained("params.milestoneName")]
    public required string Name { get; init; }

    [Explained("params.milestoneDescription")]
    public string Description { get; init; } = string.Empty;

    [Explained("params.dueDate")]
    public DateOnly? DueDate { get; init; }
}

internal sealed class AddProjectMilestoneAction(IRequestDispatcher dispatcher, ProjectRefs refs) : PlatformAction<AddProjectMilestoneInput, ProjectMilestoneDto>
{
    public override string Key => "projects.add_milestone";

    public override string ModuleKey => ProjectsModule.ModuleKey;

    public override string Title => L("titles.projectsAddMilestone");

    public override string Description => L("hints.projectsAddMilestone");

    public override string RequiredFeature => ProjectFeatures.Manage;

    protected override async Task<ProjectMilestoneDto> ExecuteAsync(AddProjectMilestoneInput input, ActionContext context, CancellationToken cancellationToken)
        => await dispatcher.SendAsync(
            new AddProjectMilestoneCommand(
                await refs.ProjectIdAsync(input.Project, cancellationToken).ConfigureAwait(false),
                new SaveProjectMilestoneRequest { Name = input.Name, Description = input.Description, DueDate = input.DueDate }),
            cancellationToken).ConfigureAwait(false);
}

public sealed class CompleteProjectMilestoneInput
{
    [Explained("params.project")]
    public required string Project { get; init; }

    [Explained("params.milestone")]
    public required string Milestone { get; init; }
}

internal sealed class CompleteProjectMilestoneAction(IRequestDispatcher dispatcher, ProjectRefs refs) : PlatformAction<CompleteProjectMilestoneInput, ProjectMilestoneDto>
{
    public override string Key => "projects.complete_milestone";

    public override string ModuleKey => ProjectsModule.ModuleKey;

    public override string Title => L("titles.projectsCompleteMilestone");

    public override string Description => L("hints.projectsCompleteMilestone");

    public override string RequiredFeature => ProjectFeatures.Manage;

    protected override async Task<ProjectMilestoneDto> ExecuteAsync(CompleteProjectMilestoneInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var projectId = await refs.ProjectIdAsync(input.Project, cancellationToken).ConfigureAwait(false);
        var milestoneId = await refs.MilestoneIdAsync(projectId, input.Milestone, cancellationToken).ConfigureAwait(false);
        return await dispatcher.SendAsync(new SetProjectMilestoneCompletedCommand(projectId, milestoneId, true), cancellationToken).ConfigureAwait(false);
    }
}

public sealed class AddProjectMemberInput
{
    [Explained("params.project")]
    public required string Project { get; init; }

    [Explained("params.memberAgent")]
    public Guid? AgentId { get; init; }

    [Explained("params.memberUser")]
    public Guid? UserId { get; init; }

    [Explained("params.memberRole")]
    public string Responsibility { get; init; } = string.Empty;
}

internal sealed class AddProjectMemberAction(IRequestDispatcher dispatcher, ProjectRefs refs) : PlatformAction<AddProjectMemberInput, ProjectMemberDto>
{
    public override string Key => "projects.add_member";

    public override string ModuleKey => ProjectsModule.ModuleKey;

    public override string Title => L("titles.projectsAddMember");

    public override string Description => L("hints.projectsAddMember");

    public override string RequiredFeature => ProjectFeatures.Manage;

    protected override async Task<ProjectMemberDto> ExecuteAsync(AddProjectMemberInput input, ActionContext context, CancellationToken cancellationToken)
        => await dispatcher.SendAsync(
            new AddProjectMemberCommand(
                await refs.ProjectIdAsync(input.Project, cancellationToken).ConfigureAwait(false),
                new AddProjectMemberRequest { AgentId = input.AgentId, UserId = input.UserId, Responsibility = input.Responsibility }),
            cancellationToken).ConfigureAwait(false);
}

/// <summary>
/// 动作参数里的项目、里程碑引用（名称或 ID）。直接查库解析，不经过需要查看权限的查询，
/// 动作只要求它自己声明的权限。
/// </summary>
internal sealed class ProjectRefs(IAppDbContext db)
{
    public async Task<Project> ProjectAsync(string reference, CancellationToken cancellationToken)
    {
        var id = await ProjectIdAsync(reference, cancellationToken).ConfigureAwait(false);
        return await db.Projects.AsNoTracking().FirstOrDefaultAsync(p => p.Id == id, cancellationToken).ConfigureAwait(false)
               ?? throw new NotFoundException("project", id);
    }

    public async Task<Guid> ProjectIdAsync(string reference, CancellationToken cancellationToken)
    {
        if (Guid.TryParse(reference, out var id))
        {
            return id;
        }

        var name = reference.Trim().ToLowerInvariant();
        return await db.Projects.AsNoTracking().Where(p => p.Name.ToLower() == name).Select(p => (Guid?)p.Id)
                   .FirstOrDefaultAsync(cancellationToken).ConfigureAwait(false)
               ?? throw Invalid("project", L("projects.notFoundNamed", ("name", reference.Trim())));
    }

    public async Task<Guid> MilestoneIdAsync(Guid projectId, string reference, CancellationToken cancellationToken)
    {
        if (Guid.TryParse(reference, out var id))
        {
            return id;
        }

        var milestones = await db.ProjectMilestones.AsNoTracking().Where(m => m.ProjectId == projectId).OrderBy(m => m.CreatedAt)
            .Select(m => new { m.Id, m.Name }).ToListAsync(cancellationToken).ConfigureAwait(false);
        var wanted = reference.Trim();
        return milestones.FirstOrDefault(m => string.Equals(m.Name, wanted, StringComparison.OrdinalIgnoreCase))?.Id
               ?? throw Invalid(
                   "milestone",
                   milestones.Count == 0 ? L("projects.noMilestones") : L("projects.noMilestone", ("name", wanted), ("milestones", Listed(milestones.Select(m => m.Name)))));
    }

    private static ValidationFailedException Invalid(string field, string message) => new(new Dictionary<string, string[]> { [field] = [message] });
}
