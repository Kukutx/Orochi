using AiNative.Application.Access;
using AiNative.Application.Modules;

namespace AiNative.Application.Objects;

public static class ObjectFeatures
{
    public const string View = "objects.view";
    public const string Manage = "objects.manage";
    public const string Configure = "objects.configure";

    /// <summary>
    /// 限制访问的对象，除 <see cref="View"/> 外还需要的权限。
    /// </summary>
    public static string ViewOf(string objectKey) => $"{View}.{objectKey}";

    /// <summary>
    /// 限制访问的对象，除 <see cref="Manage"/> 外还需要的权限。
    /// </summary>
    public static string ManageOf(string objectKey) => $"{Manage}.{objectKey}";
}

public static class ObjectEventKeys
{
    public const string RecordCreated = "objects.record_created";
    public const string RecordUpdated = "objects.record_updated";
    public const string RecordDeleted = "objects.record_deleted";
}

/// <summary>
/// 业务对象推送给客户端的实体变化类型。
/// </summary>
public static class ObjectRealtime
{
    public const string Definition = "object_definition";
    public const string Record = "object_record";
}

/// <summary>
/// 业务对象：平台自带模块覆盖不到的业务，由空间自己定义数据长什么样。
/// 定义好就有列表、表单、权限、自动化事件和智能体工具，不需要写代码。
/// </summary>
internal sealed class ObjectsModule : IPlatformModule
{
    public const string ModuleKey = "objects";

    private static string PayloadNote => L("events.objectPayload");

    public string Key => ModuleKey;

    public string Name => L("modules.objects");

    public string Description => L("hints.moduleObjects");

    public bool IsCore => false;

    public bool EnabledByDefault => true;

    public IReadOnlyList<string> DependsOn { get; } = [];

    public IReadOnlyList<FeatureDefinition> Features =>
    [
        new(ObjectFeatures.View, L("permissions.objectsView"), ModuleKey),
        new(ObjectFeatures.Manage, L("permissions.objectsManage"), ModuleKey),
        new(ObjectFeatures.Configure, L("permissions.objectsConfigure"), ModuleKey),
    ];

    public IReadOnlyList<PlatformEventDefinition> Events =>
    [
        new(
            ObjectEventKeys.RecordCreated,
            L("events.recordCreated"),
            ModuleKey,
            ObjectFeatures.View,
            L("events.recordCreatedHint", ("payload", PayloadNote))),
        new(
            ObjectEventKeys.RecordUpdated,
            L("events.recordUpdated"),
            ModuleKey,
            ObjectFeatures.View,
            L("events.recordUpdatedHint", ("payload", PayloadNote))),
        new(
            ObjectEventKeys.RecordDeleted,
            L("events.recordDeleted"),
            ModuleKey,
            ObjectFeatures.View,
            L("events.recordDeletedHint", ("payload", PayloadNote))),
    ];
}
