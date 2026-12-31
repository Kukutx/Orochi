using System.Text.Json;
using AiNative.Application.Abstractions;
using AiNative.Application.Access;
using AiNative.Application.Common;
using AiNative.Application.CustomFields;
using AiNative.Application.Modules;
using AiNative.Application.Realtime;
using AiNative.Application.Tenancy;
using AiNative.Contracts.Crm;
using AiNative.Domain.Common;
using AiNative.Domain.Crm;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace AiNative.Application.Crm;

[RequireFeature(CrmFeatures.View)]
public sealed record ListCrmFieldsQuery(CrmRecordType? RecordType = null) : IQuery<IReadOnlyList<CrmFieldDto>>;

[RequireFeature(CrmFeatures.Configure)]
public sealed record CreateCrmFieldCommand(SaveCrmFieldRequest Request) : ICommand<CrmFieldDto>;

[RequireFeature(CrmFeatures.Configure)]
public sealed record UpdateCrmFieldCommand(Guid Id, SaveCrmFieldRequest Request) : ICommand<CrmFieldDto>;

[RequireFeature(CrmFeatures.Configure)]
public sealed record DeleteCrmFieldCommand(Guid Id) : ICommand<Unit>;

[RequireFeature(CrmFeatures.Configure)]
public sealed record ReorderCrmFieldsCommand(ReorderCrmFieldsRequest Request) : ICommand<IReadOnlyList<CrmFieldDto>>;

/// <summary>
/// 自定义字段的数据清理（删除字段、删除选项时）。按 jsonb 在数据库里直接改，不把记录逐条读出来。
/// 只改值，不动 UpdatedAt：这是配置变化，不算编辑记录，也不让别人手里的编辑版本失效。
/// </summary>
public interface ICrmCustomFieldStore
{
    Task RemoveValuesAsync(CrmRecordType recordType, string key, CancellationToken cancellationToken);

    /// <summary>
    /// 去掉已删除选项的值：单选直接清空，多选去掉对应项（去完为空则清空）。
    /// </summary>
    Task RemoveOptionsAsync(CrmRecordType recordType, string key, bool multiple, IReadOnlyCollection<string> options, CancellationToken cancellationToken);

    /// <summary>
    /// 选项改了写法（只差大小写）：记录里的值跟着改，以后删除这个选项时才清得掉。
    /// </summary>
    Task RenameOptionsAsync(CrmRecordType recordType, string key, bool multiple, IReadOnlyDictionary<string, string> renamed, CancellationToken cancellationToken);
}

public static class CrmFieldLimits
{
    public const int MaxFieldsPerRecordType = 50;

    /// <summary>
    /// 客户管理里能用的字段类型。多行文字和关联记录目前只在业务对象里提供。
    /// </summary>
    public static bool IsSupported(CustomFieldType type) => type is >= CustomFieldType.Text and <= CustomFieldType.Checkbox;
}

public sealed class SaveCrmFieldRequestValidator : AbstractValidator<SaveCrmFieldRequest>
{
    public SaveCrmFieldRequestValidator()
    {
        RuleFor(x => x.RecordType).IsInEnum().WithMessage(_ => L("crm.badRecordType")).OverridePropertyName("recordType");
        RuleFor(x => x.Type).Must(CrmFieldLimits.IsSupported).WithMessage(_ => L("crm.badFieldType")).OverridePropertyName("type");
        RuleFor(x => x.Key).NotEmpty().WithMessage(_ => L("validation.fieldKeyMissing"))
            .Must(k => CustomFieldLimits.KeyPattern().IsMatch(k)).WithMessage(_ => L("validation.fieldKey"))
            .OverridePropertyName("key");
        RuleFor(x => x.Label).Must(l => !string.IsNullOrWhiteSpace(l)).WithMessage(_ => L("validation.fieldNameMissing")).Text(50, "fields.fieldName").OverridePropertyName("label");
        RuleFor(x => x.Description).Text(500, "fields.description").OverridePropertyName("description");
        RuleFor(x => x.Required).Equal(false).When(x => x.Type == CustomFieldType.Checkbox).WithMessage(_ => L("crm.yesNoNotRequired")).OverridePropertyName("required");
        When(x => CustomFieldLimits.HasOptions(x.Type), () =>
        {
            RuleFor(x => x.Options)
                .Must(o => o.Any(v => !string.IsNullOrWhiteSpace(v))).WithMessage(_ => L("validation.optionMissing"))
                .Must(o => o.Count <= CustomFieldLimits.MaxOptions).WithMessage(_ => L("validation.optionsMax", ("max", CustomFieldLimits.MaxOptions)))
                .Must(o => o.Where(v => !string.IsNullOrWhiteSpace(v)).Select(v => v.Trim().ToUpperInvariant()).Distinct().Count() == o.Count(v => !string.IsNullOrWhiteSpace(v)))
                .WithMessage(_ => L("validation.optionTwice"))
                .OverridePropertyName("options");
            RuleForEach(x => x.Options).MaximumLength(CustomFieldLimits.MaxOptionLength).WithMessage(_ => L("validation.optionTooLong", ("max", CustomFieldLimits.MaxOptionLength))).OverridePropertyName("options");
        });
    }
}

