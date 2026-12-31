import type { AnalyticsInterval, AnalyticsRange, MetricUnit } from '@ainative/api-client';
import { formatDay, formatNumber, t } from '@ainative/i18n';
import { formatAmount, US_DOLLARS } from '@/lib/labels';

export const rangeLabels: Record<AnalyticsRange, string> = {
  get last7_days() { return t('labels.rangeLabels.last7_days'); },
  get last30_days() { return t('labels.rangeLabels.last30_days'); },
  get last90_days() { return t('labels.rangeLabels.last90_days'); },
  get this_month() { return t('labels.rangeLabels.this_month'); },
  get last_month() { return t('labels.rangeLabels.last_month'); },
  get this_quarter() { return t('labels.rangeLabels.this_quarter'); },
  get this_year() { return t('labels.rangeLabels.this_year'); },
  get last12_months() { return t('labels.rangeLabels.last12_months'); },
};

export const ranges = Object.keys(rangeLabels) as AnalyticsRange[];

export const intervalLabels: Record<AnalyticsInterval, string> = { get day() { return t('labels.intervalLabels.day'); }, get week() { return t('labels.intervalLabels.week'); }, get month() { return t('labels.intervalLabels.month'); } };

/** 环比对象的说法，和后端的对比区间一致。 */
export const comparisonLabels: Record<AnalyticsRange, string> = {
  get last7_days() { return t('labels.comparisonLabels.last7_days'); },
  get last30_days() { return t('labels.comparisonLabels.last30_days'); },
  get last90_days() { return t('labels.comparisonLabels.last90_days'); },
  get this_month() { return t('labels.comparisonLabels.this_month'); },
  get last_month() { return t('labels.comparisonLabels.last_month'); },
  get this_quarter() { return t('labels.comparisonLabels.this_quarter'); },
  get this_year() { return t('labels.comparisonLabels.this_year'); },
  get last12_months() { return t('labels.comparisonLabels.last12_months'); },
};

/** 快捷区间对应的默认粒度，趋势保持在几十个点以内。 */
export function defaultInterval(range: AnalyticsRange): AnalyticsInterval {
  switch (range) {
    case 'last90_days':
    case 'this_quarter':
      return 'week';
    case 'this_year':
    case 'last12_months':
      return 'month';
    default:
      return 'day';
  }
}

/** 按指标单位格式化数值；compact 用于坐标轴等空间紧张处。 */
export function formatMetric(value: number | null | undefined, unit: MetricUnit, currency?: string | null, compact = false) {
  if (value === null || value === undefined) {
    return '—';
  }

  switch (unit) {
    case 'amount':
      return currency ? formatAmount(value, currency, compact) : formatNumber(value, { maximumFractionDigits: 2 });
    case 'percent':
      return `${formatNumber(value, { maximumFractionDigits: 1 })}%`;
    case 'usd':
      return compact || value >= 1 || value === 0 ? formatNumber(value, { ...US_DOLLARS, minimumFractionDigits: 0, maximumFractionDigits: 2 }) : formatNumber(value, { ...US_DOLLARS, minimumFractionDigits: 4, maximumFractionDigits: 4 });
    case 'tokens':
      return formatNumber(value, { notation: 'compact', maximumFractionDigits: 1 });
    default:
      return compact
        ? formatNumber(value, { notation: 'compact', maximumFractionDigits: 1 })
        : formatNumber(value, { maximumFractionDigits: 2 });
  }
}

/**
 * 与上期相比的变化。比率类指标给出百分点差，其他给出百分比；上期为 0 或没有数据时没有可比的变化。
 */
export function describeChange(value: number | null | undefined, previous: number | null | undefined, isRatio: boolean) {
  if (value === null || value === undefined || previous === null || previous === undefined) {
    return null;
  }

  if (value === previous) {
    return { direction: 'flat' as const, text: t('analytics.unchanged') };
  }

  const delta = isRatio ? value - previous : previous === 0 ? null : ((value - previous) / previous) * 100;
  if (delta === null) {
    return value > 0 ? { direction: 'up' as const, text: t('analytics.previousZero') } : null;
  }

  const rounded = Math.round(delta * 10) / 10;
  const direction = rounded > 0 ? ('up' as const) : rounded < 0 ? ('down' as const) : ('flat' as const);
  const change = formatNumber(rounded, { signDisplay: 'exceptZero' });
  return { direction, text: isRatio ? t('analytics.percentagePoints', { change }) : `${change}%` };
}

/** A calendar day (yyyy-MM-dd); drawn in UTC so that it stays the same day everywhere. */
function dayOf(date: string, options: Intl.DateTimeFormatOptions) {
  return formatDay(new Date(`${date}T00:00:00Z`), { ...options, timeZone: 'UTC' });
}

/** 趋势图横轴上的日期（yyyy-MM-dd → 短格式）。 */
export function formatBucket(date: string, interval: AnalyticsInterval, withYear = false) {
  const parts: Intl.DateTimeFormatOptions = interval === 'month' ? { month: 'short' } : { month: 'numeric', day: 'numeric' };
  return dayOf(date, withYear ? { ...parts, year: 'numeric' } : parts);
}

/** 提示框里的完整日期：周显示"起"，月显示年月。 */
export function describeBucket(date: string, interval: AnalyticsInterval) {
  if (interval === 'month') {
    return dayOf(date, { year: 'numeric', month: 'long' });
  }

  const day = dayOf(date, { year: 'numeric', month: 'long', day: 'numeric' });
  return interval === 'week' ? t('analytics.weekFrom', { day }) : day;
}

/** 指标分组显示用的模块名称。 */
export const moduleLabels: Record<string, string> = {
  get crm() { return t('labels.moduleLabels.crm'); },
  get erp() { return t('labels.moduleLabels.erp'); },
  get agents() { return t('labels.moduleLabels.agents'); },
  get platform() { return t('labels.moduleLabels.platform'); },
  get workflows() { return t('labels.moduleLabels.workflows'); },
};
