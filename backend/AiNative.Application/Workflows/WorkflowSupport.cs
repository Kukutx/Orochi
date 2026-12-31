using System.Text.Json;
using System.Text.RegularExpressions;
using AiNative.Application.Abstractions;
using AiNative.Application.Access;
using AiNative.Application.Actions;
using AiNative.Application.Common;
using AiNative.Application.Integrations;
using AiNative.Application.Modules;
using AiNative.Application.Tenancy;
using AiNative.Application.Workflows.Expressions;
using AiNative.Contracts.Common;
using AiNative.Contracts.Workflows;
using AiNative.Domain.Agents;
using AiNative.Domain.Common;
using AiNative.Domain.Workflows;
using Microsoft.EntityFrameworkCore;

namespace AiNative.Application.Workflows;

internal static class WorkflowMapping
{
    public static WorkflowTriggerDto TriggerOf(Workflow workflow) => new()
    {
        Kind = workflow.TriggerKind,
        EventType = workflow.EventType,
        Filter = workflow.EventFilter,
        Cron = workflow.Cron,
        TimeZone = workflow.TimeZone,
    };

    /// <param name="canManage">调用方能否修改工作流：不能的只看到打码后的敏感请求头，也拿不到 Webhook 令牌。</param>
    public static WorkflowDto ToDto(this Workflow workflow, Func<Actor, ActorDto> actors, WorkflowRunSummaryDto? lastRun, bool canManage) => new(
        workflow.Id,
        workflow.Name,
        workflow.Description,
        workflow.IsEnabled,
        TriggerOf(workflow),
        canManage ? workflow.Steps : HttpStepSecurity.MaskSensitiveHeaders(workflow.Steps),
        actors(workflow.Owner),
        workflow.Version,
        workflow.NextRunAt,
        lastRun,
        workflow.CreatedAt,
        workflow.UpdatedAt)
    {
        // 拿到令牌就能触发工作流，只给能修改工作流的人看。
        WebhookToken = canManage ? workflow.WebhookToken : null,
    };

    /// <param name="visible">当前身份能看触发数据、步骤的输入输出和错误。</param>
    public static WorkflowRunSummaryDto ToSummary(this WorkflowRun run, Func<Actor, ActorDto> actors, bool visible) => new(
        run.Id,
        run.WorkflowId,
        run.WorkflowName,
        run.Status,
        run.TriggerKind,
        run.EventType,
        actors(run.TriggeredBy),
        run.CurrentStep,
        run.Steps.Count,
        visible ? run.Error : null,
        run.CreatedAt,
        run.StartedAt,
        run.FinishedAt,
        !visible);

    public static WorkflowRunStepDto ToDto(this WorkflowRunStep step, bool visible) => new(
        step.Index,
        step.Path,
        step.StepKey,
        step.Name,
        step.Kind,
        step.Status,
        !visible || step.InputJson is null ? null : PlatformJson.Parse(step.InputJson),
        !visible || step.OutputJson is null ? null : PlatformJson.Parse(step.OutputJson),
        visible ? step.Error : null,
        step.StartedAt,
        step.FinishedAt);

    public static async Task<IReadOnlyList<WorkflowDto>> ToDtosAsync(IAppDbContext db, ITenantContext tenant, RestrictedAccess restricted, IReadOnlyList<Workflow> workflows, CancellationToken cancellationToken)
    {
        var ids = workflows.Select(w => w.Id).ToList();
        var lastRuns = ids.Count == 0
            ? []
            : await db.WorkflowRuns.AsNoTracking()
                .Where(r => ids.Contains(r.WorkflowId))
                .GroupBy(r => r.WorkflowId)
                .Select(g => g.OrderByDescending(r => r.CreatedAt).First())
                .ToListAsync(cancellationToken)
                .ConfigureAwait(false);
        var actors = await ActorNames.ResolveAsync(
            db,
            workflows.Select(w => w.Owner).Concat(lastRuns.Select(r => r.TriggeredBy)),
            cancellationToken).ConfigureAwait(false);
        var byWorkflow = lastRuns.ToDictionary(r => r.WorkflowId);
        var canManage = tenant.Can(Features.Workflows.Manage);
        return [.. workflows.Select(w => w.ToDto(actors, byWorkflow.TryGetValue(w.Id, out var run) ? run.ToSummary(actors, restricted.Reveal(run.RestrictedTo)) : null, canManage))];
    }
}

