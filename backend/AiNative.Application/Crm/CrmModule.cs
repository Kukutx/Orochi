using AiNative.Application.Access;
using AiNative.Application.Modules;

namespace AiNative.Application.Crm;

public static class CrmFeatures
{
    public const string View = "crm.view";
    public const string Manage = "crm.manage";
    public const string Configure = "crm.configure";
}

public static class CrmEventKeys
{
    public const string CompanyCreated = "crm.company_created";
    public const string ContactCreated = "crm.contact_created";
    public const string DealCreated = "crm.deal_created";
    public const string DealStageChanged = "crm.deal_stage_changed";
    public const string ActivityLogged = "crm.activity_logged";
}

/// <summary>
/// 客户管理：客户、联系人、商机与跟进记录，按空间配置的销售阶段推进商机。
/// </summary>
internal sealed class CrmModule : IPlatformModule
{
    public const string ModuleKey = "crm";

    public string Key => ModuleKey;

    public string Name => L("modules.crm");

    public string Description => L("hints.moduleCrm");

    public bool IsCore => false;

    public bool EnabledByDefault => true;

    public IReadOnlyList<FeatureDefinition> Features =>
    [
        new(CrmFeatures.View, L("permissions.crmView"), ModuleKey),
        new(CrmFeatures.Manage, L("permissions.crmManage"), ModuleKey),
        new(CrmFeatures.Configure, L("permissions.crmConfigure"), ModuleKey),
    ];

    public IReadOnlyList<PlatformEventDefinition> Events =>
    [
        new(
            CrmEventKeys.CompanyCreated,
            L("events.companyCreated"),
            ModuleKey,
            CrmFeatures.View,
            L("events.companyCreatedHint")),
        new(
            CrmEventKeys.ContactCreated,
            L("events.contactCreated"),
            ModuleKey,
            CrmFeatures.View,
            L("events.contactCreatedHint")),
        new(
            CrmEventKeys.DealCreated,
            L("events.dealCreated"),
            ModuleKey,
            CrmFeatures.View,
            L("events.dealCreatedHint")),
        new(
            CrmEventKeys.DealStageChanged,
            L("events.dealMoved"),
            ModuleKey,
            CrmFeatures.View,
            L("events.dealMovedHint")),
        new(
            CrmEventKeys.ActivityLogged,
            L("events.activityLogged"),
            ModuleKey,
            CrmFeatures.View,
            L("events.activityLoggedHint")),
    ];
}

/// <summary>
/// 客户管理推送给客户端的实体变化类型。
/// </summary>
public static class CrmRealtime
{
    public const string Company = "crm_company";
    public const string Contact = "crm_contact";
    public const string Deal = "crm_deal";
    public const string Activity = "crm_activity";
    public const string Stage = "crm_stage";
    public const string Field = "crm_field";
}
