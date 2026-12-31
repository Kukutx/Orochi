import type { ActionDescriptorDto, AgentDto, WorkflowEventDto, WorkflowStep, WorkflowTriggerDto } from '@ainative/api-client';
import { t } from '@ainative/i18n';

/** 编辑器里常用的定时规则，选中后直接填入 cron。 */
export const cronPresets = [
  { cron: '0 9 * * *', get label() { return t('workflows.daily9'); } },
  { cron: '0 9 * * MON-FRI', get label() { return t('workflows.weekdays9'); } },
  { cron: '0 9 * * MON', get label() { return t('workflows.mondays9'); } },
  { cron: '0 9 1 * *', get label() { return t('workflows.monthly9'); } },
  { cron: '0 * * * *', get label() { return t('workflows.hourly'); } },
  { cron: '*/15 * * * *', get label() { return t('workflows.every15'); } },
];

export function describeTrigger(trigger: WorkflowTriggerDto, events?: WorkflowEventDto[]) {
  switch (trigger.kind ?? 'manual') {
    case 'event': {
      const name = events?.find((e) => e.key === trigger.eventType)?.name ?? trigger.eventType ?? t('workflows.noEvent');
      return trigger.filter ? t('workflows.nameAndFilter', { name, filter: trigger.filter }) : name;
    }
    case 'schedule': {
      const preset = cronPresets.find((p) => p.cron === trigger.cron)?.label ?? trigger.cron ?? '';
      return `${preset} · ${trigger.timeZone || 'UTC'}`;
    }
    case 'webhook':
      return trigger.filter ? t('workflows.webhookFiltered', { filter: trigger.filter }) : t('workflows.webhook');
    default:
      return t('workflows.byHand');
  }
}

/** 步骤定义的一行摘要。 */
export function describeStep(step: WorkflowStep, actions?: ActionDescriptorDto[], agents?: AgentDto[]) {
  switch (step.kind ?? 'action') {
    case 'agent_task': {
      const agent = agents?.find((a) => a.id === step.agentId);
      return t('workflows.agentTask', { name: agent?.name ?? t('nouns.agent'), title: step.title ?? '', suffix: step.waitForCompletion ? t('workflows.waitsForIt') : '' });
    }
    case 'llm':
      return step.prompt ?? '';
    case 'delay':
      return t('workflows.seconds', { seconds: step.delaySeconds ?? 0 });
    case 'http':
      return `${step.method ?? 'GET'} ${step.url ?? ''}`;
    case 'branch':
      return t('workflows.branchCount', { count: step.branches?.length ?? 0 });
    case 'for_each':
      return t('workflows.loopOver', { items: step.items ?? '' });
    default:
      return actions?.find((a) => a.key === step.actionKey)?.title ?? step.actionKey ?? '';
  }
}

export interface Reference {
  expr: string;
  hint: string;
}

/**
 * 某一步可以引用的变量：运行参数、触发数据、之前执行的步骤的输出，遍历里另有当前项。
 * 写进模板时用 {{ expr }}，写进 when 条件时直接写 expr。
 */
