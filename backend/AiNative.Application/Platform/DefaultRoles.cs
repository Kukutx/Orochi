using AiNative.Application.Access;
using AiNative.Application.Analytics;
using AiNative.Application.Crm;
using AiNative.Application.Erp;
using AiNative.Application.Integrations;
using AiNative.Application.Objects;
using AiNative.Application.Projects;

namespace AiNative.Application.Platform;

/// <summary>
/// 新租户的内置角色。之后租户可以随意修改权限或新增角色。
/// </summary>
public static class DefaultRoles
{
    public const string Admin = "admin";
    public const string Member = "member";
    public const string Viewer = "viewer";

    public static IReadOnlyList<(string Key, string Name, string Description, string[] Features)> All =>
    [
        (Admin, L("seed.roleAdmin"), L("seed.roleAdminHint"), [FeatureMatcher.All]),
        (Member, L("links.member"), L("seed.roleMemberHint"),
        [
            Features.Agents.View, Features.Agents.Wake, "tasks.*", Features.Runs.View, Features.Approvals.View,
            Features.Chat.Use, Features.Platform.MembersView, "knowledge.*", Features.Memory.Use, Features.Platform.ApiKeysUse,
            "workflows.*", CrmFeatures.View, CrmFeatures.Manage, ErpFeatures.View, ErpFeatures.Sales,
            ProjectFeatures.View, ProjectFeatures.Manage, AnalyticsFeatures.View, AnalyticsFeatures.Manage,
            ObjectFeatures.View, ObjectFeatures.Manage,
            IntegrationFeatures.View, IntegrationFeatures.ToolsUse,
        ]),
        (Viewer, L("seed.roleViewer"), L("seed.roleViewerHint"),
        [
            Features.Agents.View, Features.Tasks.View, Features.Runs.View, Features.Approvals.View, Features.Platform.MembersView,
            Features.Knowledge.View, Features.Workflows.View, CrmFeatures.View, ErpFeatures.View, ProjectFeatures.View,
            AnalyticsFeatures.View, IntegrationFeatures.View, ObjectFeatures.View,
        ]),
    ];
}