public sealed class CreateCrmFieldCommandValidator : AbstractValidator<CreateCrmFieldCommand>
{
    public CreateCrmFieldCommandValidator() => RuleFor(x => x.Request).SetValidator(new SaveCrmFieldRequestValidator());
}

public sealed class UpdateCrmFieldCommandValidator : AbstractValidator<UpdateCrmFieldCommand>
{
    public UpdateCrmFieldCommandValidator() => RuleFor(x => x.Request).SetValidator(new SaveCrmFieldRequestValidator());
}

public sealed class ReorderCrmFieldsCommandValidator : AbstractValidator<ReorderCrmFieldsCommand>
{
    public ReorderCrmFieldsCommandValidator()
    {
        RuleFor(x => x.Request.RecordType).IsInEnum().WithMessage(_ => L("crm.badRecordType")).OverridePropertyName("recordType");
        RuleFor(x => x.Request.Ids).Must(ids => ids.Distinct().Count() == ids.Count).WithMessage(_ => L("validation.fieldTwice")).OverridePropertyName("ids");
    }
}

internal sealed class CrmFieldHandlers(
    IAppDbContext db,
    ITenantContext tenant,
    ITransactionLock locks,
    ICrmCustomFieldStore store,
    IChangeFeed changes) :
    IRequestHandler<ListCrmFieldsQuery, IReadOnlyList<CrmFieldDto>>,
    IRequestHandler<CreateCrmFieldCommand, CrmFieldDto>,
    IRequestHandler<UpdateCrmFieldCommand, CrmFieldDto>,
    IRequestHandler<DeleteCrmFieldCommand, Unit>,
    IRequestHandler<ReorderCrmFieldsCommand, IReadOnlyList<CrmFieldDto>>
{
    public async Task<IReadOnlyList<CrmFieldDto>> HandleAsync(ListCrmFieldsQuery request, CancellationToken cancellationToken)
    {
        var query = db.CrmFieldDefinitions.AsNoTracking();
        if (request.RecordType is { } recordType)
        {
            query = query.Where(f => f.RecordType == recordType);
        }

        var fields = await query.OrderBy(f => f.RecordType).ThenBy(f => f.Position).ThenBy(f => f.CreatedAt)
            .ToListAsync(cancellationToken).ConfigureAwait(false);
        return [.. fields.Select(f => f.ToDto())];
    }

    public async Task<CrmFieldDto> HandleAsync(CreateCrmFieldCommand request, CancellationToken cancellationToken)
    {
        var r = request.Request;
        await LockAsync(cancellationToken).ConfigureAwait(false);
        var siblings = await db.CrmFieldDefinitions.Where(f => f.RecordType == r.RecordType).ToListAsync(cancellationToken).ConfigureAwait(false);
        if (siblings.Count >= CrmFieldLimits.MaxFieldsPerRecordType)
        {
            throw new ConflictException("crm_field.limit_reached", L("crm.fieldsMax", ("max", CrmFieldLimits.MaxFieldsPerRecordType)));
        }

        if (siblings.Any(f => f.Key == r.Key))
        {
            throw new ConflictException("crm_field.key_taken", L("validation.fieldKeyTaken", ("key", r.Key)));
        }

        EnsureLabelAvailable(siblings, r.Label, exceptId: null);
        var field = new CrmFieldDefinition
        {
            RecordType = r.RecordType,
            Key = r.Key,
            Label = r.Label.Trim(),
            Type = r.Type,
            Position = siblings.Count == 0 ? 0 : siblings.Max(f => f.Position) + 1,
        };
        Apply(field, r);
        db.CrmFieldDefinitions.Add(field);
        changes.Publish(CrmRealtime.Field, field.Id, RealtimeChangeKind.Created);
        return field.ToDto();
    }

    /// <summary>
    /// 修改名称、说明、选项和是否必填；标识、类型和记录类型创建后不能改（已有数据按它们存储和校验）。
    /// 删掉的选项会从记录里清除。
    /// </summary>
    public async Task<CrmFieldDto> HandleAsync(UpdateCrmFieldCommand request, CancellationToken cancellationToken)
    {
        var r = request.Request;
        await LockAsync(cancellationToken).ConfigureAwait(false);
        var field = await db.CrmFieldDefinitions.FirstOrDefaultAsync(f => f.Id == request.Id, cancellationToken).ConfigureAwait(false)
                    ?? throw new NotFoundException("crm_field", request.Id);
        var errors = new Dictionary<string, string[]>();
        if (field.RecordType != r.RecordType)
        {
            errors["recordType"] = [L("crm.fieldRecordTypeFixed")];
        }

        if (field.Key != r.Key)
        {
            errors["key"] = [L("crm.fieldKeyFixed")];
        }

        if (field.Type != r.Type)
        {
            errors["type"] = [L("crm.fieldTypeFixed")];
        }

        if (errors.Count > 0)
        {
            throw new ValidationFailedException(errors);
        }

        var siblings = await db.CrmFieldDefinitions.Where(f => f.RecordType == field.RecordType).ToListAsync(cancellationToken).ConfigureAwait(false);
        EnsureLabelAvailable(siblings, r.Label, field.Id);

        var previous = field.Options;
        field.Label = r.Label.Trim();
        Apply(field, r);
        var (removed, renamed) = CustomFieldValues.CompareOptions(previous, field.Options);
        var multiple = field.Type == CustomFieldType.MultiSelect;
        if (renamed.Count > 0)
        {
            await store.RenameOptionsAsync(field.RecordType, field.Key, multiple, renamed, cancellationToken).ConfigureAwait(false);
        }

        if (removed.Count > 0)
        {
            await store.RemoveOptionsAsync(field.RecordType, field.Key, multiple, removed, cancellationToken).ConfigureAwait(false);
        }

        if (removed.Count + renamed.Count > 0)
        {
            changes.Publish(RecordEntity(field.RecordType), tenant.TenantId, RealtimeChangeKind.Updated);
        }

        changes.Publish(CrmRealtime.Field, field.Id, RealtimeChangeKind.Updated);
        return field.ToDto();
    }

    /// <summary>
    /// 删除字段，同时清除所有记录里这个字段的值。
    /// </summary>
    public async Task<Unit> HandleAsync(DeleteCrmFieldCommand request, CancellationToken cancellationToken)
    {
        await LockAsync(cancellationToken).ConfigureAwait(false);
        var field = await db.CrmFieldDefinitions.FirstOrDefaultAsync(f => f.Id == request.Id, cancellationToken).ConfigureAwait(false)
                    ?? throw new NotFoundException("crm_field", request.Id);
        await store.RemoveValuesAsync(field.RecordType, field.Key, cancellationToken).ConfigureAwait(false);
        db.CrmFieldDefinitions.Remove(field);
        changes.Publish(CrmRealtime.Field, field.Id, RealtimeChangeKind.Deleted);
        changes.Publish(RecordEntity(field.RecordType), tenant.TenantId, RealtimeChangeKind.Updated);
        return Unit.Value;
    }

    public async Task<IReadOnlyList<CrmFieldDto>> HandleAsync(ReorderCrmFieldsCommand request, CancellationToken cancellationToken)
    {
        var r = request.Request;
        await LockAsync(cancellationToken).ConfigureAwait(false);
        var fields = await db.CrmFieldDefinitions.Where(f => f.RecordType == r.RecordType).ToDictionaryAsync(f => f.Id, cancellationToken).ConfigureAwait(false);
        if (fields.Count != r.Ids.Count || r.Ids.Any(id => !fields.ContainsKey(id)))
        {
            throw new ValidationFailedException(new Dictionary<string, string[]> { ["ids"] = [L("crm.fieldListChanged")] });
        }

        for (var position = 0; position < r.Ids.Count; position++)
        {
            fields[r.Ids[position]].Position = position;
        }

        changes.Publish(CrmRealtime.Field, tenant.TenantId, RealtimeChangeKind.Updated);
        return [.. r.Ids.Select(id => fields[id].ToDto())];
    }

    public static string RecordEntity(CrmRecordType recordType) => recordType switch
    {
        CrmRecordType.Company => CrmRealtime.Company,
        CrmRecordType.Contact => CrmRealtime.Contact,
        _ => CrmRealtime.Deal,
    };

    // 同一空间的字段配置串行修改：数量上限、标识和名称唯一都基于最新的列表判断。
    private Task LockAsync(CancellationToken cancellationToken) => locks.AcquireAsync($"crm-fields:{tenant.TenantId}", cancellationToken);

    private static void EnsureLabelAvailable(IEnumerable<CrmFieldDefinition> siblings, string label, Guid? exceptId)
    {
        var trimmed = label.Trim();
        if (siblings.Any(f => f.Id != exceptId && string.Equals(f.Label, trimmed, StringComparison.OrdinalIgnoreCase)))
        {
            throw new ConflictException("crm_field.label_taken", L("validation.fieldNameTaken", ("name", trimmed)));
        }
    }

    private static void Apply(CrmFieldDefinition field, SaveCrmFieldRequest r)
    {
        field.Description = r.Description.Trim();
        field.Required = r.Required && r.Type != CustomFieldType.Checkbox;
        field.Options = CustomFieldLimits.HasOptions(r.Type)
            ? [.. r.Options.Select(o => o.Trim()).Where(o => o.Length > 0)]
            : [];
    }
}