internal static class WorkflowRuns
{
    /// <summary>
    /// 新建一次运行：保存定义快照与运行身份；在另一个工作流的步骤里引发时记录来源与层数。
    /// </summary>
    /// <param name="restrictedTo">触发数据或参数里已经有限制访问的内容时，看它还需要的权限。</param>
    public static WorkflowRun Create(
        Workflow workflow,
        WorkflowTriggerKind kind,
        string? eventType,
        Actor triggeredBy,
        JsonElement trigger,
        JsonElement input,
        WorkflowExecutionScope scope,
        IEnumerable<string>? restrictedTo = null) => new()
        {
            WorkflowId = workflow.Id,
            WorkflowVersion = workflow.Version,
            WorkflowName = workflow.Name,
            Steps = [.. workflow.Steps],
            Owner = workflow.Owner,
            TriggeredBy = triggeredBy,
            TriggerKind = kind,
            EventType = eventType,
            TriggerJson = trigger.GetRawText(),
            InputJson = input.ValueKind == JsonValueKind.Object ? input.GetRawText() : "{}",
            ParentRunId = scope.RunId,
            Depth = scope.ChildDepth,
            RestrictedTo = [.. restrictedTo ?? []],
        };

    public static object ActorPayload(Actor actor, Func<Actor, ActorDto> names)
    {
        var dto = names(actor);
        return new { kind = dto.Kind, id = dto.Id, name = dto.Name };
    }
}

internal static class WorkflowSchedule
{
    /// <summary>
    /// 定时触发的下一次执行时间；未启用、不是定时触发或规则无效时为 null。
    /// </summary>
    public static DateTimeOffset? NextRun(Workflow workflow, DateTimeOffset after)
    {
        if (!workflow.IsEnabled || workflow.TriggerKind != WorkflowTriggerKind.Schedule || string.IsNullOrWhiteSpace(workflow.Cron)
            || CronSchedule.FindTimeZone(workflow.TimeZone) is not { } zone
            || !CronSchedule.TryParse(workflow.Cron, out var schedule, out _))
        {
            return null;
        }

        return schedule!.GetNextOccurrence(after, zone);
    }
}

