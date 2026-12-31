'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import type { AnalyticsOverviewDto, AnalyticsRange, MetricDefinitionDto } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState } from '@/components/app/query-state';
import { StatusBadge } from '@/components/app/status-badge';
import { useSession } from '@/components/app/session-provider';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AnalyticsNav } from '@/features/analytics/analytics-nav';
import { defaultInterval, formatMetric, rangeLabels } from '@/features/analytics/format';
import { KpiCard, MetricChart, RangeSelect, useMetricCatalog, useMetricQuery } from '@/features/analytics/metric-view';
import { api } from '@/lib/api';
import { formatDate, formatQuantity, formatTotals, formatUsd, projectStatus } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';

/** 概览里的趋势图，按可用性依次取前四个。 */
const TREND_METRICS = ['crm.deals_won', 'erp.sales_shipped', 'tasks.completed', 'ai.cost', 'agents.runs', 'workflows.runs'];

export default function AnalyticsOverviewPage() {
  const [range, setRange] = useState<AnalyticsRange>('this_month');
  const overview = useQuery({
    queryKey: queryKeys.analyticsOverview(range),
    queryFn: ({ signal }) => api.analytics.overview(undefined, undefined, range, undefined, signal),
    staleTime: 60_000,
  });
  const catalog = useMetricCatalog();
  const trends = TREND_METRICS.map((key) => catalog.data?.find((m) => m.key === key))
    .filter((m): m is MetricDefinitionDto => !!m)
    .slice(0, 4);

  return (
    <div className='space-y-6 p-6'>
      <PageHeader
        title={t('common.analytics')}
        description={
          overview.data
            ? t('analytics.overviewBasis', { range: rangeLabels[range], from: formatDate(overview.data.from), to: formatDate(overview.data.to), timeZone: overview.data.timeZone })
            : t('analytics.overviewHint')
        }
        actions={<RangeSelect value={range} onChange={setRange} />}
      />
      <AnalyticsNav />
      {overview.isPending ? (
        <div className='grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4'>
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className='h-24' />
          ))}
        </div>
      ) : overview.data ? (
        <>
          <div className='grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4'>
            {overview.data.kpis.map((kpi) => (
              <KpiCard key={kpi.metric} kpi={kpi} range={range} />
            ))}
          </div>
          {trends.length ? (
            <div className='grid gap-4 lg:grid-cols-2'>
              {trends.map((metric) => (
                <TrendCard key={metric.key} metric={metric} range={range} />
              ))}
            </div>
          ) : null}
          <Sections overview={overview.data} />
        </>
      ) : overview.isError ? (
        <ErrorState query={overview} />
      ) : null}
    </div>
  );
}

function TrendCard({ metric, range }: { metric: MetricDefinitionDto; range: AnalyticsRange }) {
  const query = useMetricQuery({ metric: metric.key, range, interval: defaultInterval(range), compare: false });
  return (
    <Card className='min-w-0'>
      <CardHeader className='flex flex-row items-start justify-between gap-2'>
        <div className='space-y-1'>
          <CardTitle className='text-sm font-medium'>
            <Link href={`/analytics/explore?metric=${encodeURIComponent(metric.key)}&range=${range}`} className='hover:underline'>
              {metric.name}
            </Link>
          </CardTitle>
          <p className='text-2xl font-semibold tabular-nums'>{query.data ? formatMetric(query.data.total, query.data.unit, query.data.currency) : '—'}</p>
        </div>
        {query.data && query.data.currencies.length > 1 ? (
          <span className='text-muted-foreground text-xs'>{t('analytics.alsoOther', { amounts: query.data.currencies.filter((c) => c !== query.data?.currency).join(t('common.listSeparator')) })}</span>
        ) : null}
      </CardHeader>
      <CardContent>{query.data ? <MetricChart result={query.data} chart={metric.unit === 'count' ? 'bar' : 'line'} height={180} /> : <Skeleton className='h-44' />}</CardContent>
    </Card>
  );
}

