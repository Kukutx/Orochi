import type {
  AgentStatus,
  ApprovalStatus,
  CrmActivityKind,
  CrmDealStatus,
  CustomFieldType,
  CrmImportDuplicateMode,
  CrmRecordType,
  CrmStageKind,
  ErpPurchaseOrderStatus,
  ErpSalesOrderStatus,
  ErpStockDocumentKind,
  ErpStockMovementKind,
  McpApprovalMode,
  MemoryScope,
  ProjectStatus,
  RunStatus,
  WakeupSource,
  WorkItemPriority,
  WorkItemStatus,
  WorkflowRunStatus,
  WorkflowStepKind,
  WorkflowStepStatus,
  WorkflowTriggerKind,
} from '@ainative/api-client';
import { formatDateTime, formatDay, formatNumber, getFormatLocale, t } from '@ainative/i18n';
import { today } from './dates';

/** 状态徽标的色调：success 表示顺利完成，warning 表示需要留意但不算失败。 */
export type Tone = 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning';

export const agentStatus: Record<AgentStatus, { label: string; tone: Tone }> = {
  idle: { get label() { return t('labels.agentStatus.idle'); }, tone: 'secondary' },
  running: { get label() { return t('labels.agentStatus.running'); }, tone: 'default' },
  paused: { get label() { return t('labels.agentStatus.paused'); }, tone: 'outline' },
  error: { get label() { return t('labels.agentStatus.error'); }, tone: 'destructive' },
  terminated: { get label() { return t('labels.agentStatus.terminated'); }, tone: 'outline' },
};

export const workItemStatus: Record<WorkItemStatus, { label: string; tone: Tone }> = {
  backlog: { get label() { return t('labels.workItemStatus.backlog'); }, tone: 'outline' },
  todo: { get label() { return t('labels.workItemStatus.todo'); }, tone: 'secondary' },
  in_progress: { get label() { return t('labels.workItemStatus.in_progress'); }, tone: 'default' },
  in_review: { get label() { return t('labels.workItemStatus.in_review'); }, tone: 'default' },
  blocked: { get label() { return t('labels.workItemStatus.blocked'); }, tone: 'destructive' },
  done: { get label() { return t('labels.workItemStatus.done'); }, tone: 'success' },
  cancelled: { get label() { return t('labels.workItemStatus.cancelled'); }, tone: 'outline' },
};

export const projectStatus: Record<ProjectStatus, { label: string; tone: Tone }> = {
  planned: { get label() { return t('labels.projectStatus.planned'); }, tone: 'outline' },
  active: { get label() { return t('labels.projectStatus.active'); }, tone: 'default' },
  on_hold: { get label() { return t('labels.projectStatus.on_hold'); }, tone: 'warning' },
  completed: { get label() { return t('labels.projectStatus.completed'); }, tone: 'success' },
  cancelled: { get label() { return t('labels.projectStatus.cancelled'); }, tone: 'outline' },
};

export const boardColumns: WorkItemStatus[] = ['backlog', 'todo', 'in_progress', 'in_review', 'blocked', 'done'];

export const priority: Record<WorkItemPriority, string> = {
  get low() { return t('labels.priority.low'); },
  get medium() { return t('labels.priority.medium'); },
  get high() { return t('labels.priority.high'); },
  get urgent() { return t('labels.priority.urgent'); },
};

export const runStatus: Record<RunStatus, { label: string; tone: Tone }> = {
  queued: { get label() { return t('labels.runStatus.queued'); }, tone: 'outline' },
  running: { get label() { return t('labels.runStatus.running'); }, tone: 'default' },
  succeeded: { get label() { return t('labels.runStatus.succeeded'); }, tone: 'success' },
  failed: { get label() { return t('labels.runStatus.failed'); }, tone: 'destructive' },
  cancelled: { get label() { return t('labels.runStatus.cancelled'); }, tone: 'outline' },
  timed_out: { get label() { return t('labels.runStatus.timed_out'); }, tone: 'warning' },
};

export const approvalStatus: Record<ApprovalStatus, { label: string; tone: Tone }> = {
  pending: { get label() { return t('labels.approvalStatus.pending'); }, tone: 'default' },
  approved: { get label() { return t('labels.approvalStatus.approved'); }, tone: 'success' },
  rejected: { get label() { return t('labels.approvalStatus.rejected'); }, tone: 'destructive' },
};