/// <summary>
/// 校验并规整工作流定义：语法（表达式、cron、时区）、引用（动作、事件、智能体）、以及保存者是否有权限做这些事
/// （工作流以保存者身份运行，保存时就把越权的配置挡回去，而不是等运行时才失败）。
/// </summary>
internal sealed partial class WorkflowDefinitionValidator(
    IActionInvoker actions,
    IModuleCatalog catalog,
    IModuleAccess modules,
    IAppDbContext db,
    ITenantContext tenant,
    SecretReferences secretReferences,
    TimeProvider clock)
{
    public const int MaxSteps = 50;
    public const int MaxNesting = 3;
    public const int MaxBranches = 10;
    public const int MaxHeaders = 20;
    public const int MaxHttpTimeoutSeconds = 120;
    public const int MaxDelaySeconds = 30 * 24 * 3600;
    public const int MaxTimeoutMinutes = 30 * 24 * 60;

    private static string SecretOutsideHeaders => L("workflows.secretOnlyHeaders");

    private static readonly string[] HttpMethods = ["GET", "POST", "PUT", "PATCH", "DELETE"];

    [GeneratedRegex("^[a-z][a-z0-9_]{0,39}$")]
    private static partial Regex StepKeyPattern();

    public async Task<(WorkflowTriggerDto Trigger, List<WorkflowStep> Steps)> ValidateAsync(SaveWorkflowRequest request, CancellationToken cancellationToken)
    {
        var errors = new Dictionary<string, List<string>>();
        void Add(string key, string message)
        {
            if (!errors.TryGetValue(key, out var list))
            {
                errors[key] = list = [];
            }

            list.Add(message);
        }

        if (string.IsNullOrWhiteSpace(request.Name))
        {
            Add("name", L("validation.nameEmpty"));
        }
        else if (request.Name.Trim().Length > 100)
        {
            Add("name", L("validation.name100"));
        }

        if ((request.Description ?? string.Empty).Length > 2000)
        {
            Add("description", L("validation.description2000"));
        }

        var trigger = await ValidateTriggerAsync(request.Trigger, Add, cancellationToken).ConfigureAwait(false);
        var steps = await ValidateStepsAsync(request.Steps ?? [], Add, cancellationToken).ConfigureAwait(false);

        if (errors.Count > 0)
        {
            throw new ValidationFailedException(errors.ToDictionary(kv => kv.Key, kv => kv.Value.ToArray()));
        }

        return (trigger, steps);
    }

    private async Task<WorkflowTriggerDto> ValidateTriggerAsync(WorkflowTriggerDto? trigger, Action<string, string> add, CancellationToken cancellationToken)
    {
        if (trigger is null)
        {
            add("trigger", L("workflows.triggerMissing"));
            return new WorkflowTriggerDto();
        }

        switch (trigger.Kind)
        {
            case WorkflowTriggerKind.Event:
                var eventType = trigger.EventType?.Trim();
                var definition = string.IsNullOrEmpty(eventType) ? null : catalog.FindEvent(eventType);
                if (definition is null)
                {
                    add("trigger.eventType", string.IsNullOrEmpty(eventType) ? L("workflows.eventMissing") : L("workflows.badEvent", ("event", eventType)));
                }
                else if (!await modules.IsEnabledAsync(definition.ModuleKey, cancellationToken).ConfigureAwait(false))
                {
                    add("trigger.eventType", L("workflows.eventModuleOff", ("module", definition.ModuleKey)));
                }
                else if (!tenant.Can(definition.RequiredFeature))
                {
                    add("trigger.eventType", L("workflows.eventPermission", ("event", definition.Name), ("permission", definition.RequiredFeature)));
                }

                var filter = string.IsNullOrWhiteSpace(trigger.Filter) ? null : trigger.Filter.Trim();
                if (filter is not null && WorkflowExpression.Validate(filter) is { } filterError)
                {
                    add("trigger.filter", filterError);
                }

                return new WorkflowTriggerDto { Kind = WorkflowTriggerKind.Event, EventType = eventType, Filter = filter };

            case WorkflowTriggerKind.Schedule:
                var cron = trigger.Cron?.Trim() ?? string.Empty;
                var timeZone = string.IsNullOrWhiteSpace(trigger.TimeZone) ? "UTC" : trigger.TimeZone.Trim();
                var zone = CronSchedule.FindTimeZone(timeZone);
                if (zone is null)
                {
                    add("trigger.timeZone", L("workflows.badTimeZone", ("zone", timeZone)));
                }

                if (!CronSchedule.TryParse(cron, out var schedule, out var cronError))
                {
                    add("trigger.cron", cronError!);
                }
                else if (zone is not null && schedule!.GetNextOccurrence(clock.GetUtcNow(), zone) is null)
                {
                    add("trigger.cron", L("cron.never"));
                }

                return new WorkflowTriggerDto { Kind = WorkflowTriggerKind.Schedule, Cron = schedule?.Expression ?? cron, TimeZone = timeZone };

            case WorkflowTriggerKind.Webhook:
                var webhookFilter = string.IsNullOrWhiteSpace(trigger.Filter) ? null : trigger.Filter.Trim();
                if (webhookFilter is not null && WorkflowExpression.Validate(webhookFilter) is { } webhookFilterError)
                {
                    add("trigger.filter", webhookFilterError);
                }

                return new WorkflowTriggerDto { Kind = WorkflowTriggerKind.Webhook, Filter = webhookFilter };

            default:
                return new WorkflowTriggerDto { Kind = WorkflowTriggerKind.Manual };
        }
    }

    private async Task<List<WorkflowStep>> ValidateStepsAsync(IReadOnlyList<WorkflowStep> steps, Action<string, string> add, CancellationToken cancellationToken)
    {
        var all = steps.Where(s => s is not null).SelectMany(s => s.SelfAndDescendants()).ToList();
        if (steps.Count == 0)
        {
            add("steps", L("workflows.stepMissing"));
        }
        else if (all.Count > MaxSteps)
        {
            add("steps", L("workflows.stepsMax", ("max", MaxSteps)));
        }

        var agentIds = all.Where(s => s.Kind == WorkflowStepKind.AgentTask && s.AgentId is not null).Select(s => s.AgentId!.Value).Distinct().ToList();
        var agents = agentIds.Count == 0
            ? new Dictionary<Guid, AgentStatus>()
            : await db.Agents.AsNoTracking().Where(a => agentIds.Contains(a.Id))
                .ToDictionaryAsync(a => a.Id, a => a.Status, cancellationToken).ConfigureAwait(false);
        var enabledModules = await modules.GetEnabledAsync(cancellationToken).ConfigureAwait(false);
        var actionsByKey = all.Any(s => s.Kind == WorkflowStepKind.Action)
            ? (await actions.GetAllAsync(cancellationToken).ConfigureAwait(false)).ToDictionary(a => a.Key, StringComparer.Ordinal)
            : [];
        IPlatformAction? FindAction(string key) => actionsByKey.GetValueOrDefault(key);

        // 请求头里引用的密钥：保存者要能使用密钥（引用了就能把它发往任意地址），密钥要已经存在。
        // 保存在事务里进行，先拿密钥锁再检查，提交之前引用的密钥删不掉。
        var secretNames = all.Where(s => s.Kind == WorkflowStepKind.Http).SelectMany(s => (s.Headers ?? []).Values)
            .SelectMany(SecretTemplate.References).Distinct(StringComparer.Ordinal).ToList();
        var missingSecrets = (await secretReferences.LockAndFindMissingAsync(secretNames, cancellationToken).ConfigureAwait(false)).ToHashSet(StringComparer.Ordinal);
        var secretsDenied = !enabledModules.Contains(IntegrationsModule.ModuleKey)
            ? L("workflows.integrationsOff")
            : !tenant.Can(IntegrationFeatures.SecretsUse) ? L("workflows.secretPermission", ("permission", IntegrationFeatures.SecretsUse)) : null;

        // 步骤标识在整棵树里唯一：分支和遍历里的步骤同样用 steps.<key> 引用。
        var keys = new HashSet<string>(StringComparer.Ordinal);

        List<WorkflowStep> Sequence(IReadOnlyList<WorkflowStep>? list, string prefix, int depth)
        {
            var result = new List<WorkflowStep>(list?.Count ?? 0);
            for (var i = 0; i < (list?.Count ?? 0); i++)
            {
                if (list![i] is { } step)
                {
                    result.Add(Step(step, $"{prefix}[{i}]", depth));
                }
            }

            return result;
        }

        WorkflowStep Step(WorkflowStep step, string path, int depth)
        {
            var key = step.Key?.Trim() ?? string.Empty;
            if (!StepKeyPattern().IsMatch(key))
            {
                add($"{path}.key", L("workflows.stepKey"));
            }
            else if (!keys.Add(key))
            {
                add($"{path}.key", L("workflows.stepKeyTwice", ("key", key)));
            }

            var name = step.Name?.Trim() ?? string.Empty;
            if (name.Length is 0 or > 100)
            {
                add($"{path}.name", L("workflows.stepName"));
            }

            var when = string.IsNullOrWhiteSpace(step.When) ? null : step.When.Trim();
            if (when is not null && WorkflowExpression.Validate(when) is { } whenError)
            {
                add($"{path}.when", whenError);
            }

            void CheckTemplate(string field, string? text, int maxLength, bool required)
            {
                if (string.IsNullOrWhiteSpace(text))
                {
                    if (required)
                    {
                        add($"{path}.{field}", L("validation.empty"));
                    }

                    return;
                }

                if (text.Length > maxLength)
                {
                    add($"{path}.{field}", L("validation.charactersMax", ("max", maxLength)));
                }
                else if (WorkflowTemplate.Validate(text) is { } templateError)
                {
                    add($"{path}.{field}", templateError);
                }
                else if (WorkflowTemplate.UsesRoot(text, SecretTemplate.RootName))
                {
                    add($"{path}.{field}", SecretOutsideHeaders);
                }
            }

            void CheckNesting()
            {
                if (depth >= MaxNesting)
                {
                    add($"{path}.kind", L("workflows.nestingMax", ("max", MaxNesting)));
                }
            }

            var normalized = new WorkflowStep { Key = key, Name = name, Kind = step.Kind, When = when, ContinueOnError = step.ContinueOnError };
            switch (step.Kind)
            {
                case WorkflowStepKind.Action:
                    var actionKey = step.ActionKey?.Trim();
                    var action = string.IsNullOrEmpty(actionKey) ? null : FindAction(actionKey);
                    if (action is null || !enabledModules.Contains(action.ModuleKey))
                    {
                        add($"{path}.actionKey", string.IsNullOrEmpty(actionKey) ? L("workflows.actionMissing") : L("actions.unavailable", ("action", actionKey)));
                    }
                    else if (!tenant.Can(action.RequiredFeature))
                    {
                        add($"{path}.actionKey", L("workflows.actionPermission", ("action", action.Title), ("permission", action.RequiredFeature)));
                    }

                    JsonElement? input = step.Input is { ValueKind: not (JsonValueKind.Null or JsonValueKind.Undefined) } value ? value : null;
                    if (input is { } inputValue)
                    {
                        if (inputValue.ValueKind != JsonValueKind.Object)
                        {
                            add($"{path}.input", L("workflows.actionInput"));
                        }
                        else if (WorkflowTemplate.Validate(inputValue) is { } inputError)
                        {
                            add($"{path}.input", inputError);
                        }
                        else if (WorkflowTemplate.UsesRoot(inputValue, SecretTemplate.RootName))
                        {
                            add($"{path}.input", SecretOutsideHeaders);
                        }
                    }

                    return normalized with { ActionKey = actionKey, Input = input?.Clone() };

                case WorkflowStepKind.AgentTask:
                    if (step.AgentId is not { } agentId)
                    {
                        add($"{path}.agentId", L("workflows.agentMissing"));
                    }
                    else if (!agents.TryGetValue(agentId, out var status))
                    {
                        add($"{path}.agentId", L("workflows.agentNotFound"));
                    }
                    else if (status == AgentStatus.Terminated)
                    {
                        add($"{path}.agentId", L("workflows.terminatedAgent"));
                    }

                    if (!tenant.Can(Features.Tasks.Manage))
                    {
                        add($"{path}.agentId", L("workflows.taskPermission", ("permission", Features.Tasks.Manage)));
                    }

                    CheckTemplate("title", step.Title, 300, required: true);
                    CheckTemplate("instructions", step.Instructions, 20_000, required: false);
                    if (step.WaitForCompletion && step.TimeoutMinutes is { } timeout && (timeout < 1 || timeout > MaxTimeoutMinutes))
                    {
                        add($"{path}.timeoutMinutes", L("workflows.waitMinutes", ("max", MaxTimeoutMinutes)));
                    }

                    return normalized with
                    {
                        AgentId = step.AgentId,
                        Title = step.Title?.Trim(),
                        Instructions = string.IsNullOrWhiteSpace(step.Instructions) ? null : step.Instructions.Trim(),
                        WaitForCompletion = step.WaitForCompletion,
                        TimeoutMinutes = step.WaitForCompletion ? step.TimeoutMinutes : null,
                    };

                case WorkflowStepKind.Llm:
                    CheckTemplate("prompt", step.Prompt, 20_000, required: true);
                    return normalized with { Prompt = step.Prompt?.Trim() };

                case WorkflowStepKind.Delay:
                    if (step.DelaySeconds is not { } seconds || seconds < 1 || seconds > MaxDelaySeconds)
                    {
                        add($"{path}.delaySeconds", L("workflows.delayRange", ("max", MaxDelaySeconds / 86400)));
                    }

                    return normalized with { DelaySeconds = step.DelaySeconds };

                case WorkflowStepKind.Branch:
                    CheckNesting();
                    var branches = step.Branches ?? [];
                    if (branches.Count == 0)
                    {
                        add($"{path}.branches", L("workflows.branchMissing"));
                    }
                    else if (branches.Count > MaxBranches)
                    {
                        add($"{path}.branches", L("workflows.branchesMax", ("max", MaxBranches)));
                    }

                    var normalizedBranches = new List<WorkflowBranch>(branches.Count);
                    for (var b = 0; b < branches.Count; b++)
                    {
                        var branch = branches[b];
                        var branchPath = $"{path}.branches[{b}]";
                        var branchName = string.IsNullOrWhiteSpace(branch?.Name) ? L("workflows.branchName", ("number", b + 1)) : branch.Name.Trim();
                        if (branchName.Length > 50)
                        {
                            add($"{branchPath}.name", L("workflows.branchNameTooLong"));
                        }

                        var condition = string.IsNullOrWhiteSpace(branch?.When) ? null : branch.When.Trim();
                        if (condition is null && b != branches.Count - 1)
                        {
                            add($"{branchPath}.when", L("workflows.onlyLastElse"));
                        }
                        else if (condition is not null && WorkflowExpression.Validate(condition) is { } conditionError)
                        {
                            add($"{branchPath}.when", conditionError);
                        }

                        normalizedBranches.Add(new WorkflowBranch { Name = branchName, When = condition, Steps = Sequence(branch?.Steps, $"{branchPath}.steps", depth + 1) });
                    }

                    return normalized with { Branches = normalizedBranches };

                case WorkflowStepKind.ForEach:
                    CheckNesting();
                    var items = UnwrapExpression(step.Items);
                    if (items is null)
                    {
                        add($"{path}.items", L("workflows.itemsMissing"));
                    }
                    else if (WorkflowExpression.Validate(items) is { } itemsError)
                    {
                        add($"{path}.items", itemsError);
                    }

                    var body = Sequence(step.Steps, $"{path}.steps", depth + 1);
                    if (body.Count == 0)
                    {
                        add($"{path}.steps", L("workflows.loopEmpty"));
                    }

                    return normalized with { Items = items, Steps = body };

                case WorkflowStepKind.Http:
                    var method = string.IsNullOrWhiteSpace(step.Method) ? "GET" : step.Method.Trim().ToUpperInvariant();
                    if (!HttpMethods.Contains(method))
                    {
                        add($"{path}.method", L("workflows.httpMethod", ("methods", Listed(HttpMethods))));
                    }

                    var url = step.Url?.Trim();
                    CheckTemplate("url", url, 2000, required: true);
                    if (!string.IsNullOrEmpty(url) && !url.Contains("{{", StringComparison.Ordinal) && !IsHttpUrl(url))
                    {
                        add($"{path}.url", L("validation.url"));
                    }

                    var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                    foreach (var (headerName, headerValue) in step.Headers ?? [])
                    {
                        var trimmedName = headerName?.Trim() ?? string.Empty;
                        if (!HeaderNamePattern().IsMatch(trimmedName))
                        {
                            add($"{path}.headers", L("mcp.headerName", ("name", trimmedName)));
                            continue;
                        }

                        var headerText = headerValue ?? string.Empty;
                        var rest = SecretTemplate.Strip(headerText);
                        if (headerText.Length > 2000)
                        {
                            add($"{path}.headers", L("mcp.headerValue"));
                        }
                        else if (WorkflowTemplate.Validate(rest) is { } headerError)
                        {
                            add($"{path}.headers", headerError);
                        }
                        else if (WorkflowTemplate.UsesRoot(rest, SecretTemplate.RootName))
                        {
                            add($"{path}.headers", L("workflows.secretReference"));
                        }

                        foreach (var secretName in SecretTemplate.References(headerText).Distinct(StringComparer.Ordinal))
                        {
                            if (secretsDenied is not null)
                            {
                                add($"{path}.headers", secretsDenied);
                            }
                            else if (missingSecrets.Contains(secretName))
                            {
                                add($"{path}.headers", L("mcp.secretMissing", ("names", secretName)));
                            }
                        }

                        headers[trimmedName] = headerText;
                    }

                    if (headers.Count > MaxHeaders)
                    {
                        add($"{path}.headers", L("mcp.headersMax", ("max", MaxHeaders)));
                    }

                    if (!string.IsNullOrEmpty(url) && headers.Values.Any(SecretTemplate.HasReferences) && HttpStepSecurity.LiteralOrigin(url) is null)
                    {
                        add($"{path}.url", L("workflows.secretFixedHost"));
                    }

                    JsonElement? requestBody = step.Body is { ValueKind: not (JsonValueKind.Null or JsonValueKind.Undefined) } bodyValue ? bodyValue : null;
                    if (requestBody is { } bodyElement)
                    {
                        if (method is "GET" or "DELETE")
                        {
                            add($"{path}.body", L("workflows.noBody", ("method", method)));
                        }
                        else if (WorkflowTemplate.Validate(bodyElement) is { } bodyError)
                        {
                            add($"{path}.body", bodyError);
                        }
                        else if (WorkflowTemplate.UsesRoot(bodyElement, SecretTemplate.RootName))
                        {
                            add($"{path}.body", SecretOutsideHeaders);
                        }
                    }

                    if (step.TimeoutSeconds is { } timeoutSeconds && (timeoutSeconds < 1 || timeoutSeconds > MaxHttpTimeoutSeconds))
                    {
                        add($"{path}.timeoutSeconds", L("workflows.httpTimeout", ("max", MaxHttpTimeoutSeconds)));
                    }

                    return normalized with
                    {
                        Method = method,
                        Url = url,
                        Headers = headers.Count == 0 ? null : headers,
                        Body = requestBody?.Clone(),
                        TimeoutSeconds = step.TimeoutSeconds,
                    };

                default:
                    add($"{path}.kind", L("workflows.unknownStep"));
                    return normalized;
            }
        }

        return Sequence(steps, "steps", 0);
    }

    /// <summary>
    /// 遍历列表写的是表达式；习惯写成模板（{{ ... }}）时去掉外层括号。
    /// </summary>
    private static string? UnwrapExpression(string? text)
    {
        var trimmed = text?.Trim();
        if (string.IsNullOrEmpty(trimmed))
        {
            return null;
        }

        if (trimmed.StartsWith("{{", StringComparison.Ordinal) && trimmed.EndsWith("}}", StringComparison.Ordinal) && trimmed.IndexOf("{{", 2, StringComparison.Ordinal) < 0)
        {
            trimmed = trimmed[2..^2].Trim();
        }

        return trimmed.Length == 0 ? null : trimmed;
    }

    private static bool IsHttpUrl(string url)
        => Uri.TryCreate(url, UriKind.Absolute, out var uri) && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);

    [GeneratedRegex("^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,100}$")]
    private static partial Regex HeaderNamePattern();
}
