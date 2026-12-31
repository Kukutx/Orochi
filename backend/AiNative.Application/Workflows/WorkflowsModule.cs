using AiNative.Application.Access;
using AiNative.Application.Modules;

namespace AiNative.Application.Workflows;

/// <summary>
/// 自动化工作流：事件、定时或手动触发，按顺序执行平台动作、派活给智能体、调用模型处理文本、等待。
/// </summary>
internal sealed class WorkflowsModule : IPlatformModule
{
    public const string ModuleKey = "workflows";

    public string Key => ModuleKey;

    public string Name => L("modules.workflows");

    public string Description => L("hints.moduleWorkflows");

    public bool IsCore => false;

    public bool EnabledByDefault => true;

    public IReadOnlyList<FeatureDefinition> Features =>
    [
        new(Access.Features.Workflows.View, L("permissions.workflowsView"), ModuleKey),
        new(Access.Features.Workflows.Manage, L("permissions.workflowsManage"), ModuleKey),
        new(Access.Features.Workflows.Run, L("permissions.workflowsRun"), ModuleKey),
    ];
}
