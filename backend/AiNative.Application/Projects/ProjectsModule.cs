using AiNative.Application.Access;
using AiNative.Application.Agents.Actions;
using AiNative.Application.Modules;

namespace AiNative.Application.Projects;

public static class ProjectFeatures
{
    public const string View = "projects.view";
    public const string Manage = "projects.manage";
}

public static class ProjectEventKeys
{
    public const string ProjectCreated = "projects.project_created";
    public const string ProjectStatusChanged = "projects.project_status_changed";
    public const string MilestoneCompleted = "projects.milestone_completed";
}

/// <summary>
/// 项目管理推送给客户端的实体变化类型。
/// </summary>
public static class ProjectRealtime
{
    public const string Project = "project";
}

/// <summary>
/// 项目管理：把任务按项目和里程碑组织起来，实时统计进度。任务本身属于智能体团队模块，所以依赖它。
/// </summary>
internal sealed class ProjectsModule : IPlatformModule
{
    public const string ModuleKey = "projects";

    public string Key => ModuleKey;

    public string Name => L("modules.projects");

    public string Description => L("hints.moduleProjects");

    public bool IsCore => false;

    public bool EnabledByDefault => true;

    public IReadOnlyList<string> DependsOn { get; } = [AgentsModuleKeys.Agents];

    public IReadOnlyList<FeatureDefinition> Features =>
    [
        new(ProjectFeatures.View, L("permissions.projectsView"), ModuleKey),
        new(ProjectFeatures.Manage, L("permissions.projectsManage"), ModuleKey),
    ];

    public IReadOnlyList<PlatformEventDefinition> Events =>
    [
        new(
            ProjectEventKeys.ProjectCreated,
            L("events.projectCreated"),
            ModuleKey,
            ProjectFeatures.View,
            L("events.projectCreatedHint")),
        new(
            ProjectEventKeys.ProjectStatusChanged,
            L("events.projectMoved"),
            ModuleKey,
            ProjectFeatures.View,
            L("events.projectMovedHint")),
        new(
            ProjectEventKeys.MilestoneCompleted,
            L("events.milestoneCompleted"),
            ModuleKey,
            ProjectFeatures.View,
            L("events.milestoneCompletedHint")),
    ];
}
