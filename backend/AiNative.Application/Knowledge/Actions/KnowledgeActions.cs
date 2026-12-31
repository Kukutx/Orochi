using AiNative.Application.Abstractions;
using AiNative.Application.Access;
using AiNative.Application.Actions;
using AiNative.Application.Modules;
using AiNative.Contracts.Knowledge;

namespace AiNative.Application.Knowledge.Actions;

public sealed class SearchKnowledgeInput
{
    [Explained("params.knowledgeQuery")]
    public required string Query { get; init; }

    [Explained("params.limit6")]
    public int Limit { get; init; } = 6;
}

internal sealed class SearchKnowledgeAction(IRequestDispatcher dispatcher) : PlatformAction<SearchKnowledgeInput, IReadOnlyList<KnowledgeHitDto>>
{
    public override string Key => "knowledge.search";

    public override string ModuleKey => KnowledgeModule.ModuleKey;

    public override string Title => L("titles.knowledgeSearch");

    public override string Description => L("hints.knowledgeSearch");

    public override string RequiredFeature => Features.Knowledge.View;

    public override bool IsMutation => false;

    protected override Task<IReadOnlyList<KnowledgeHitDto>> ExecuteAsync(SearchKnowledgeInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new SearchKnowledgeQuery(input.Query, IncludeDocuments: true, IncludeMemories: false, Limit: Math.Clamp(input.Limit, 1, 20)), cancellationToken);
}

public sealed class GetKnowledgeDocumentInput
{
    [Explained("params.documentId")]
    public required Guid DocumentId { get; init; }
}

public sealed record KnowledgeDocumentContent(Guid Id, string Title, IReadOnlyList<string> Tags, string Content, bool Truncated);

internal sealed class GetKnowledgeDocumentAction(IRequestDispatcher dispatcher) : PlatformAction<GetKnowledgeDocumentInput, KnowledgeDocumentContent>
{
    private const int MaxChars = 20_000;

    public override string Key => "knowledge.get_document";

    public override string ModuleKey => KnowledgeModule.ModuleKey;

    public override string Title => L("titles.knowledgeRead");

    public override string Description => L("hints.knowledgeRead", ("max", MaxChars));

    public override string RequiredFeature => Features.Knowledge.View;

    public override bool IsMutation => false;

    protected override async Task<KnowledgeDocumentContent> ExecuteAsync(GetKnowledgeDocumentInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var detail = await dispatcher.SendAsync(new GetKnowledgeDocumentQuery(input.DocumentId), cancellationToken).ConfigureAwait(false);
        var truncated = detail.Content.Length > MaxChars;
        return new KnowledgeDocumentContent(
            detail.Document.Id,
            detail.Document.Title,
            detail.Document.Tags,
            truncated ? detail.Content[..MaxChars] : detail.Content,
            truncated);
    }
}

public sealed class CreateKnowledgeDocumentInput
{
    [Explained("params.documentTitle")]
    public required string Title { get; init; }

    [Explained("params.documentText")]
    public required string Content { get; init; }

    [Explained("params.documentTags")]
    public IReadOnlyList<string> Tags { get; init; } = [];
}

internal sealed class CreateKnowledgeDocumentAction(IRequestDispatcher dispatcher) : PlatformAction<CreateKnowledgeDocumentInput, KnowledgeDocumentDto>
{
    public override string Key => "knowledge.create_document";

    public override string ModuleKey => KnowledgeModule.ModuleKey;

    public override string Title => L("titles.knowledgeWrite");

    public override string Description => L("hints.knowledgeWrite");

    public override string RequiredFeature => Features.Knowledge.Manage;

    protected override Task<KnowledgeDocumentDto> ExecuteAsync(CreateKnowledgeDocumentInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new CreateKnowledgeDocumentCommand(new SaveKnowledgeDocumentRequest
        {
            Title = input.Title,
            Content = input.Content,
            Tags = input.Tags,
        }), cancellationToken);
}

public sealed class RetainMemoryInput
{
    [Explained("params.memory")]
    public required string Content { get; init; }

    [Explained("params.memoryShared")]
    public bool Shared { get; init; }

    [Explained("params.memoryTags")]
    public IReadOnlyList<string> Tags { get; init; } = [];
}

internal sealed class RetainMemoryAction(IRequestDispatcher dispatcher) : PlatformAction<RetainMemoryInput, MemoryDto>
{
    public override string Key => "memory.retain";

    public override string ModuleKey => KnowledgeModule.ModuleKey;

    public override string Title => L("titles.memoryRetain");

    public override string Description => L("hints.memoryRetain");

    public override string RequiredFeature => Features.Memory.Use;

    protected override Task<MemoryDto> ExecuteAsync(RetainMemoryInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new RetainMemoryCommand(input.Content, input.Shared, input.Tags, context.RunId, context.WorkItemId), cancellationToken);
}

public sealed class RecallMemoryInput
{
    [Explained("params.memoryQuery")]
    public required string Query { get; init; }

    [Explained("params.limit8")]
    public int Limit { get; init; } = 8;
}

internal sealed class RecallMemoryAction(IRequestDispatcher dispatcher) : PlatformAction<RecallMemoryInput, IReadOnlyList<KnowledgeHitDto>>
{
    public override string Key => "memory.recall";

    public override string ModuleKey => KnowledgeModule.ModuleKey;

    public override string Title => L("titles.memoryRecall");

    public override string Description => L("hints.memoryRecall");

    public override string RequiredFeature => Features.Memory.Use;

    public override bool IsMutation => false;

    protected override Task<IReadOnlyList<KnowledgeHitDto>> ExecuteAsync(RecallMemoryInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new RecallMemoriesQuery(input.Query, Math.Clamp(input.Limit, 1, 20)), cancellationToken);
}

public sealed class ForgetMemoryInput
{
    [Explained("params.memoryId")]
    public required Guid MemoryId { get; init; }
}

public sealed record ForgetMemoryResult(Guid MemoryId, bool Forgotten);

internal sealed class ForgetMemoryAction(IRequestDispatcher dispatcher) : PlatformAction<ForgetMemoryInput, ForgetMemoryResult>
{
    public override string Key => "memory.forget";

    public override string ModuleKey => KnowledgeModule.ModuleKey;

    public override string Title => L("titles.memoryForget");

    public override string Description => L("hints.memoryForget");

    public override string RequiredFeature => Features.Memory.Use;

    protected override async Task<ForgetMemoryResult> ExecuteAsync(ForgetMemoryInput input, ActionContext context, CancellationToken cancellationToken)
    {
        await dispatcher.SendAsync(new DeleteMemoryCommand(input.MemoryId), cancellationToken).ConfigureAwait(false);
        return new ForgetMemoryResult(input.MemoryId, true);
    }
}
