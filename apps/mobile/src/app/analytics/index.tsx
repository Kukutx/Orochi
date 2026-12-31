import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { AnalyticsKpiDto, AnalyticsRange, MetricResultDto } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { ProgressBar } from '@/components/progress';
import { Card, Chip, Empty, Muted } from '@/components/ui';
import { getApi } from '@/lib/api';
import { analyticsRanges, describeChange, formatDate, formatMetric, formatQuantity, formatTotals, formatUsd } from '@/lib/labels';
import { usePalette, type Palette } from '@/lib/theme';

/** 趋势图依次取第一个可用的指标。 */
const TREND_METRICS = ['crm.deals_won', 'erp.sales_shipped', 'tasks.completed'];

export default function AnalyticsScreen() {
  const p = usePalette();
  const [range, setRange] = useState<AnalyticsRange>('this_month');
  const comparison = analyticsRanges.find((r) => r.value === range)?.comparison ?? t('analytics.vsPrevious');
  const session = useQuery({ queryKey: ['session'], queryFn: ({ signal }) => getApi().auth.session(signal) });
  const overview = useQuery({
    queryKey: ['analytics', 'data', 'overview', range],
    queryFn: ({ signal }) => getApi().analytics.overview(undefined, undefined, range, undefined, signal),
    placeholderData: keepPreviousData,
  });
  const metrics = useQuery({ queryKey: ['analytics', 'metrics'], queryFn: ({ signal }) => getApi().analytics.metrics(signal), staleTime: 5 * 60_000 });
  const trendMetric = TREND_METRICS.find((key) => metrics.data?.some((m) => m.key === key));
  const interval = range === 'this_quarter' ? 'week' : range === 'this_year' ? 'month' : 'day';
  const trend = useQuery({
    queryKey: ['analytics', 'data', 'query', { metric: trendMetric, range, interval }],
    queryFn: ({ signal }) => getApi().analytics.query(trendMetric, undefined, undefined, range, interval, undefined, undefined, undefined, false, undefined, signal),
    enabled: !!trendMetric,
    placeholderData: keepPreviousData,
  });
  const data = overview.data;

  return (
    <ScrollView
      style={{ backgroundColor: p.background }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={overview.isRefetching}
          onRefresh={() => {
            void overview.refetch();
            void trend.refetch();
          }}
        />
      }
    >
      <Stack.Screen options={{ title: t('common.analytics') }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {analyticsRanges.map((r) => (
          <Chip key={r.value} label={r.label} active={r.value === range} onPress={() => setRange(r.value)} />
        ))}
      </ScrollView>
      {data ? (
        <>
          <Muted>
            {t('analytics.basisMobile', { from: formatDate(data.from), to: formatDate(data.to), timeZone: data.timeZone })}
          </Muted>
          <View style={styles.grid}>
            {data.kpis.map((kpi) => (
              <Kpi key={kpi.metric} kpi={kpi} comparison={comparison} p={p} />
            ))}
          </View>
          {trend.data ? <Trend result={trend.data} p={p} /> : null}
          {data.pipeline?.length ? (
            <Card>
              <Text style={[styles.title, { color: p.text }]}>{t('analytics.funnel')}</Text>
              {data.pipeline.map((stage) => {
                const max = Math.max(...(data.pipeline ?? []).map((s) => s.deals), 1);
                return (
                  <View key={stage.stageId} style={styles.row}>
                    <View style={styles.rowTop}>
                      <Text style={{ color: p.text, flex: 1 }}>{stage.name}</Text>
                      <Muted>
                        {t('analytics.dealsAndAmounts', { deals: stage.deals, amounts: formatTotals(stage.amounts, session.data?.tenant.defaultCurrency ?? '') })}
                      </Muted>
                    </View>
                    <ProgressBar percent={(stage.deals / max) * 100} />
                  </View>
                );
              })}
            </Card>
          ) : null}
          {data.projects?.length ? (
            <Card>
              <Text style={[styles.title, { color: p.text }]}>{t('analytics.projectProgress')}</Text>
              {data.projects.map((project) => (
                <Pressable
                  key={project.projectId}
                  style={styles.row}
                  onPress={() => router.push({ pathname: '/projects/[id]', params: { id: project.projectId } })}
                >
                  <View style={styles.rowTop}>
                    <Text style={{ color: p.text, flex: 1 }} numberOfLines={1}>
                      {project.name}
                    </Text>
                    <Muted style={project.isOverdue ? { color: p.warning } : undefined}>
                      {project.percent}%{project.isOverdue ? t('common.overdueTail') : ''}
                    </Muted>
                  </View>
                  <ProgressBar percent={project.percent} />
                  {project.blocked || project.overdue ? (
                    <Muted>{[project.blocked ? t('common.blockedCount', { blocked: project.blocked }) : '', project.overdue ? t('analytics.overdueTasks', { overdue: project.overdue }) : ''].filter(Boolean).join(' · ')}</Muted>
                  ) : null}
                </Pressable>
              ))}
            </Card>
          ) : null}
          {data.agents?.length ? (
            <Card>
              <Text style={[styles.title, { color: p.text }]}>{t('analytics.agentWorkload')}</Text>
              {data.agents.map((agent) => (
                <View key={agent.agentId} style={styles.rowTop}>
                  <Text style={{ color: p.text, flex: 1 }} numberOfLines={1}>
                    {agent.name}
                  </Text>
                  <Muted>
                    {t('analytics.openAndRuns', { tasks: agent.openTasks, runs: agent.runs })}
                    {agent.failedRuns ? t('analytics.failedTail', { failed: agent.failedRuns }) : ''} · {formatUsd(agent.costUsd)}
                  </Muted>
                </View>
              ))}
            </Card>
          ) : null}
          {data.lowStock?.length ? (
            <Card>
              <Text style={[styles.title, { color: p.text }]}>{t('analytics.lowStock')}</Text>
              {data.lowStock.map((item) => (
                <Pressable
                  key={item.productId}
                  style={styles.rowTop}
                  onPress={() => router.push({ pathname: '/erp/products/[id]', params: { id: item.productId } })}
                >
                  <Text style={{ color: p.text, flex: 1 }} numberOfLines={1}>
                    {item.sku} {item.name}
                  </Text>
                  <Text style={{ color: p.warning, fontSize: 13 }}>
                    {formatQuantity(item.available, item.unit)} / {formatQuantity(item.reorderPoint, item.unit)}
                  </Text>
                </Pressable>
              ))}
            </Card>
          ) : null}
        </>
      ) : overview.isPending ? null : (
        <Empty title={t('common.loadFailed')} hint={t('common.pullToRetry')} />
      )}
    </ScrollView>
  );
}

function Kpi({ kpi, comparison, p }: { kpi: AnalyticsKpiDto; comparison: string; p: Palette }) {
  const change = describeChange(kpi.value, kpi.previousValue, kpi.isRatio);
  return (
    <View style={[styles.kpi, { backgroundColor: p.card, borderColor: p.border }]}>
      <Muted>{kpi.name}</Muted>
      <Text style={{ color: p.text, fontSize: 18, fontWeight: '600' }} numberOfLines={1} adjustsFontSizeToFit>
        {formatMetric(kpi.value, kpi.unit, kpi.currency)}
      </Text>
      <Text style={{ fontSize: 12, color: !change || change.up === null ? p.muted : change.up ? p.success : p.danger }} numberOfLines={3}>
        {change ? t('analytics.changeAgainst', { label: comparison, change: change.text }) : t('analytics.nothingToCompare')}
      </Text>
    </View>
  );
}

/** 简单柱状趋势：每个时间段一根柱子，按最大值等比缩放。 */
function Trend({ result, p }: { result: MetricResultDto; p: Palette }) {
  const max = Math.max(...result.points.map((pt) => pt.value ?? 0), 0);
  const first = result.points[0];
  const last = result.points[result.points.length - 1];
  return (
    <Card>
      <View style={styles.rowTop}>
        <Text style={[styles.title, { color: p.text, flex: 1 }]}>{result.name}</Text>
        <Text style={{ color: p.text, fontWeight: '600' }}>{formatMetric(result.total, result.unit, result.currency)}</Text>
      </View>
      <View style={styles.bars} accessibilityLabel={t('analytics.trendOf', { name: result.name })}>
        {result.points.map((pt) => (
          <View key={pt.date} style={styles.barSlot}>
            <View style={{ height: `${max > 0 ? Math.max(((pt.value ?? 0) / max) * 100, pt.value ? 2 : 0) : 0}%`, backgroundColor: p.primary, borderRadius: 2 }} />
          </View>
        ))}
      </View>
      {first && last ? (
        <View style={styles.rowTop}>
          <Muted style={{ flex: 1 }}>{formatDate(first.date)}</Muted>
          <Muted>{formatDate(last.date)}</Muted>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  chips: { gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpi: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  title: { fontSize: 15, fontWeight: '600', marginBottom: 4 },
  row: { gap: 6, paddingVertical: 4 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 2, marginVertical: 8 },
  barSlot: { flex: 1, height: '100%', justifyContent: 'flex-end' },
});
