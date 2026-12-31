import type {
  AgentStatus,
  AnalyticsRange,
  ApprovalStatus,
  CrmActivityKind,
  CrmDealStatus,
  ErpPurchaseOrderStatus,
  ErpSalesOrderStatus,
  ErpStockMovementKind,
  MetricUnit,
  ProjectProgressDto,
  ProjectStatus,
  RunEventType,
  RunStatus,
  WakeupSource,
  WorkItemPriority,
  WorkItemStatus,
  WorkflowRunStatus,
  WorkflowStepKind,
  WorkflowStepStatus,
  WorkflowTriggerKind,
} from '@ainative/api-client';
import { formatDateTime, formatDay, formatNumber, t } from '@ainative/i18n';

export const workItemStatus: Record<WorkItemStatus, string> = {
  get backlog() { return t('labels.workItemStatus.backlog'); },
  get todo() { return t('labels.workItemStatus.todo'); },
  get in_progress() { return t('labels.workItemStatus.in_progress'); },
  get in_review() { return t('labels.workItemStatus.in_review'); },
  get blocked() { return t('labels.workItemStatus.blocked'); },
  get done() { return t('labels.workItemStatus.done'); },
  get cancelled() { return t('labels.workItemStatus.cancelled'); },
};

export const projectStatus: Record<ProjectStatus, string> = {
  get planned() { return t('labels.projectStatus.planned'); },
  get active() { return t('labels.projectStatus.active'); },
  get on_hold() { return t('labels.projectStatus.on_hold'); },
  get completed() { return t('labels.projectStatus.completed'); },
  get cancelled() { return t('labels.projectStatus.cancelled'); },
};

