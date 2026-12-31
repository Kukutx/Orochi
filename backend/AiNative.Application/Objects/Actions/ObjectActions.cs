using System.Text.Json;
using AiNative.Application.Abstractions;
using AiNative.Application.Actions;
using AiNative.Application.Common;
using AiNative.Contracts.Common;
using AiNative.Contracts.Objects;
using AiNative.Domain.Common;
using AiNative.Domain.Objects;

namespace AiNative.Application.Objects.Actions;

/// <summary>
/// 动作共用：按标识或名称找对象，按标识或名称认字段。模型常常照着用户的话直接写名称，两种写法都接受。
/// </summary>
internal sealed class ObjectRefs(ObjectCatalog objects)
{
    /// <summary>
    /// 参数里指明是哪个对象的属性。
    /// </summary>
    private static readonly HashSet<string> ReferenceProperties = new(StringComparer.OrdinalIgnoreCase) { "object", "key", "target" };

    public async Task<ObjectDefinition> ResolveAsync(string reference, CancellationToken cancellationToken)
    {
        var all = await objects.VisibleAsync(cancellationToken).ConfigureAwait(false);
        var text = reference.Trim();
        var matches = Match(all, text);
        return matches.Count switch
        {
            1 => objects.Touch(matches[0]),
            0 => throw new NotFoundException("object", text, all.Count == 0
                ? L("objects.none")
                : L("objects.noObject", ("name", text), ("objects", Listed(all.Select(d => d.Restricted ? d.Key : L("common.nameAndKey", ("name", d.Name), ("key", d.Key))))))),
            _ => throw new ConflictException("object.ambiguous", L("objects.ambiguous", ("count", matches.Count), ("name", text), ("keys", Listed(matches.Select(d => d.Key))))),
        };
    }

    /// <summary>
    /// 登记参数指向的限制访问的对象。参数还没检查过，认不出来就不管，执行时自然会报错。
    /// </summary>
    public async Task TouchAsync(JsonElement input, CancellationToken cancellationToken)
    {
        if (input.ValueKind != JsonValueKind.Object)
        {
            return;
        }

        var references = input.EnumerateObject().Where(p => p.Value.ValueKind == JsonValueKind.String && ReferenceProperties.Contains(p.Name))
            .Select(p => p.Value.GetString()!.Trim())
            .Select(r => r.StartsWith(RecordLinks.ObjectPrefix, StringComparison.Ordinal) ? r[RecordLinks.ObjectPrefix.Length..] : r)
            .ToList();
        if (references.Count == 0)
        {
            return;
        }

        var all = await objects.VisibleAsync(cancellationToken).ConfigureAwait(false);
        foreach (var definition in references.SelectMany(r => Match(all, r)))
        {
            objects.Touch(definition);
        }
    }

    public static string FieldKey(ObjectDefinition definition, string reference)
        => definition.Fields.Any(f => f.Key == reference)
            ? reference
            : definition.Fields.FirstOrDefault(f => string.Equals(f.Label, reference.Trim(), StringComparison.OrdinalIgnoreCase))?.Key ?? reference;

    public static Dictionary<string, JsonElement> Values(ObjectDefinition definition, Dictionary<string, JsonElement>? values)
    {
        var result = new Dictionary<string, JsonElement>(StringComparer.Ordinal);
        foreach (var (reference, value) in values ?? [])
        {
            result[FieldKey(definition, reference)] = value;
        }

        return result;
    }

    // 标识是唯一的，名称可以重复。
    private static List<ObjectDefinition> Match(IReadOnlyList<ObjectDefinition> all, string text)
        => all.FirstOrDefault(d => d.Key == text) is { } exact
            ? [exact]
            : [.. all.Where(d => string.Equals(d.Name, text, StringComparison.OrdinalIgnoreCase))];
}

/// <summary>
/// 业务对象的动作都可能碰到限制访问的对象，参数记进运行过程之前先登记。
/// </summary>
internal abstract class ObjectAction<TInput, TOutput>(ObjectRefs refs) : PlatformAction<TInput, TOutput>, IRestrictableAction
    where TInput : class
{
    protected ObjectRefs Refs => refs;

    public sealed override string ModuleKey => ObjectsModule.ModuleKey;

    public Task TouchAsync(JsonElement input, CancellationToken cancellationToken) => refs.TouchAsync(input, cancellationToken);
}

public sealed class ListObjectTypesInput
{
    [Explained("params.objectOnly")]
    public string? Object { get; init; }
}

/// <param name="Restricted">限制访问的对象，这里只给标识；要看定义就用 object 参数单独查。</param>
public sealed record ListObjectTypesResult(IReadOnlyList<ObjectDefinitionDto> Types, IReadOnlyList<string> Restricted);