function Sections({ overview }: { overview: AnalyticsOverviewDto }) {
  const { session } = useSession();
  return (
    <div className='grid gap-4 xl:grid-cols-2'>
      {overview.pipeline ? (
        <Card className='min-w-0'>
          <CardHeader>
            <CardTitle className='text-sm font-medium'>{t('analytics.funnelOpen')}</CardTitle>
          </CardHeader>
          <CardContent className='space-y-3'>
            {overview.pipeline.map((stage) => {
              const max = Math.max(...(overview.pipeline ?? []).map((s) => s.deals), 1);
              return (
                <div key={stage.stageId} className='space-y-1'>
                  <div className='flex items-baseline justify-between gap-2 text-sm'>
                    <span>
                      {stage.name}
                      <span className='text-muted-foreground ml-2 text-xs'>{stage.probability}%</span>
                    </span>
                    <span className='text-muted-foreground text-xs tabular-nums'>
                      {t('analytics.dealsAndAmounts', { deals: stage.deals, amounts: formatTotals(stage.amounts, session?.tenant.defaultCurrency ?? '', true) })}
                    </span>
                  </div>
                  <div className='bg-muted h-2 overflow-hidden rounded-full'>
                    <div className='bg-primary h-full rounded-full' style={{ width: `${(stage.deals / max) * 100}%` }} />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}
      {overview.projects ? (
        <Card className='min-w-0'>
          <CardHeader>
            <CardTitle className='text-sm font-medium'>{t('analytics.projectProgress')}</CardTitle>
          </CardHeader>
          <CardContent>
            {overview.projects.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('nouns.project')}</TableHead>
                    <TableHead className='w-32'>{t('common.progress')}</TableHead>
                    <TableHead className='text-right'>{t('analytics.openTasks')}</TableHead>
                    <TableHead className='text-right'>{t('common.targetDate')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {overview.projects.map((project) => (
                    <TableRow key={project.projectId}>
                      <TableCell className='max-w-48'>
                        <Link href={`/projects/view?id=${project.projectId}`} className='block truncate hover:underline'>
                          {project.name}
                        </Link>
                        <StatusBadge meta={projectStatus[project.status]} />
                      </TableCell>
                      <TableCell>
                        <div className='bg-muted h-1.5 overflow-hidden rounded-full'>
                          <div className='bg-primary h-full rounded-full' style={{ width: `${project.percent}%` }} />
                        </div>
                        <span className='text-muted-foreground text-xs tabular-nums'>{project.percent}%</span>
                      </TableCell>
                      <TableCell className='text-right text-xs tabular-nums'>
                        {project.openTasks}
                        {project.blocked ? <span className='text-destructive block'>{t('common.blockedCount', { blocked: project.blocked })}</span> : null}
                        {project.overdue ? <span className='block text-warning'>{t('common.overdueCount', { overdue: project.overdue })}</span> : null}
                      </TableCell>
                      <TableCell className={cn('text-right text-xs', project.isOverdue && 'text-destructive')}>{formatDate(project.targetDate)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className='text-muted-foreground text-sm'>{t('analytics.noProjects')}</p>
            )}
          </CardContent>
        </Card>
      ) : null}
      {overview.agents ? (
        <Card className='min-w-0'>
          <CardHeader>
            <CardTitle className='text-sm font-medium'>{t('analytics.agentWorkload')}</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('nouns.agent')}</TableHead>
                  <TableHead className='text-right'>{t('analytics.toDo')}</TableHead>
                  <TableHead className='text-right'>{t('analytics.runs')}</TableHead>
                  <TableHead className='text-right'>{t('analytics.failedRuns')}</TableHead>
                  <TableHead className='text-right'>{t('common.cost')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {overview.agents.map((agent) => (
                  <TableRow key={agent.agentId}>
                    <TableCell className='max-w-48'>
                      <Link href={`/agents/view?id=${agent.agentId}`} className='block truncate hover:underline'>
                        {agent.name}
                      </Link>
                      <span className='text-muted-foreground block truncate text-xs'>{agent.title}</span>
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>{agent.openTasks}</TableCell>
                    <TableCell className='text-right tabular-nums'>{agent.runs}</TableCell>
                    <TableCell className={cn('text-right tabular-nums', agent.failedRuns > 0 && 'text-destructive')}>{agent.failedRuns}</TableCell>
                    <TableCell className='text-right tabular-nums'>{formatUsd(agent.costUsd)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}
      {overview.lowStock ? (
        <Card className='min-w-0'>
          <CardHeader>
            <CardTitle className='text-sm font-medium'>{t('analytics.lowStock')}</CardTitle>
          </CardHeader>
          <CardContent>
            {overview.lowStock.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('nouns.product')}</TableHead>
                    <TableHead className='text-right'>{t('common.availableStock')}</TableHead>
                    <TableHead className='text-right'>{t('common.reorderPoint')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {overview.lowStock.map((item) => (
                    <TableRow key={item.productId}>
                      <TableCell className='max-w-56'>
                        <Link href={`/erp/products/view?id=${item.productId}`} className='block truncate hover:underline'>
                          <span className='text-muted-foreground mr-2 font-mono text-xs'>{item.sku}</span>
                          {item.name}
                        </Link>
                      </TableCell>
                      <TableCell className='text-right text-warning tabular-nums'>{formatQuantity(item.available, item.unit)}</TableCell>
                      <TableCell className='text-muted-foreground text-right tabular-nums'>{formatQuantity(item.reorderPoint, item.unit)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className='text-muted-foreground text-sm'>{t('analytics.stockOk')}</p>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
