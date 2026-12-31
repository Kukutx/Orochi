using System.Text.Json;
using AiNative.Application.Abstractions;
using AiNative.Application.Actions;
using AiNative.Application.Common;
using AiNative.Contracts.Crm;
using AiNative.Domain.Crm;

namespace AiNative.Application.Crm.Actions;

public sealed class SearchCrmInput
{
    [Explained("params.crmSearch")]
    public required string Query { get; init; }

    [Explained("params.crmSearchLimit")]
    public int Limit { get; init; } = 10;
}

public sealed record CrmSearchResult(IReadOnlyList<CrmCompanyDto> Companies, IReadOnlyList<CrmContactDto> Contacts, IReadOnlyList<CrmDealDto> Deals);

internal sealed class SearchCrmAction(IRequestDispatcher dispatcher) : PlatformAction<SearchCrmInput, CrmSearchResult>
{
    public override string Key => "crm.search";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Title => L("titles.crmSearchCompanies");

    public override string Description => L("hints.crmSearch");

    public override string RequiredFeature => CrmFeatures.View;

    public override bool IsMutation => false;

    protected override async Task<CrmSearchResult> ExecuteAsync(SearchCrmInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var limit = Math.Clamp(input.Limit, 1, 50);
        var companies = await dispatcher.SendAsync(new ListCrmCompaniesQuery(input.Query, PageSize: limit), cancellationToken).ConfigureAwait(false);
        var contacts = await dispatcher.SendAsync(new ListCrmContactsQuery(input.Query, PageSize: limit), cancellationToken).ConfigureAwait(false);
        var deals = await dispatcher.SendAsync(new ListCrmDealsQuery(input.Query, PageSize: limit), cancellationToken).ConfigureAwait(false);
        return new CrmSearchResult(companies.Items, contacts.Items, deals.Items);
    }
}

public sealed class GetCrmCompanyInput
{
    [Explained("params.companyId")]
    public required Guid CompanyId { get; init; }
}

internal sealed class GetCrmCompanyAction(IRequestDispatcher dispatcher) : PlatformAction<GetCrmCompanyInput, CrmCompanyDetailDto>
{
    public override string Key => "crm.get_company";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Title => L("titles.crmGetCompany");

    public override string Description => L("hints.crmGetCompany");

    public override string RequiredFeature => CrmFeatures.View;

    public override bool IsMutation => false;

    protected override Task<CrmCompanyDetailDto> ExecuteAsync(GetCrmCompanyInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new GetCrmCompanyQuery(input.CompanyId), cancellationToken);
}

public sealed class GetCrmContactInput
{
    [Explained("params.contactId")]
    public required Guid ContactId { get; init; }
}

internal sealed class GetCrmContactAction(IRequestDispatcher dispatcher) : PlatformAction<GetCrmContactInput, CrmContactDetailDto>
{
    public override string Key => "crm.get_contact";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Title => L("titles.crmGetContact");

    public override string Description => L("hints.crmGetContact");

    public override string RequiredFeature => CrmFeatures.View;

    public override bool IsMutation => false;

    protected override Task<CrmContactDetailDto> ExecuteAsync(GetCrmContactInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new GetCrmContactQuery(input.ContactId), cancellationToken);
}

public sealed class GetCrmDealInput
{
    [Explained("params.dealId")]
    public required Guid DealId { get; init; }
}

internal sealed class GetCrmDealAction(IRequestDispatcher dispatcher) : PlatformAction<GetCrmDealInput, CrmDealDetailDto>
{
    public override string Key => "crm.get_deal";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Title => L("titles.crmGetDeal");

    public override string Description => L("hints.crmGetDeal");

    public override string RequiredFeature => CrmFeatures.View;

    public override bool IsMutation => false;

    protected override Task<CrmDealDetailDto> ExecuteAsync(GetCrmDealInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new GetCrmDealQuery(input.DealId), cancellationToken);
}

public sealed class ListCrmDealsInput
{
    [Explained("params.dealStatus")]
    public CrmDealStatus? Status { get; init; }

    [Explained("params.dealStage")]
    public string? StageName { get; init; }