internal sealed class ListObjectTypesAction(IRequestDispatcher dispatcher, ObjectCatalog objects, ObjectRefs refs) : ObjectAction<ListObjectTypesInput, ListObjectTypesResult>(refs)
{
    public override string Key => "objects.list_types";

    public override string Title => L("titles.objectsDescribe");

    public override string Description => L("hints.objectsDescribe");

    public override string RequiredFeature => ObjectFeatures.View;

    public override bool IsMutation => false;

    protected override async Task<ListObjectTypesResult> ExecuteAsync(ListObjectTypesInput input, ActionContext context, CancellationToken cancellationToken)
    {
        // 总表不带出限制访问的对象，否则看过一次总表的运行就只有能看全部限制对象的人才能打开了。
        IReadOnlyList<ObjectDefinition> wanted = string.IsNullOrWhiteSpace(input.Object)
            ? await objects.VisibleAsync(cancellationToken).ConfigureAwait(false)
            : [await Refs.ResolveAsync(input.Object, cancellationToken).ConfigureAwait(false)];
        var hidden = string.IsNullOrWhiteSpace(input.Object) ? wanted.Where(d => d.Restricted).Select(d => d.Key).ToList() : [];
        var types = await dispatcher.SendAsync(
            new ListObjectDefinitionsQuery(WithCounts: true, Keys: [.. wanted.Select(d => d.Key).Except(hidden)]),
            cancellationToken).ConfigureAwait(false);
        return new ListObjectTypesResult(types, hidden);
    }
}

public sealed class SearchObjectRecordsInput
{
    [Explained("params.object")]
    public required string Object { get; init; }

    [Explained("params.recordSearch")]
    public string? Search { get; init; }

    [Explained("params.recordFilters")]
    public IReadOnlyList<ObjectRecordFilter>? Filters { get; init; }

    [Explained("params.recordSort")]
    public string? SortBy { get; init; }

    [Explained("params.descending")]
    public bool Descending { get; init; } = true;

    [Explained("params.page")]
    public int Page { get; init; } = 1;

    [Explained("params.pageSize")]
    public int PageSize { get; init; } = 20;
}

internal sealed class SearchObjectRecordsAction(IRequestDispatcher dispatcher, ObjectRefs refs) : ObjectAction<SearchObjectRecordsInput, PagedResult<ObjectRecordDto>>(refs)
{
    public override string Key => "objects.search_records";

    public override string Title => L("titles.objectsQuery");

    public override string Description => L("hints.objectsQuery");

    public override string RequiredFeature => ObjectFeatures.View;

    public override bool IsMutation => false;

    protected override async Task<PagedResult<ObjectRecordDto>> ExecuteAsync(SearchObjectRecordsInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var definition = await Refs.ResolveAsync(input.Object, cancellationToken).ConfigureAwait(false);
        return await dispatcher.SendAsync(
            new SearchObjectRecordsQuery(definition.Key, new QueryObjectRecordsRequest
            {
                Search = input.Search,
                Filters = [.. (input.Filters ?? []).Select(f => f with { Field = ObjectRefs.FieldKey(definition, f.Field) })],
                SortBy = input.SortBy is { } sort ? ObjectRefs.FieldKey(definition, sort) : null,
                Descending = input.Descending,
                Page = input.Page,
                PageSize = Math.Clamp(input.PageSize, 1, 100),
            }),
            cancellationToken).ConfigureAwait(false);
    }
}

public sealed class GetObjectRecordInput
{
    [Explained("params.objectName")]
    public required string Object { get; init; }

    [Explained("params.recordId")]
    public required Guid RecordId { get; init; }
}

internal sealed class GetObjectRecordAction(IRequestDispatcher dispatcher, ObjectRefs refs) : ObjectAction<GetObjectRecordInput, ObjectRecordDto>(refs)
{
    public override string Key => "objects.get_record";

    public override string Title => L("titles.objectsGet");

    public override string Description => L("hints.objectsGet");

    public override string RequiredFeature => ObjectFeatures.View;

    public override bool IsMutation => false;

    protected override async Task<ObjectRecordDto> ExecuteAsync(GetObjectRecordInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var definition = await Refs.ResolveAsync(input.Object, cancellationToken).ConfigureAwait(false);
        return await dispatcher.SendAsync(new GetObjectRecordQuery(definition.Key, input.RecordId), cancellationToken).ConfigureAwait(false);
    }
}

public sealed class FindObjectLinksInput
{
    [Explained("params.linkTarget")]
    public required string Target { get; init; }