export const wakeupSource: Record<WakeupSource, string> = {
  get on_demand() { return t('labels.wakeupSource.on_demand'); },
  get assignment() { return t('labels.wakeupSource.assignment'); },
  get comment() { return t('labels.wakeupSource.comment'); },
  get approval() { return t('labels.wakeupSource.approval'); },
  get timer() { return t('labels.wakeupSource.timer'); },
  get delegation() { return t('labels.wakeupSource.delegation'); },
  get automation() { return t('labels.wakeupSource.automation'); },
  get dependency() { return t('labels.wakeupSource.dependency'); },
};

export const memoryScope: Record<MemoryScope, { label: string; tone: Tone }> = {
  tenant: { get label() { return t('labels.memoryScope.tenant'); }, tone: 'default' },
  user: { get label() { return t('labels.memoryScope.user'); }, tone: 'secondary' },
  agent: { get label() { return t('labels.memoryScope.agent'); }, tone: 'outline' },
};

export const workflowRunStatus: Record<WorkflowRunStatus, { label: string; tone: Tone }> = {
  queued: { get label() { return t('labels.workflowRunStatus.queued'); }, tone: 'outline' },
  running: { get label() { return t('labels.workflowRunStatus.running'); }, tone: 'default' },
  waiting: { get label() { return t('labels.workflowRunStatus.waiting'); }, tone: 'default' },
  succeeded: { get label() { return t('labels.workflowRunStatus.succeeded'); }, tone: 'success' },
  failed: { get label() { return t('labels.workflowRunStatus.failed'); }, tone: 'destructive' },
  cancelled: { get label() { return t('labels.workflowRunStatus.cancelled'); }, tone: 'outline' },
};

export const workflowStepStatus: Record<WorkflowStepStatus, { label: string; tone: Tone }> = {
  running: { get label() { return t('labels.workflowStepStatus.running'); }, tone: 'default' },
  waiting: { get label() { return t('labels.workflowStepStatus.waiting'); }, tone: 'default' },
  succeeded: { get label() { return t('labels.workflowStepStatus.succeeded'); }, tone: 'success' },
  failed: { get label() { return t('labels.workflowStepStatus.failed'); }, tone: 'destructive' },
  skipped: { get label() { return t('labels.workflowStepStatus.skipped'); }, tone: 'outline' },
};

export const workflowTriggerKind: Record<WorkflowTriggerKind, string> = {
  get manual() { return t('labels.workflowTriggerKind.manual'); },
  get event() { return t('labels.workflowTriggerKind.event'); },
  get schedule() { return t('labels.workflowTriggerKind.schedule'); },
  webhook: 'Webhook',
};

export const workflowStepKind: Record<WorkflowStepKind, { label: string; hint: string }> = {
  action: { get label() { return t('labels.workflowStepKind.action'); }, get hint() { return t('labels.workflowStepKind.action.hint'); } },
  agent_task: { get label() { return t('labels.workflowStepKind.agent_task'); }, get hint() { return t('labels.workflowStepKind.agent_task.hint'); } },
  llm: { get label() { return t('labels.workflowStepKind.llm'); }, get hint() { return t('labels.workflowStepKind.llm.hint'); } },
  delay: { get label() { return t('labels.workflowStepKind.delay'); }, get hint() { return t('labels.workflowStepKind.delay.hint'); } },
  http: { get label() { return t('labels.workflowStepKind.http'); }, get hint() { return t('labels.workflowStepKind.http.hint'); } },
  branch: { get label() { return t('labels.workflowStepKind.branch'); }, get hint() { return t('labels.workflowStepKind.branch.hint'); } },
  for_each: { get label() { return t('labels.workflowStepKind.for_each'); }, get hint() { return t('labels.workflowStepKind.for_each.hint'); } },
};

/** 可以包含子步骤的步骤类型。 */
export const workflowControlKinds: WorkflowStepKind[] = ['branch', 'for_each'];

export const crmDealStatus: Record<CrmDealStatus, { label: string; tone: Tone }> = {
  open: { get label() { return t('labels.crmDealStatus.open'); }, tone: 'default' },
  won: { get label() { return t('labels.crmDealStatus.won'); }, tone: 'success' },
  lost: { get label() { return t('labels.crmDealStatus.lost'); }, tone: 'outline' },
};

