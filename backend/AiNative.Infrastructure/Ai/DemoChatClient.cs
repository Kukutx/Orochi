using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using AiNative.Application.Chat;
using Microsoft.Extensions.AI;

namespace AiNative.Infrastructure.Ai;

/// <summary>
/// 内置演示模型：不联网、不收费。没有配置真实模型时也能走通"指派任务 → 智能体被唤醒 → 评论 → 总结"的完整链路，
/// 方便本地体验和端到端测试。
/// </summary>
internal sealed partial class DemoChatClient : IChatClient
{
    public Task<ChatResponse> GetResponseAsync(IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default)
        => Task.FromResult(Respond([.. messages], options));

    public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
        IEnumerable<ChatMessage> messages,
        ChatOptions? options = null,
        [EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        var response = Respond([.. messages], options);
        foreach (var update in response.ToChatResponseUpdates())
        {
            cancellationToken.ThrowIfCancellationRequested();
            await Task.Yield();
            yield return update;
        }
    }

    public object? GetService(Type serviceType, object? serviceKey = null) => serviceType.IsInstanceOfType(this) ? this : null;

    public void Dispose()
    {
    }

    private static ChatResponse Respond(IReadOnlyList<ChatMessage> messages, ChatOptions? options)
    {
        var inputChars = messages.Sum(m => m.Text?.Length ?? 0);
        var last = messages[^1];
        var toolNames = options?.Tools?.Select(t => t.Name).ToHashSet(StringComparer.Ordinal) ?? [];
        ChatMessage reply;

        if (last.Role == ChatRole.Tool)
        {
            reply = new ChatMessage(ChatRole.Assistant, L("demo.done"));
        }
        else if (toolNames.Contains("tasks_comment") && FindFocusTask(messages) is { } taskId)
        {
            reply = new ChatMessage(ChatRole.Assistant,
            [
                new TextContent(L("demo.start")),
                new FunctionCallContent($"demo-{Guid.NewGuid():N}", "tasks_comment", new Dictionary<string, object?>
                {
                    ["taskId"] = taskId,
                    ["body"] = L("demo.comment"),
                }),
            ]);
        }
        else
        {
            var question = messages.LastOrDefault(m => m.Role == ChatRole.User) is { } asked ? TimedMessage.TextOf(asked) : string.Empty;
            reply = new ChatMessage(ChatRole.Assistant,
                L("demo.reply", ("question", question)));
        }

        return new ChatResponse(reply)
        {
            ModelId = "demo",
            FinishReason = reply.Contents.OfType<FunctionCallContent>().Any() ? ChatFinishReason.ToolCalls : ChatFinishReason.Stop,
            Usage = new UsageDetails { InputTokenCount = inputChars / 4, OutputTokenCount = (reply.Text?.Length ?? 0) / 4 },
        };
    }

    private static string? FindFocusTask(IReadOnlyList<ChatMessage> messages)
    {
        // 本轮已经调用过工具就不再重复评论。
        if (messages.Any(m => m.Role == ChatRole.Tool))
        {
            return null;
        }

        foreach (var message in messages.Where(m => m.Role == ChatRole.User))
        {
            var match = FocusPattern().Match(message.Text ?? string.Empty);
            if (match.Success)
            {
                return match.Groups[1].Value;
            }
        }

        return null;
    }

    [GeneratedRegex(@"focus_task_id:\s*([0-9a-fA-F-]{36})")]
    private static partial Regex FocusPattern();
}