    [Explained("params.linkSearch")]
    public string? Search { get; init; }
}

internal sealed class FindObjectLinksAction(IRequestDispatcher dispatcher, ObjectRefs refs) : ObjectAction<FindObjectLinksInput, IReadOnlyList<ObjectLinkOptionDto>>(refs)
{
    public override string Key => "objects.find_links";

    public override string Title => L("titles.objectsTargets");

    public override string Description => L("hints.objectsTargets");

    public override string RequiredFeature => ObjectFeatures.View;

    public override bool IsMutation => false;

    protected override Task<IReadOnlyList<ObjectLinkOptionDto>> ExecuteAsync(FindObjectLinksInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new SearchObjectLinksQuery(input.Target, input.Search), cancellationToken);
}

public sealed class CreateObjectRecordInput
{
    [Explained("params.objectName")]
    public required string Object { get; init; }

    [Explained("params.recordTitle")]
    public string? Title { get; init; }

    [Explained("params.recordValues")]
    public Dictionary<string, JsonElement>? Values { get; init; }
}

internal sealed class CreateObjectRecordAction(IRequestDispatcher dispatcher, ObjectRefs refs) : ObjectAction<CreateObjectRecordInput, ObjectRecordDto>(refs)
{
    public override string Key => "objects.create_record";

    public override string Title => L("titles.objectsCreate");

    public override string Description => L("hints.objectsCreate");

    public override string RequiredFeature => ObjectFeatures.Manage;

    protected override async Task<ObjectRecordDto> ExecuteAsync(CreateObjectRecordInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var definition = await Refs.ResolveAsync(input.Object, cancellationToken).ConfigureAwait(false);
        return await dispatcher.SendAsync(
            new CreateObjectRecordCommand(definition.Key, new SaveObjectRecordRequest { Title = input.Title ?? string.Empty, Values = ObjectRefs.Values(definition, input.Values) }),
            cancellationToken).ConfigureAwait(false);
    }
}

public sealed class UpdateObjectRecordInput
{
    [Explained("params.objectName")]
    public required string Object { get; init; }

    [Explained("params.recordId")]
    public required Guid RecordId { get; init; }

    [Explained("params.recordTitleKeep")]
    public string? Title { get; init; }

    [Explained("params.recordValuesKeep")]
    public Dictionary<string, JsonElement>? Values { get; init; }
}

internal sealed class UpdateObjectRecordAction(IRequestDispatcher dispatcher, ObjectRefs refs) : ObjectAction<UpdateObjectRecordInput, ObjectRecordDto>(refs)
{
    public override string Key => "objects.update_record";

    public override string Title => L("titles.objectsUpdate");

    public override string Description => L("hints.objectsUpdate");

    public override string RequiredFeature => ObjectFeatures.Manage;

    protected override async Task<ObjectRecordDto> ExecuteAsync(UpdateObjectRecordInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var definition = await Refs.ResolveAsync(input.Object, cancellationToken).ConfigureAwait(false);
        var current = await dispatcher.SendAsync(new GetObjectRecordQuery(definition.Key, input.RecordId), cancellationToken).ConfigureAwait(false);
        var values = new Dictionary<string, JsonElement>(current.Values, StringComparer.Ordinal);
        foreach (var (key, value) in ObjectRefs.Values(definition, input.Values))
        {
            values[key] = value;
        }

        return await dispatcher.SendAsync(
            new UpdateObjectRecordCommand(definition.Key, current.Id, new SaveObjectRecordRequest
            {
                Title = input.Title ?? current.Title,
                Values = values,
                ExpectedUpdatedAt = current.UpdatedAt,
            }),
            cancellationToken).ConfigureAwait(false);
    }
}

public sealed class DeleteObjectRecordInput
{
    [Explained("params.objectName")]
    public required string Object { get; init; }

    [Explained("params.recordId")]
    public required Guid RecordId { get; init; }
}

internal sealed class DeleteObjectRecordAction(IRequestDispatcher dispatcher, ObjectRefs refs) : ObjectAction<DeleteObjectRecordInput, Unit>(refs)
{
    public override string Key => "objects.delete_record";

    public override string Title => L("titles.objectsDelete");

    public override string Description => L("hints.objectsDelete");

    public override string RequiredFeature => ObjectFeatures.Manage;

    public override ApprovalPolicy ApprovalPolicy => ApprovalPolicy.RequiredForAgents;

    protected override async Task<Unit> ExecuteAsync(DeleteObjectRecordInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var definition = await Refs.ResolveAsync(input.Object, cancellationToken).ConfigureAwait(false);
        return await dispatcher.SendAsync(new DeleteObjectRecordCommand(definition.Key, input.RecordId), cancellationToken).ConfigureAwait(false);
    }
}