/** 进度一句话：「3/5 已完成 · 60%」，有受阻或逾期时附在后面。 */
export function formatProgress(progress: ProjectProgressDto) {
  if (!progress.total) {
    return t('common.noTasks');
  }

  return [
    t('projects.progress', { done: progress.done, total: progress.total, percent: progress.percent }),
    progress.blocked ? t('common.blockedCount', { blocked: progress.blocked }) : '',
    progress.overdue ? t('common.overdueCount', { overdue: progress.overdue }) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export const priority: Record<WorkItemPriority, string> = {
  get low() { return t('labels.priority.low'); },
  get medium() { return t('labels.priority.medium'); },
  get high() { return t('labels.priority.high'); },
  get urgent() { return t('labels.priority.urgent'); },
};

export type Tone = 'muted' | 'text' | 'success' | 'warning' | 'danger';

export const agentStatus: Record<AgentStatus, { label: string; tone: Tone }> = {
  idle: { get label() { return t('labels.agentStatus.idle'); }, tone: 'muted' },
  running: { get label() { return t('labels.agentStatus.running'); }, tone: 'success' },
  paused: { get label() { return t('labels.agentStatus.paused'); }, tone: 'warning' },
  error: { get label() { return t('labels.agentStatus.error'); }, tone: 'danger' },
  terminated: { get label() { return t('labels.agentStatus.terminated'); }, tone: 'muted' },
};

export const runStatus: Record<RunStatus, { label: string; tone: Tone }> = {
  queued: { get label() { return t('labels.runStatus.queued'); }, tone: 'muted' },
  running: { get label() { return t('labels.runStatus.running'); }, tone: 'warning' },
  succeeded: { get label() { return t('labels.runStatus.succeeded'); }, tone: 'success' },
  failed: { get label() { return t('labels.runStatus.failed'); }, tone: 'danger' },
  cancelled: { get label() { return t('labels.runStatus.cancelled'); }, tone: 'muted' },
  timed_out: { get label() { return t('labels.runStatus.timed_out'); }, tone: 'danger' },
};

const finishedRunStatuses = new Set<string>(['succeeded', 'failed', 'cancelled', 'timed_out'] satisfies RunStatus[]);

/** 运行已经结束，不会再有新的过程事件（也接受实时事件里未经校验的状态字符串）。 */
export function runFinished(status: string) {
  return finishedRunStatuses.has(status);
}

export const runEventType: Record<RunEventType, string> = {
  get status() { return t('labels.runEventType.status'); },
  get assistant_text() { return t('labels.runEventType.assistant_text'); },
  get tool_call() { return t('labels.runEventType.tool_call'); },
  get tool_result() { return t('labels.runEventType.tool_result'); },
  get approval_requested() { return t('labels.runEventType.approval_requested'); },
  get error() { return t('labels.runEventType.error'); },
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

/** 美元金额（模型花费）：不足 1 美元时保留 4 位小数。 */
export function formatUsd(value: number) {
  const digits = value >= 1 || value === 0 ? 2 : 4;
  return formatNumber(value, { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export const approvalStatus: Record<ApprovalStatus, string> = {
  get pending() { return t('labels.approvalStatus.pending'); },
  get approved() { return t('labels.approvalStatus.approved'); },
  get rejected() { return t('labels.approvalStatus.rejected'); },
};

export const toolStatus: Record<string, string> = {
  get succeeded() { return t('labels.toolStatus.succeeded'); },
  get pending_approval() { return t('labels.toolStatus.pending_approval'); },
  get failed() { return t('labels.toolStatus.failed'); },
  get forbidden() { return t('labels.toolStatus.forbidden'); },
  get not_found() { return t('labels.toolStatus.not_found'); },
  get invalid_input() { return t('labels.toolStatus.invalid_input'); },
  get needs_confirmation() { return t('labels.toolStatus.needs_confirmation'); },
  get expired() { return t('labels.toolStatus.expired'); },
  get declined() { return t('labels.toolStatus.declined'); },
  get unknown() { return t('labels.toolStatus.unknown'); },
};

export const workflowRunStatus: Record<WorkflowRunStatus, string> = {
  get queued() { return t('labels.workflowRunStatus.queued'); },
  get running() { return t('labels.workflowRunStatus.running'); },
  get waiting() { return t('labels.workflowRunStatus.waiting'); },
  get succeeded() { return t('labels.workflowRunStatus.succeeded'); },
  get failed() { return t('labels.workflowRunStatus.failed'); },
  get cancelled() { return t('labels.workflowRunStatus.cancelled'); },
};

export const workflowStepStatus: Record<WorkflowStepStatus, string> = {
  get running() { return t('labels.workflowStepStatus.running'); },
  get waiting() { return t('labels.workflowStepStatus.waiting'); },
  get succeeded() { return t('labels.workflowStepStatus.succeeded'); },
  get failed() { return t('labels.workflowStepStatus.failed'); },
  get skipped() { return t('labels.workflowStepStatus.skipped'); },
};

export const workflowTriggerKind: Record<WorkflowTriggerKind, string> = {
  get manual() { return t('labels.workflowTriggerKind.manual'); },
  get event() { return t('labels.workflowTriggerKind.event'); },
  get schedule() { return t('labels.workflowTriggerKind.schedule'); },
  webhook: 'Webhook',
};

export const workflowStepKind: Record<WorkflowStepKind, string> = {
  get action() { return t('labels.workflowStepKind.action'); },
  get agent_task() { return t('labels.workflowStepKind.agent_task'); },
  get llm() { return t('labels.workflowStepKind.llm'); },
  get delay() { return t('labels.workflowStepKind.delay'); },
  get http() { return t('labels.workflowStepKind.http'); },
  get branch() { return t('labels.workflowStepKind.branch'); },
  get for_each() { return t('labels.workflowStepKind.for_each'); },
};

export const crmDealStatus: Record<CrmDealStatus, string> = {
  get open() { return t('labels.crmDealStatus.open'); },
  get won() { return t('labels.crmDealStatus.won'); },
  get lost() { return t('labels.crmDealStatus.lost'); },
};

/** The status as a filter: it stands for many, which is another word in some languages. */
export const crmDealFilter: Record<CrmDealStatus, string> = {
  get open() { return t('labels.crmDealFilter.open'); },
  get won() { return t('labels.crmDealFilter.won'); },
  get lost() { return t('labels.crmDealFilter.lost'); },
};

export const crmActivityKind: Record<CrmActivityKind, string> = {
  get note() { return t('labels.crmActivityKind.note'); },
  get call() { return t('labels.crmActivityKind.call'); },
  get meeting() { return t('labels.crmActivityKind.meeting'); },
  get email() { return t('labels.crmActivityKind.email'); },
  get stage_change() { return t('labels.crmActivityKind.stage_change'); },
};

export const erpSalesOrderStatus: Record<ErpSalesOrderStatus, string> = {
  get draft() { return t('labels.erpSalesOrderStatus.draft'); },
  get confirmed() { return t('labels.erpSalesOrderStatus.confirmed'); },
  get partially_shipped() { return t('labels.erpSalesOrderStatus.partially_shipped'); },
  get shipped() { return t('labels.erpSalesOrderStatus.shipped'); },
  get cancelled() { return t('labels.erpSalesOrderStatus.cancelled'); },
};

export const erpPurchaseOrderStatus: Record<ErpPurchaseOrderStatus, string> = {
  get draft() { return t('labels.erpPurchaseOrderStatus.draft'); },
  get ordered() { return t('labels.erpPurchaseOrderStatus.ordered'); },
  get partially_received() { return t('labels.erpPurchaseOrderStatus.partially_received'); },
  get received() { return t('labels.erpPurchaseOrderStatus.received'); },
  get cancelled() { return t('labels.erpPurchaseOrderStatus.cancelled'); },
};

export const erpSalesOrderFilter: Record<ErpSalesOrderStatus, string> = {
  get draft() { return t('labels.erpSalesOrderFilter.draft'); },
  get confirmed() { return t('labels.erpSalesOrderFilter.confirmed'); },
  get partially_shipped() { return t('labels.erpSalesOrderFilter.partially_shipped'); },
  get shipped() { return t('labels.erpSalesOrderFilter.shipped'); },
  get cancelled() { return t('labels.erpSalesOrderFilter.cancelled'); },
};

export const erpPurchaseOrderFilter: Record<ErpPurchaseOrderStatus, string> = {
  get draft() { return t('labels.erpPurchaseOrderFilter.draft'); },
  get ordered() { return t('labels.erpPurchaseOrderFilter.ordered'); },
  get partially_received() { return t('labels.erpPurchaseOrderFilter.partially_received'); },
  get received() { return t('labels.erpPurchaseOrderFilter.received'); },
  get cancelled() { return t('labels.erpPurchaseOrderFilter.cancelled'); },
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

/** 数量最多 4 位小数，整数不显示小数部分。 */
export function formatQuantity(value: number | null | undefined, unit?: string) {
  if (value === null || value === undefined) {
    return '—';
  }

  const text = formatNumber(value, { maximumFractionDigits: 4 });
  return unit ? `${text} ${unit}` : text;
}

/** 金额：千分位、小数点和货币符号按界面语言。 */
export function formatAmount(amount: number | null | undefined, currency: string) {
  if (amount === null || amount === undefined) {
    return '—';
  }

  try {
    return formatNumber(amount, { style: 'currency', currency, minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 });
  } catch {
    // Not a currency code the engine knows.
    return `${formatNumber(amount, { maximumFractionDigits: 2 })} ${currency}`;
  }
}

/** 多币种合计：每种货币一段，用「 + 」连接；还没有金额时按 fallback（空间的默认货币）显示 0。 */
export function formatTotals(totals: { amount: number; currency: string }[] | undefined, fallback: string) {
  return totals?.length ? totals.map((total) => formatAmount(total.amount, total.currency)).join(' + ') : formatAmount(0, fallback);
}

/** 只有日期的值（yyyy-MM-dd）原样按本地日期显示。 */
export function formatDate(value?: string | null) {
  if (!value) {
    return '—';
  }

  return formatDay(new Date(`${value}T00:00:00Z`), { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
}

export function formatTime(value?: string | null) {
  if (!value) {
    return '—';
  }

  return formatDateTime(new Date(value));
}

export const analyticsRanges: { value: AnalyticsRange; label: string; comparison: string }[] = [
  { value: 'this_month', get label() { return t('labels.rangeLabels.this_month'); }, get comparison() { return t('labels.comparisonLabels.this_month'); } },
  { value: 'last_month', get label() { return t('labels.rangeLabels.last_month'); }, get comparison() { return t('labels.comparisonLabels.last_month'); } },
  { value: 'last30_days', get label() { return t('labels.rangeLabels.last30_days'); }, get comparison() { return t('labels.comparisonLabels.last30_days'); } },
  { value: 'this_quarter', get label() { return t('labels.rangeLabels.this_quarter'); }, get comparison() { return t('labels.comparisonLabels.this_quarter'); } },
  { value: 'this_year', get label() { return t('labels.rangeLabels.this_year'); }, get comparison() { return t('labels.comparisonLabels.this_year'); } },
];

function compactNumber(value: number) {
  return Math.abs(value) >= 10_000 ? formatNumber(value, { notation: 'compact', maximumFractionDigits: 1 }) : formatNumber(value, { maximumFractionDigits: 2 });
}

/** 按指标单位显示数值（与 Web 端口径一致）。 */
export function formatMetric(value: number | null | undefined, unit: MetricUnit, currency?: string | null) {
  if (value === null || value === undefined) {
    return '—';
  }

  switch (unit) {
    case 'amount':
      return currency ? formatAmount(value, currency) : compactNumber(value);
    case 'percent':
      return `${formatNumber(value, { maximumFractionDigits: 1 })}%`;
    case 'usd':
      return formatUsd(value);
    case 'tokens':
      return compactNumber(value);
    default:
      return compactNumber(value);
  }
}

/** 与上期相比：比率类给百分点差，其他给百分比；上期为 0 时没有可比的变化。 */
export function describeChange(value: number | null | undefined, previous: number | null | undefined, isRatio: boolean): { up: boolean | null; text: string } | null {
  if (value === null || value === undefined || previous === null || previous === undefined) {
    return null;
  }

  if (value === previous) {
    return { up: null, text: t('analytics.unchanged') };
  }

  if (!isRatio && previous === 0) {
    return value > 0 ? { up: true, text: t('analytics.previousZero') } : null;
  }

  const delta = Math.round((isRatio ? value - previous : ((value - previous) / previous) * 100) * 10) / 10;
  const change = `${delta > 0 ? '+' : ''}${formatNumber(delta)}`;
  return { up: delta >= 0, text: isRatio ? t('analytics.percentagePoints', { change }) : `${change}%` };
}

/** 本机时区（IANA 名称），注册时作为空间的默认时区。 */
export function localTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}