export const crmStageKind: Record<CrmStageKind, string> = {
  get open() { return t('labels.crmStageKind.open'); },
  get won() { return t('labels.crmStageKind.won'); },
  get lost() { return t('labels.crmStageKind.lost'); },
};

export const crmActivityKind: Record<CrmActivityKind, string> = {
  get note() { return t('labels.crmActivityKind.note'); },
  get call() { return t('labels.crmActivityKind.call'); },
  get meeting() { return t('labels.crmActivityKind.meeting'); },
  get email() { return t('labels.crmActivityKind.email'); },
  get stage_change() { return t('labels.crmActivityKind.stage_change'); },
};

export const crmRecordType: Record<CrmRecordType, string> = {
  get company() { return t('labels.crmRecordType.company'); },
  get contact() { return t('labels.crmRecordType.contact'); },
  get deal() { return t('labels.crmRecordType.deal'); },
};

/** The kinds of record in the plural, for use inside a sentence. */
export const crmRecordPlural: Record<CrmRecordType, string> = {
  get company() { return t('labels.crmRecordPlural.company'); },
  get contact() { return t('labels.crmRecordPlural.contact'); },
  get deal() { return t('labels.crmRecordPlural.deal'); },
};

export const customFieldType: Record<CustomFieldType, { label: string; hint: string }> = {
  text: { get label() { return t('labels.customFieldType.text'); }, get hint() { return t('labels.customFieldType.text.hint'); } },
  long_text: { get label() { return t('labels.customFieldType.long_text'); }, get hint() { return t('labels.customFieldType.long_text.hint'); } },
  number: { get label() { return t('labels.customFieldType.number'); }, get hint() { return t('labels.customFieldType.number.hint'); } },
  date: { get label() { return t('labels.customFieldType.date'); }, get hint() { return t('labels.customFieldType.date.hint'); } },
  select: { get label() { return t('labels.customFieldType.select'); }, get hint() { return t('labels.customFieldType.select.hint'); } },
  multi_select: { get label() { return t('labels.customFieldType.multi_select'); }, get hint() { return t('labels.customFieldType.multi_select.hint'); } },
  checkbox: { get label() { return t('labels.customFieldType.checkbox'); }, get hint() { return t('labels.customFieldType.checkbox.hint'); } },
  link: { get label() { return t('labels.customFieldType.link'); }, get hint() { return t('labels.customFieldType.link.hint'); } },
};

/** 客户管理的自定义字段支持的类型。 */
export const crmFieldTypes = ['text', 'number', 'date', 'select', 'multi_select', 'checkbox'] as const satisfies readonly CustomFieldType[];

export const crmImportDuplicateMode: Record<CrmImportDuplicateMode, { label: string; hint: string }> = {
  skip: { get label() { return t('labels.crmImportDuplicateMode.skip'); }, get hint() { return t('labels.crmImportDuplicateMode.skip.hint'); } },
  update: { get label() { return t('labels.crmImportDuplicateMode.update'); }, get hint() { return t('labels.crmImportDuplicateMode.update.hint'); } },
  create: { get label() { return t('labels.crmImportDuplicateMode.create'); }, get hint() { return t('labels.crmImportDuplicateMode.create.hint'); } },
};

export const erpSalesOrderStatus: Record<ErpSalesOrderStatus, { label: string; tone: Tone }> = {
  draft: { get label() { return t('labels.erpSalesOrderStatus.draft'); }, tone: 'outline' },
  confirmed: { get label() { return t('labels.erpSalesOrderStatus.confirmed'); }, tone: 'default' },
  partially_shipped: { get label() { return t('labels.erpSalesOrderStatus.partially_shipped'); }, tone: 'default' },
  shipped: { get label() { return t('labels.erpSalesOrderStatus.shipped'); }, tone: 'success' },
  cancelled: { get label() { return t('labels.erpSalesOrderStatus.cancelled'); }, tone: 'outline' },
};

export const erpPurchaseOrderStatus: Record<ErpPurchaseOrderStatus, { label: string; tone: Tone }> = {
  draft: { get label() { return t('labels.erpPurchaseOrderStatus.draft'); }, tone: 'outline' },
  ordered: { get label() { return t('labels.erpPurchaseOrderStatus.ordered'); }, tone: 'default' },
  partially_received: { get label() { return t('labels.erpPurchaseOrderStatus.partially_received'); }, tone: 'default' },
  received: { get label() { return t('labels.erpPurchaseOrderStatus.received'); }, tone: 'success' },
  cancelled: { get label() { return t('labels.erpPurchaseOrderStatus.cancelled'); }, tone: 'outline' },
};