public sealed class DefineObjectField
{
    [Explained("params.fieldKey")]
    public required string Key { get; init; }

    [Explained("params.fieldLabel")]
    public required string Label { get; init; }

    [Explained("params.fieldType")]
    public CustomFieldType? Type { get; init; }

    [Explained("params.fieldOptions")]
    public IReadOnlyList<string>? Options { get; init; }

    [Explained("params.fieldRequired")]
    public bool? Required { get; init; }

    [Explained("params.fieldHint")]
    public string? Description { get; init; }

    [Explained("params.fieldLink")]
    public string? LinkTarget { get; init; }

    [Explained("params.fieldInList")]
    public bool? ShowInList { get; init; }
}

public sealed class DefineObjectInput
{
    [Explained("params.objectKey")]
    public required string Key { get; init; }

    [Explained("params.objectLabel")]
    public string? Name { get; init; }

    [Explained("params.objectPurpose")]
    public string? Description { get; init; }

    [Explained("params.titleLabel")]
    public string? TitleLabel { get; init; }

    [Explained("params.numberPrefix")]
    public string? NumberPrefix { get; init; }

    [Explained("params.objectFields")]
    public IReadOnlyList<DefineObjectField>? Fields { get; init; }
}

internal sealed class DefineObjectAction(IRequestDispatcher dispatcher, ObjectRefs refs) : ObjectAction<DefineObjectInput, ObjectDefinitionDto>(refs)
{
    public override string Key => "objects.define";

    public override string Title => L("titles.objectsDefine");

    public override string Description => L("hints.objectsDefine");

    public override string RequiredFeature => ObjectFeatures.Configure;

    public override ApprovalPolicy ApprovalPolicy => ApprovalPolicy.RequiredForAgents;

    protected override async Task<ObjectDefinitionDto> ExecuteAsync(DefineObjectInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var current = (await dispatcher.SendAsync(new ListObjectDefinitionsQuery(Keys: [input.Key.Trim()]), cancellationToken).ConfigureAwait(false)).FirstOrDefault();
        var fields = current?.Fields.Select(f => new SaveObjectFieldItem
        {
            Key = f.Key,
            Label = f.Label,
            Type = f.Type,
            Options = f.Options,
            Required = f.Required,
            Description = f.Description,
            LinkTarget = f.LinkTarget,
            ShowInList = f.ShowInList,
        }).ToList() ?? [];
        foreach (var field in input.Fields ?? [])
        {
            var index = fields.FindIndex(f => f.Key == field.Key);
            var existing = index >= 0 ? fields[index] : null;
            var item = new SaveObjectFieldItem
            {
                Key = field.Key,
                Label = field.Label,
                Type = field.Type ?? existing?.Type ?? CustomFieldType.Text,
                Options = field.Options ?? existing?.Options ?? [],
                Required = field.Required ?? existing?.Required ?? false,
                Description = field.Description ?? existing?.Description ?? string.Empty,
                LinkTarget = field.LinkTarget ?? existing?.LinkTarget,
                ShowInList = field.ShowInList ?? existing?.ShowInList ?? true,
            };
            if (existing is null)
            {
                fields.Add(item);
                continue;
            }

            // 去掉选项会清掉记录里的值，和删除字段一样留给人在界面上做。
            var dropped = existing.Options.Where(o => !item.Options.Contains(o, StringComparer.OrdinalIgnoreCase)).ToList();
            if (dropped.Count > 0)
            {
                throw new ConflictException("object.option_removal", L("objects.optionsRemoved", ("field", field.Label), ("options", Listed(dropped))));
            }

            fields[index] = item;
        }

        var request = new SaveObjectDefinitionRequest
        {
            Key = input.Key.Trim(),
            Name = input.Name ?? current?.Name ?? string.Empty,
            Description = input.Description ?? current?.Description ?? string.Empty,
            Icon = current?.Icon ?? string.Empty,
            TitleLabel = input.TitleLabel ?? current?.TitleLabel ?? L("fields.name"),
            NumberPrefix = input.NumberPrefix ?? current?.NumberPrefix ?? string.Empty,
            Fields = fields,
            ExpectedUpdatedAt = current?.UpdatedAt,
        };
        return current is null
            ? await dispatcher.SendAsync(new CreateObjectDefinitionCommand(request), cancellationToken).ConfigureAwait(false)
            : await dispatcher.SendAsync(new UpdateObjectDefinitionCommand(current.Id, request), cancellationToken).ConfigureAwait(false);
    }
}
