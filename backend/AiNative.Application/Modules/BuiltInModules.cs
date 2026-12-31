using AiNative.Application.Access;
using AiNative.Application.Agents.Actions;

namespace AiNative.Application.Modules;

/// <summary>
/// 平台核心：租户、组织、成员、角色、模块与用量。不可停用。
/// </summary>
internal sealed class PlatformCoreModule : IPlatformModule
{
    public const string ModuleKey = "platform";

    public string Key => ModuleKey;

    public string Name => L("modules.platform");

    public string Description => L("hints.modulePlatform");

    public bool IsCore => true;

    public bool EnabledByDefault => true;

    public IReadOnlyList<FeatureDefinition> Features =>
    [
        new(Access.Features.Platform.MembersView, L("permissions.membersView"), ModuleKey),
        new(Access.Features.Platform.MembersManage, L("permissions.membersManage"), ModuleKey),
        new(Access.Features.Platform.RolesManage, L("permissions.rolesManage"), ModuleKey),
        new(Access.Features.Platform.OrganizationsManage, L("permissions.unitsManage"), ModuleKey),
        new(Access.Features.Platform.ModulesManage, L("permissions.modulesManage"), ModuleKey),
        new(Access.Features.Platform.UsageView, L("permissions.usageView"), ModuleKey),
        new(Access.Features.Platform.ApiKeysUse, L("permissions.apiKeys"), ModuleKey),
        new(Access.Features.Platform.SettingsManage, L("permissions.settings"), ModuleKey),
    ];
}

/// <summary>
/// 智能体员工：组织架构、任务协作、心跳执行、预算与审批。
/// </summary>
internal sealed class AgentsModule : IPlatformModule
{
    public string Key => AgentsModuleKeys.Agents;

    public string Name => L("modules.agents");

    public string Description => L("hints.moduleAgents");

    public bool IsCore => false;

    public bool EnabledByDefault => true;

    public IReadOnlyList<FeatureDefinition> Features =>
    [
        new(Access.Features.Agents.View, L("permissions.agentsView"), AgentsModuleKeys.Agents),
        new(Access.Features.Agents.Manage, L("permissions.agentsManage"), AgentsModuleKeys.Agents),
        new(Access.Features.Agents.Wake, L("permissions.agentsWake"), AgentsModuleKeys.Agents),
        new(Access.Features.Tasks.View, L("permissions.tasksView"), AgentsModuleKeys.Agents),
        new(Access.Features.Tasks.Manage, L("permissions.tasksManage"), AgentsModuleKeys.Agents),
        new(Access.Features.Tasks.Comment, L("permissions.tasksComment"), AgentsModuleKeys.Agents),
        new(Access.Features.Runs.View, L("permissions.runsView"), AgentsModuleKeys.Agents),
        new(Access.Features.Approvals.View, L("permissions.approvalsView"), AgentsModuleKeys.Agents),
        new(Access.Features.Approvals.Decide, L("permissions.approvalsDecide"), AgentsModuleKeys.Agents),
    ];

    public IReadOnlyList<PlatformEventDefinition> Events =>
    [
        new(
            PlatformEventKeys.TaskCreated,
            L("events.taskCreated"),
            AgentsModuleKeys.Agents,
            Access.Features.Tasks.View,
            L("events.taskCreatedHint")),
        new(
            PlatformEventKeys.TaskStatusChanged,
            L("events.taskMoved"),
            AgentsModuleKeys.Agents,
            Access.Features.Tasks.View,
            L("events.taskMovedHint")),
        new(
            PlatformEventKeys.TaskCommented,
            L("events.taskCommented"),
            AgentsModuleKeys.Agents,
            Access.Features.Tasks.View,
            L("events.taskCommentedHint")),
        new(
            PlatformEventKeys.ApprovalDecided,
            L("events.approvalDecided"),
            AgentsModuleKeys.Agents,
            Access.Features.Approvals.View,
            L("events.approvalDecidedHint")),
    ];
}

/// <summary>
/// 工作台对话：自然语言操作整个平台。
/// </summary>
internal sealed class ChatModule : IPlatformModule
{
    public const string ModuleKey = "chat";

    public string Key => ModuleKey;

    public string Name => L("modules.chat");

    public string Description => L("hints.moduleChat");

    public bool IsCore => false;

    public bool EnabledByDefault => true;

    public IReadOnlyList<FeatureDefinition> Features =>
    [
        new(Access.Features.Chat.Use, L("permissions.chatUse"), ModuleKey),
    ];
}

/// <summary>
/// 知识与记忆：知识库文档的混合检索（向量 + 关键词），以及人和智能体的长期记忆。
/// </summary>
internal sealed class KnowledgeModule : IPlatformModule
{
    public const string ModuleKey = "knowledge";

    public string Key => ModuleKey;

    public string Name => L("modules.knowledge");

    public string Description => L("hints.moduleKnowledge");

    public bool IsCore => false;

    public bool EnabledByDefault => true;

    public IReadOnlyList<FeatureDefinition> Features =>
    [
        new(Access.Features.Knowledge.View, L("permissions.knowledgeView"), ModuleKey),
        new(Access.Features.Knowledge.Manage, L("permissions.knowledgeManage"), ModuleKey),
        new(Access.Features.Memory.Use, L("permissions.memoryUse"), ModuleKey),
        new(Access.Features.Memory.Manage, L("permissions.memoryManage"), ModuleKey),
    ];
}