    [Explained("params.dealsOfCompany")]
    public Guid? CompanyId { get; init; }

    [Explained("params.dealsOfOwner")]
    public Guid? OwnerUserId { get; init; }

    [Explained("params.dealSearch")]
    public string? Search { get; init; }

    [Explained("params.limit20")]
    public int Limit { get; init; } = 20;
}

internal sealed class ListCrmDealsAction(IRequestDispatcher dispatcher) : PlatformAction<ListCrmDealsInput, IReadOnlyList<CrmDealDto>>
{
    public override string Key => "crm.list_deals";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Title => L("titles.crmListDeals");

    public override string Description => L("hints.crmListDeals");

    public override string RequiredFeature => CrmFeatures.View;

    public override bool IsMutation => false;

    protected override async Task<IReadOnlyList<CrmDealDto>> ExecuteAsync(ListCrmDealsInput input, ActionContext context, CancellationToken cancellationToken)
    {
        Guid? stageId = string.IsNullOrWhiteSpace(input.StageName)
            ? null
            : (await CrmStageNames.ResolveAsync(dispatcher, input.StageName, "stageName", cancellationToken).ConfigureAwait(false)).Id;
        var result = await dispatcher.SendAsync(
            new ListCrmDealsQuery(input.Search, stageId, input.Status, input.CompanyId, null, input.OwnerUserId, 1, Math.Clamp(input.Limit, 1, 100)),
            cancellationToken).ConfigureAwait(false);
        return result.Items;
    }
}

public sealed class GetCrmPipelineInput
{
    [Explained("params.pipelineOwner")]
    public Guid? OwnerUserId { get; init; }
}

public sealed record CrmPipelineStageSummary(string Name, CrmStageKind Kind, int Probability, int DealCount, IReadOnlyList<CrmAmountDto> Totals);

public sealed record CrmPipelineSummary(
    IReadOnlyList<CrmPipelineStageSummary> Stages,
    IReadOnlyList<CrmAmountDto> OpenTotals,
    IReadOnlyList<CrmAmountDto> WeightedTotals,
    IReadOnlyList<CrmAmountDto> WonThisMonth,
    string Note);

internal sealed class GetCrmPipelineAction(IRequestDispatcher dispatcher) : PlatformAction<GetCrmPipelineInput, CrmPipelineSummary>
{
    public override string Key => "crm.get_pipeline";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Title => L("titles.crmPipeline");

    public override string Description => L("hints.crmPipeline");

    public override string RequiredFeature => CrmFeatures.View;

    public override bool IsMutation => false;

    protected override async Task<CrmPipelineSummary> ExecuteAsync(GetCrmPipelineInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var pipeline = await dispatcher.SendAsync(new GetCrmPipelineQuery(input.OwnerUserId), cancellationToken).ConfigureAwait(false);
        return new CrmPipelineSummary(
            [.. pipeline.Stages.Select(s => new CrmPipelineStageSummary(s.Stage.Name, s.Stage.Kind, s.Stage.Probability, s.DealCount, s.Totals))],
            pipeline.OpenTotals,
            pipeline.WeightedTotals,
            pipeline.WonThisMonth,
            L("crm.pipelineNote", ("days", pipeline.ClosedWindowDays)));
    }
}

public sealed class ListCrmFieldsInput
{
    [Explained("params.fieldsOf")]
    public CrmRecordType? RecordType { get; init; }
}

internal sealed class ListCrmFieldsAction(IRequestDispatcher dispatcher) : PlatformAction<ListCrmFieldsInput, IReadOnlyList<CrmFieldDto>>
{
    public override string Key => "crm.list_fields";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Title => L("titles.crmListFields");

    public override string Description =>
        L("hints.crmListFields1") +
        L("hints.crmListFields2");

    public override string RequiredFeature => CrmFeatures.View;

    public override bool IsMutation => false;

    protected override Task<IReadOnlyList<CrmFieldDto>> ExecuteAsync(ListCrmFieldsInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new ListCrmFieldsQuery(input.RecordType), cancellationToken);
}

public sealed class CreateCrmCompanyInput
{
    [Explained("params.companyName")]
    public required string Name { get; init; }