export function referencesFor(
  preceding: WorkflowStep[],
  trigger: WorkflowTriggerDto,
  events: WorkflowEventDto[] | undefined,
  actions: ActionDescriptorDto[] | undefined,
  loop: boolean,
): Reference[] {
  const refs: Reference[] = [];
  if (loop) {
    refs.push({ expr: 'item', hint: t('workflows.refItem') }, { expr: t('workflows.exprItemField'), hint: t('workflows.refItemField') }, { expr: 'index', hint: t('workflows.refIndex') });
  }

  refs.push({ expr: t('workflows.exprInputField'), hint: t('workflows.refInput') });
  switch (trigger.kind ?? 'manual') {
    case 'event': {
      const event = events?.find((e) => e.key === trigger.eventType);
      refs.push({ expr: 'trigger.actor.name', hint: t('workflows.refActor') });
      if (event) {
        refs.push({ expr: 'trigger.…', hint: event.description });
      }
      break;
    }
    case 'schedule':
      refs.push({ expr: 'trigger.scheduledAt', hint: t('workflows.refScheduledAt') });
      break;
    case 'webhook':
      refs.push(
        { expr: t('workflows.exprBodyField'), hint: t('workflows.refBody') },
        { expr: t('workflows.exprQuery'), hint: t('workflows.refQuery') },
        { expr: t('workflows.exprHeader'), hint: t('workflows.refHeader') },
        { expr: 'trigger.receivedAt', hint: t('workflows.refReceivedAt') },
      );
      break;
    default:
      refs.push({ expr: 'trigger.actor.name', hint: t('workflows.refStartedBy') });
  }

  for (const step of preceding) {
    const base = `steps.${step.key}`;
    refs.push({ expr: `${base}.status`, hint: t('workflows.refStatus', { name: step.name }) });
    switch (step.kind ?? 'action') {
      case 'llm':
        refs.push({ expr: `${base}.output.text`, hint: t('workflows.refText', { name: step.name }) });
        refs.push({ expr: t('workflows.exprJsonField', { base }), hint: t('workflows.refJson') });
        break;
      case 'agent_task':
        refs.push({ expr: `${base}.output.taskId`, hint: t('workflows.refTaskId', { name: step.name }) });
        if (step.waitForCompletion) {
          refs.push({ expr: `${base}.output.result`, hint: t('workflows.refConclusion') });
        }
        break;
      case 'delay':
        refs.push({ expr: `${base}.output.waitedSeconds`, hint: t('workflows.refWaited') });
        break;
      case 'http':
        refs.push({ expr: `${base}.output.status`, hint: t('workflows.refHttpStatus', { name: step.name }) });
        refs.push({ expr: t('workflows.exprHttpBody', { base }), hint: t('workflows.refHttpBody') });
        break;
      case 'branch':
        refs.push({ expr: `${base}.output.branch`, hint: t('workflows.refBranch', { name: step.name }) });
        break;
      case 'for_each':
        refs.push({ expr: `${base}.output.count`, hint: t('workflows.refLoopCount', { name: step.name }) });
        refs.push({ expr: `${base}.output.results`, hint: t('workflows.refLoopOutputs') });
        break;
      default: {
        const action = actions?.find((a) => a.key === step.actionKey);
        refs.push({ expr: t('workflows.exprOutputField', { base }), hint: action ? t('workflows.refActionOutput', { title: action.title }) : t('workflows.refAnyOutput') });
      }
    }
  }

  return refs;
}

interface SchemaProperty {
  name: string;
  type: string;
  description?: string;
  required: boolean;
}

type Schema = { type?: string | string[]; properties?: Record<string, Schema>; required?: string[]; description?: string; enum?: unknown[] };

function typeOf(schema: Schema) {
  const types = (Array.isArray(schema.type) ? schema.type : [schema.type]).filter((t): t is string => !!t && t !== 'null');
  if (schema.enum?.length) {
    return schema.enum.filter((v) => v !== null).join(' | ');
  }

  return types[0] ?? 'any';
}

/** 读出动作输入的字段说明，编辑器里提示用户怎么填。 */
export function schemaProperties(inputSchema: unknown): SchemaProperty[] {
  const schema = (inputSchema ?? {}) as Schema;
  const required = new Set(schema.required ?? []);
  return Object.entries(schema.properties ?? {}).map(([name, prop]) => ({
    name,
    type: typeOf(prop),
    description: prop.description,
    required: required.has(name),
  }));
}

/** 按动作的输入结构生成必填字段的骨架，减少手写 JSON。 */
export function inputSkeleton(inputSchema: unknown): string {
  const skeleton: Record<string, unknown> = {};
  for (const prop of schemaProperties(inputSchema).filter((p) => p.required)) {
    skeleton[prop.name] =
      prop.type === 'number' || prop.type === 'integer'
        ? 0
        : prop.type === 'boolean'
          ? false
          : prop.type === 'array'
            ? []
            : prop.type === 'object'
              ? {}
              : '';
  }

  return JSON.stringify(skeleton, null, 2);
}