export const erpMovementKind: Record<ErpStockMovementKind, string> = {
  get purchase() { return t('labels.erpMovementKind.purchase'); },
  get sale() { return t('labels.erpMovementKind.sale'); },
  get adjustment() { return t('labels.erpMovementKind.adjustment'); },
  get transfer_in() { return t('labels.erpMovementKind.transfer_in'); },
  get transfer_out() { return t('labels.erpMovementKind.transfer_out'); },
  get sales_return() { return t('labels.erpMovementKind.sales_return'); },
  get purchase_return() { return t('labels.erpMovementKind.purchase_return'); },
};

export const erpStockDocumentKind: Record<ErpStockDocumentKind, string> = {
  get shipment() { return t('labels.erpStockDocumentKind.shipment'); },
  get receipt() { return t('labels.erpStockDocumentKind.receipt'); },
  get sales_return() { return t('labels.erpStockDocumentKind.sales_return'); },
  get purchase_return() { return t('labels.erpStockDocumentKind.purchase_return'); },
};

export const mcpApprovalMode: Record<McpApprovalMode, { label: string; hint: string }> = {
  writes_only: { get label() { return t('labels.mcpApprovalMode.writes_only'); }, get hint() { return t('labels.mcpApprovalMode.writes_only.hint'); } },
  always: { get label() { return t('labels.mcpApprovalMode.always'); }, get hint() { return t('labels.mcpApprovalMode.always.hint'); } },
  never: { get label() { return t('labels.mcpApprovalMode.never'); }, get hint() { return t('labels.mcpApprovalMode.never.hint'); } },
};

/** 数量最多 4 位小数，整数不显示小数部分。 */
export function formatQuantity(value: number | null | undefined, unit?: string) {
  if (value === null || value === undefined) {
    return '—';
  }

  const text = formatNumber(value, { maximumFractionDigits: 4 });
  return unit ? `${text} ${unit}` : text;
}

/**
 * 金额按货币格式化；compact 用于看板等空间紧张的地方（例如 ¥12万、€12K）。
 * 不到一万时紧凑写法没有千位分隔（¥8000），与别处的 ¥8,000 不一致，所以照常显示。
 */
export function formatAmount(amount: number | null | undefined, currency: string, compact = false) {
  if (amount === null || amount === undefined) {
    return '—';
  }

  const shorten = compact && Math.abs(amount) >= 10_000;
  try {
    return new Intl.NumberFormat(getFormatLocale(), {
      style: 'currency',
      currency,
      notation: shorten ? 'compact' : 'standard',
      // €12.50, not €12.5; a whole amount stays €12.
      minimumFractionDigits: compact || Number.isInteger(amount) ? 0 : 2,
      maximumFractionDigits: shorten ? 1 : compact ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency} ${formatNumber(amount)}`;
  }
}

/** 多币种合计：每种货币一段，用「 + 」连接；还没有金额时按 fallback（空间的默认货币）显示 0。 */
export function formatTotals(totals: { amount: number; currency: string }[] | undefined, fallback: string, compact = false) {
  return totals?.length ? totals.map((t) => formatAmount(t.amount, t.currency, compact)).join(' + ') : formatAmount(0, fallback, compact);
}

/** 只有日期的值（yyyy-MM-dd），按本地日期显示，不做时区换算。 */
export function formatDate(value?: string | null) {
  if (!value) {
    return '—';
  }

  const [year, month, day] = value.split('-').map(Number);
  return formatDay(new Date(year, month - 1, day));
}

/** 截止日期是否已过（按本地日期比较，当天不算逾期）。 */
export function isPastDate(value?: string | null) {
  if (!value) {
    return false;
  }

  return value < today();
}

export function formatTime(value?: string | null) {
  if (!value) {
    return '—';
  }

  return formatDateTime(new Date(value));
}

/** What models cost is counted in US dollars, whatever the workspace's currency. */
export const US_DOLLARS = { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol' } as const;

export function formatUsd(value: number) {
  const digits = value < 1 ? 4 : 2;
  return formatNumber(value, { ...US_DOLLARS, minimumFractionDigits: digits, maximumFractionDigits: digits });
}