    [Explained("params.industry")]
    public string Industry { get; init; } = string.Empty;

    [Explained("params.website")]
    public string Website { get; init; } = string.Empty;

    [Explained("params.phone")]
    public string Phone { get; init; } = string.Empty;

    [Explained("params.address")]
    public string Address { get; init; } = string.Empty;

    [Explained("params.about")]
    public string Description { get; init; } = string.Empty;

    [Explained("params.companyTags")]
    public List<string> Tags { get; init; } = [];

    [Explained("params.owner")]
    public Guid? OwnerUserId { get; init; }

    [Explained("params.customFields")]
    public Dictionary<string, JsonElement>? CustomFields { get; init; }
}

internal sealed class CreateCrmCompanyAction(IRequestDispatcher dispatcher) : PlatformAction<CreateCrmCompanyInput, CrmCompanyDto>
{
    public override string Key => "crm.create_company";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Title => L("titles.crmCreateCompany");

    public override string Description => L("hints.crmCreateCompany");

    public override string RequiredFeature => CrmFeatures.Manage;

    protected override Task<CrmCompanyDto> ExecuteAsync(CreateCrmCompanyInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new CreateCrmCompanyCommand(new SaveCrmCompanyRequest
        {
            Name = input.Name,
            Industry = input.Industry,
            Website = input.Website,
            Phone = input.Phone,
            Address = input.Address,
            Description = input.Description,
            Tags = input.Tags,
            OwnerUserId = input.OwnerUserId,
            CustomFields = input.CustomFields,
        }), cancellationToken);
}

public sealed class UpdateCrmCompanyInput
{
    [Explained("params.companyId")]
    public required Guid CompanyId { get; init; }

    [Explained("params.newNameKeep")]
    public string? Name { get; init; }

    [Explained("params.industryKeep")]
    public string? Industry { get; init; }

    [Explained("params.websiteKeep")]
    public string? Website { get; init; }

    [Explained("params.phoneKeep")]
    public string? Phone { get; init; }

    [Explained("params.addressKeep")]
    public string? Address { get; init; }

    [Explained("params.aboutKeep")]
    public string? Description { get; init; }

    [Explained("params.tagsKeep")]
    public List<string>? Tags { get; init; }

    [Explained("params.ownerKeep")]
    public Guid? OwnerUserId { get; init; }

    [Explained("params.customFieldsKeep")]
    public Dictionary<string, JsonElement>? CustomFields { get; init; }
}

internal sealed class UpdateCrmCompanyAction(IRequestDispatcher dispatcher) : PlatformAction<UpdateCrmCompanyInput, CrmCompanyDto>
{
    public override string Key => "crm.update_company";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Title => L("titles.crmUpdateCompany");

    public override string Description => L("hints.crmUpdateCompany");

    public override string RequiredFeature => CrmFeatures.Manage;

    protected override async Task<CrmCompanyDto> ExecuteAsync(UpdateCrmCompanyInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var current = (await dispatcher.SendAsync(new GetCrmCompanyQuery(input.CompanyId), cancellationToken).ConfigureAwait(false)).Company;
        return await dispatcher.SendAsync(new UpdateCrmCompanyCommand(current.Id, new SaveCrmCompanyRequest
        {
            Name = input.Name ?? current.Name,
            Industry = input.Industry ?? current.Industry,
            Website = input.Website ?? current.Website,
            Phone = input.Phone ?? current.Phone,
            Address = input.Address ?? current.Address,
            Description = input.Description ?? current.Description,
            Tags = input.Tags ?? current.Tags,
            OwnerUserId = input.OwnerUserId ?? current.Owner?.Id,
            CustomFields = CrmCustomFieldInput.Merge(current.CustomFields, input.CustomFields),
            ExpectedUpdatedAt = current.UpdatedAt,
        }), cancellationToken).ConfigureAwait(false);
    }
}

public sealed class CreateCrmContactInput
{
    [Explained("params.contactName")]
    public required string Name { get; init; }

    [Explained("params.contactCompany")]
    public Guid? CompanyId { get; init; }