/// <summary>
/// 一次请求内复用的自定义字段定义，以及保存记录时的取值校验。
/// </summary>
internal sealed class CrmCustomFields(IAppDbContext db)
{
    private readonly Dictionary<CrmRecordType, IReadOnlyList<CrmFieldDefinition>> _definitions = [];

    public async Task<IReadOnlyList<CrmFieldDefinition>> DefinitionsAsync(CrmRecordType recordType, CancellationToken cancellationToken)
    {
        if (!_definitions.TryGetValue(recordType, out var fields))
        {
            fields = await db.CrmFieldDefinitions.AsNoTracking().Where(f => f.RecordType == recordType)
                .OrderBy(f => f.Position).ThenBy(f => f.CreatedAt)
                .ToListAsync(cancellationToken).ConfigureAwait(false);
            _definitions[recordType] = fields;
        }

        return fields;
    }

    /// <summary>
    /// 新建记录：没传也要检查必填字段。
    /// </summary>
    public async Task<Dictionary<string, JsonElement>> ForCreateAsync(CrmRecordType recordType, IReadOnlyDictionary<string, JsonElement>? values, CancellationToken cancellationToken)
        => Validated(Merge(await DefinitionsAsync(recordType, cancellationToken).ConfigureAwait(false), null, values ?? new Dictionary<string, JsonElement>()));

    /// <summary>
    /// 编辑记录：没传表示不修改（返回 null）；传了就整体替换。
    /// </summary>
    public async Task<Dictionary<string, JsonElement>?> ForUpdateAsync(CrmRecordType recordType, IReadOnlyDictionary<string, JsonElement>? values, CancellationToken cancellationToken)
        => values is null ? null : Validated(Merge(await DefinitionsAsync(recordType, cancellationToken).ConfigureAwait(false), null, values));

    private static (Dictionary<string, JsonElement> Values, Dictionary<string, string> Errors) Merge(
        IReadOnlyList<CrmFieldDefinition> fields,
        IReadOnlyDictionary<string, JsonElement>? current,
        IReadOnlyDictionary<string, JsonElement> changes)
    {
        var errors = new Dictionary<string, string>(StringComparer.Ordinal);
        return (CustomFieldValues.Merge(fields, current, changes, errors), errors);
    }

    private static Dictionary<string, JsonElement> Validated((Dictionary<string, JsonElement> Values, Dictionary<string, string> Errors) result)
        => result.Errors.Count == 0
            ? result.Values
            : throw new ValidationFailedException(result.Errors.ToDictionary(e => $"customFields.{e.Key}", e => new[] { e.Value }));
}