    [Explained("params.jobTitle")]
    public string Title { get; init; } = string.Empty;

    [Explained("params.email")]
    public string Email { get; init; } = string.Empty;

    [Explained("params.phone")]
    public string Phone { get; init; } = string.Empty;

    [Explained("params.contactNote")]
    public string Description { get; init; } = string.Empty;

    [Explained("params.tags")]
    public List<string> Tags { get; init; } = [];

    [Explained("params.owner")]
    public Guid? OwnerUserId { get; init; }

    [Explained("params.customFields")]
    public Dictionary<string, JsonElement>? CustomFields { get; init; }
}

internal sealed class CreateCrmContactAction(IRequestDispatcher dispatcher) : PlatformAction<CreateCrmContactInput, CrmContactDto>
{
    public override string Key => "crm.create_contact";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Title => L("titles.crmCreateContact");

    public override string Description => L("hints.crmCreateContact");

    public override string RequiredFeature => CrmFeatures.Manage;

    protected override Task<CrmContactDto> ExecuteAsync(CreateCrmContactInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new CreateCrmContactCommand(new SaveCrmContactRequest
        {
            Name = input.Name,
            CompanyId = input.CompanyId,
            Title = input.Title,
            Email = input.Email,
            Phone = input.Phone,
            Description = input.Description,
            Tags = input.Tags,
            OwnerUserId = input.OwnerUserId,
            CustomFields = input.CustomFields,
        }), cancellationToken);
}

public sealed class UpdateCrmContactInput
{
    [Explained("params.contactId")]
    public required Guid ContactId { get; init; }

    [Explained("params.contactNameKeep")]
    public string? Name { get; init; }

    [Explained("params.contactCompanyKeep")]
    public Guid? CompanyId { get; init; }

    [Explained("params.jobTitleKeep")]
    public string? Title { get; init; }

    [Explained("params.emailKeep")]
    public string? Email { get; init; }

    [Explained("params.phoneKeep")]
    public string? Phone { get; init; }

    [Explained("params.contactNoteKeep")]
    public string? Description { get; init; }

    [Explained("params.tagsKeep")]
    public List<string>? Tags { get; init; }

    [Explained("params.ownerKeep")]
    public Guid? OwnerUserId { get; init; }

    [Explained("params.customFieldsKeep")]
    public Dictionary<string, JsonElement>? CustomFields { get; init; }
}

internal sealed class UpdateCrmContactAction(IRequestDispatcher dispatcher) : PlatformAction<UpdateCrmContactInput, CrmContactDto>
{
    public override string Key => "crm.update_contact";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Title => L("titles.crmUpdateContact");

    public override string Description => L("hints.crmUpdateContact");

    public override string RequiredFeature => CrmFeatures.Manage;

    protected override async Task<CrmContactDto> ExecuteAsync(UpdateCrmContactInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var current = (await dispatcher.SendAsync(new GetCrmContactQuery(input.ContactId), cancellationToken).ConfigureAwait(false)).Contact;
        return await dispatcher.SendAsync(new UpdateCrmContactCommand(current.Id, new SaveCrmContactRequest
        {
            Name = input.Name ?? current.Name,
            CompanyId = input.CompanyId ?? current.CompanyId,
            Title = input.Title ?? current.Title,
            Email = input.Email ?? current.Email,
            Phone = input.Phone ?? current.Phone,
            Description = input.Description ?? current.Description,
            Tags = input.Tags ?? current.Tags,
            OwnerUserId = input.OwnerUserId ?? current.Owner?.Id,
            CustomFields = CrmCustomFieldInput.Merge(current.CustomFields, input.CustomFields),
            ExpectedUpdatedAt = current.UpdatedAt,
        }), cancellationToken).ConfigureAwait(false);
    }
}

public sealed class CreateCrmDealInput
{
    [Explained("params.dealTitle")]
    public required string Title { get; init; }

    [Explained("params.companyId")]
    public Guid? CompanyId { get; init; }

    [Explained("params.dealContact")]
    public Guid? ContactId { get; init; }

    [Explained("params.dealStageNew")]
    public string? StageName { get; init; }

    [Explained("params.dealAmount")]
    public decimal? Amount { get; init; }

    [Explained("params.dealCurrency")]
    public string? Currency { get; init; }

    [Explained("params.closeDate")]
    public DateOnly? ExpectedCloseDate { get; init; }

    [Explained("params.dealDescription")]
    public string Description { get; init; } = string.Empty;

    [Explained("params.owner")]
    public Guid? OwnerUserId { get; init; }

    [Explained("params.customFields")]
    public Dictionary<string, JsonElement>? CustomFields { get; init; }
}

internal sealed class CreateCrmDealAction(IRequestDispatcher dispatcher) : PlatformAction<CreateCrmDealInput, CrmDealDto>
{
    public override string Key => "crm.create_deal";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Title => L("titles.crmCreateDeal");

    public override string Description => L("hints.crmCreateDeal");

    public override string RequiredFeature => CrmFeatures.Manage;

    protected override async Task<CrmDealDto> ExecuteAsync(CreateCrmDealInput input, ActionContext context, CancellationToken cancellationToken)
    {
        Guid? stageId = string.IsNullOrWhiteSpace(input.StageName)
            ? null
            : (await CrmStageNames.ResolveAsync(dispatcher, input.StageName, "stageName", cancellationToken).ConfigureAwait(false)).Id;
        return await dispatcher.SendAsync(new CreateCrmDealCommand(new SaveCrmDealRequest
        {
            Title = input.Title,
            CompanyId = input.CompanyId,
            ContactId = input.ContactId,
            StageId = stageId,
            Amount = input.Amount,
            Currency = input.Currency,
            ExpectedCloseDate = input.ExpectedCloseDate,
            Description = input.Description,
            OwnerUserId = input.OwnerUserId,
            CustomFields = input.CustomFields,
        }), cancellationToken).ConfigureAwait(false);
    }
}

public sealed class UpdateCrmDealInput
{
    [Explained("params.dealId")]
    public required Guid DealId { get; init; }

    [Explained("params.newNameKeep")]
    public string? Title { get; init; }

    [Explained("params.dealCompanyKeep")]
    public Guid? CompanyId { get; init; }

    [Explained("params.dealContactKeep")]
    public Guid? ContactId { get; init; }

    [Explained("params.dealAmountKeep")]
    public decimal? Amount { get; init; }

    [Explained("params.dealCurrencyKeep")]
    public string? Currency { get; init; }

    [Explained("params.closeDateKeep")]
    public DateOnly? ExpectedCloseDate { get; init; }

    [Explained("params.descriptionKeep")]
    public string? Description { get; init; }

    [Explained("params.ownerKeep")]
    public Guid? OwnerUserId { get; init; }

    [Explained("params.customFieldsKeep")]
    public Dictionary<string, JsonElement>? CustomFields { get; init; }
}

internal sealed class UpdateCrmDealAction(IRequestDispatcher dispatcher) : PlatformAction<UpdateCrmDealInput, CrmDealDto>
{
    public override string Key => "crm.update_deal";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Title => L("titles.crmUpdateDeal");

    public override string Description => L("hints.crmUpdateDeal");

    public override string RequiredFeature => CrmFeatures.Manage;

    protected override async Task<CrmDealDto> ExecuteAsync(UpdateCrmDealInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var current = (await dispatcher.SendAsync(new GetCrmDealQuery(input.DealId), cancellationToken).ConfigureAwait(false)).Deal;
        return await dispatcher.SendAsync(new UpdateCrmDealCommand(current.Id, new SaveCrmDealRequest
        {
            Title = input.Title ?? current.Title,
            CompanyId = input.CompanyId ?? current.CompanyId,
            ContactId = input.ContactId ?? current.ContactId,
            Amount = input.Amount ?? current.Amount,
            Currency = input.Currency ?? current.Currency,
            ExpectedCloseDate = input.ExpectedCloseDate ?? current.ExpectedCloseDate,
            Description = input.Description ?? current.Description,
            OwnerUserId = input.OwnerUserId ?? current.Owner?.Id,
            CustomFields = CrmCustomFieldInput.Merge(current.CustomFields, input.CustomFields),
            ExpectedUpdatedAt = current.UpdatedAt,
        }), cancellationToken).ConfigureAwait(false);
    }
}

public sealed class MoveCrmDealInput
{
    [Explained("params.dealId")]
    public required Guid DealId { get; init; }

    [Explained("params.targetStage")]
    public required string StageName { get; init; }

    [Explained("params.moveNote")]
    public string? Note { get; init; }
}

internal sealed class MoveCrmDealAction(IRequestDispatcher dispatcher) : PlatformAction<MoveCrmDealInput, CrmDealDto>
{
    public override string Key => "crm.move_deal";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Title => L("titles.crmMoveDeal");

    public override string Description => L("hints.crmMoveDeal");

    public override string RequiredFeature => CrmFeatures.Manage;

    protected override async Task<CrmDealDto> ExecuteAsync(MoveCrmDealInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var stage = await CrmStageNames.ResolveAsync(dispatcher, input.StageName, "stageName", cancellationToken).ConfigureAwait(false);
        return await dispatcher.SendAsync(new MoveCrmDealCommand(input.DealId, stage.Id, input.Note, context.RunId), cancellationToken).ConfigureAwait(false);
    }
}

public sealed class LogCrmActivityInput
{
    [Explained("params.activityKind")]
    public required CrmActivityKind Kind { get; init; }

    [Explained("params.activityContent")]
    public required string Content { get; init; }

    [Explained("params.occurredAt")]
    public DateTimeOffset? OccurredAt { get; init; }

    [Explained("params.activityCompany")]
    public Guid? CompanyId { get; init; }

    [Explained("params.activityContact")]
    public Guid? ContactId { get; init; }

    [Explained("params.activityDeal")]
    public Guid? DealId { get; init; }
}

internal sealed class LogCrmActivityAction(IRequestDispatcher dispatcher) : PlatformAction<LogCrmActivityInput, CrmActivityDto>
{
    public override string Key => "crm.log_activity";

    public override string ModuleKey => CrmModule.ModuleKey;

    public override string Title => L("titles.crmLogActivity");

    public override string Description => L("hints.crmLogActivity");

    public override string RequiredFeature => CrmFeatures.Manage;

    protected override Task<CrmActivityDto> ExecuteAsync(LogCrmActivityInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new LogCrmActivityCommand(new LogCrmActivityRequest
        {
            Kind = input.Kind,
            Content = input.Content,
            OccurredAt = input.OccurredAt,
            CompanyId = input.CompanyId,
            ContactId = input.ContactId,
            DealId = input.DealId,
        }, context.RunId), cancellationToken);
}

internal static class CrmCustomFieldInput
{
    /// <summary>
    /// 修改类动作只传要改的自定义字段：在现有值上合并，null 表示清空；没传就不改。
    /// </summary>
    public static Dictionary<string, JsonElement>? Merge(IReadOnlyDictionary<string, JsonElement> current, Dictionary<string, JsonElement>? changes)
    {
        if (changes is null)
        {
            return null;
        }

        var merged = new Dictionary<string, JsonElement>(current, StringComparer.Ordinal);
        foreach (var (key, value) in changes)
        {
            if (value.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined)
            {
                merged.Remove(key);
            }
            else
            {
                merged[key] = value;
            }
        }

        return merged;
    }
}

/// <summary>
/// 让模型按名称指定阶段（不必先查 ID）。找不到时把可选阶段列在错误里，模型据此改正。
/// </summary>
internal static class CrmStageNames
{
    public static async Task<CrmStageDto> ResolveAsync(IRequestDispatcher dispatcher, string name, string field, CancellationToken cancellationToken)
    {
        var stages = await dispatcher.SendAsync(new ListCrmStagesQuery(), cancellationToken).ConfigureAwait(false);
        var wanted = name.Trim();
        return stages.FirstOrDefault(s => string.Equals(s.Name, wanted, StringComparison.OrdinalIgnoreCase))
               ?? throw new ValidationFailedException(new Dictionary<string, string[]>
               {
                   [field] = [L("crm.noStage", ("stage", wanted), ("stages", Listed(stages.Select(s => s.Name))))],
               });
    }
}
