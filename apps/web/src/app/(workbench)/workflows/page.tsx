'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { WorkflowRunStatus } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { Pager } from '@/components/app/pager';
import { ErrorState } from '@/components/app/query-state';
import { useSession } from '@/components/app/session-provider';
import { StatusBadge } from '@/components/app/status-badge';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { describeTrigger } from '@/features/workflows/describe';
import { RunWorkflowButton } from '@/features/workflows/run-workflow-dialog';
import { WorkflowRunTable } from '@/features/workflows/workflow-run-table';
import { pickOption, useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { formatTime, workflowRunStatus, workflowTriggerKind } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

const PAGE_SIZE = 20;
const ALL = '__all__';

export default function WorkflowsPage() {
  return (
    <Suspense>
      <Workflows />
    </Suspense>
  );
}

function Workflows() {
  const { can } = useSession();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useUrlState({ runStatus: '', page: 1 });
  const page = filters.page;
  const runStatus: WorkflowRunStatus | undefined = pickOption(filters.runStatus, workflowRunStatus);
  const workflows = useQuery({ queryKey: queryKeys.workflows, queryFn: ({ signal }) => api.workflows.list(signal) });
  const catalog = useQuery({ queryKey: queryKeys.workflowCatalog, queryFn: ({ signal }) => api.workflows.catalog(signal) });
  const runs = useQuery({
    queryKey: queryKeys.workflowRuns({ status: runStatus, page }),
    queryFn: ({ signal }) => api.workflows.runs(undefined, runStatus, page, PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });
  const setEnabled = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => api.workflows.setEnabled(id, { enabled }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.workflows }),
  });
  const manage = can('workflows.manage');
  const run = can('workflows.run');

  return (
    <div className='space-y-6 p-6'>
      <PageHeader
        title={t('common.automation')}
        description={t('workflows.intro')}
        actions={
          manage ? (
            <Button asChild>
              <Link href='/workflows/edit'>
                <Icons.add className='size-4' />
                {t('workflows.new')}
              </Link>
            </Button>
          ) : null
        }
      />
      {workflows.isPending ? (
        <Skeleton className='h-48 w-full' />
      ) : workflows.isError && !workflows.data ? (
        <ErrorState query={workflows} />
      ) : workflows.data?.length ? (
        <Card>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('common.name')}</TableHead>
                  <TableHead>{t('workflows.trigger')}</TableHead>
                  <TableHead className='text-right'>{t('nouns.steps')}</TableHead>
                  <TableHead>{t('workflows.lastRun')}</TableHead>
                  <TableHead>{t('workflows.nextRun')}</TableHead>
                  <TableHead>{t('common.status')}</TableHead>
                  <TableHead className='text-right'>{t('common.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {workflows.data.map((w) => (
                  <TableRow key={w.id}>
                    <TableCell className='max-w-xs'>
                      <Link href={`/workflows/view?id=${w.id}`} className='font-medium hover:underline'>
                        {w.name}
                      </Link>
                      {w.description ? <p className='text-muted-foreground line-clamp-1 text-xs'>{w.description}</p> : null}
                    </TableCell>
                    <TableCell className='max-w-xs'>
                      <p className='text-sm'>{workflowTriggerKind[w.trigger.kind ?? 'manual']}</p>
                      {w.trigger.kind && w.trigger.kind !== 'manual' ? (
                        <p className='text-muted-foreground line-clamp-1 text-xs'>{describeTrigger(w.trigger, catalog.data?.events)}</p>
                      ) : null}
                    </TableCell>
                    <TableCell className='text-right'>{w.steps.length}</TableCell>
                    <TableCell>
                      {w.lastRun ? (
                        <Link href={`/workflows/run?id=${w.lastRun.id}`} className='flex items-center gap-2'>
                          <StatusBadge meta={workflowRunStatus[w.lastRun.status]} />
                          <span className='text-muted-foreground text-xs'>{formatTime(w.lastRun.createdAt)}</span>
                        </Link>
                      ) : (
                        <span className='text-muted-foreground text-xs'>{t('workflows.neverRun')}</span>
                      )}
                    </TableCell>
                    <TableCell className='text-muted-foreground text-xs'>{w.nextRunAt ? formatTime(w.nextRunAt) : '—'}</TableCell>
                    <TableCell>
                      {manage ? (
                        <Button
                          size='sm'
                          variant='ghost'
                          disabled={setEnabled.isPending}
                          onClick={() => setEnabled.mutate({ id: w.id, enabled: !w.isEnabled })}
                          title={w.isEnabled ? t('workflows.clickToDisable') : t('workflows.clickToEnable')}
                        >
                          <Badge variant={w.isEnabled ? 'success' : 'outline'}>{w.isEnabled ? t('common.enabled') : t('common.disabled')}</Badge>
                        </Button>
                      ) : (
                        <Badge variant={w.isEnabled ? 'success' : 'outline'}>{w.isEnabled ? t('common.enabled') : t('common.disabled')}</Badge>
                      )}
                    </TableCell>
                    <TableCell className='text-right'>
                      <div className='flex justify-end gap-2'>
                        {run ? <RunWorkflowButton workflow={w} /> : null}
                        {manage ? (
                          <Button size='sm' variant='ghost' asChild>
                            <Link href={`/workflows/edit?id=${w.id}`}>{t('common.edit')}</Link>
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : (
        <EmptyState title={t('workflows.none')} description={t('workflows.noneHint')}>
          {manage ? (
            <Button asChild>
              <Link href='/workflows/edit'>{t('workflows.new')}</Link>
            </Button>
          ) : null}
        </EmptyState>
      )}

      {runs.data?.items.length || runStatus ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('workflows.recentRuns')}</CardTitle>
            <CardAction>
              <Select value={runStatus ?? ALL} onValueChange={(v) => setFilters({ runStatus: v === ALL ? '' : v, page: 1 })}>
                <SelectTrigger className='min-w-28' size='sm' aria-label={t('workflows.filterByRunStatus')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t('common.anyStatus')}</SelectItem>
                  {Object.entries(workflowRunStatus).map(([key, meta]) => (
                    <SelectItem key={key} value={key}>
                      {meta.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardAction>
          </CardHeader>
          <CardContent>
            {runs.data?.items.length ? (
              <>
                <WorkflowRunTable runs={runs.data.items} />
                <Pager page={page} pageSize={PAGE_SIZE} total={runs.data.total} onChange={(next) => setFilters({ page: next })} />
              </>
            ) : (
              <p className='text-muted-foreground py-6 text-center text-sm'>{runs.isPending ? t('common.loadingDots') : t('workflows.noRunsWithStatus')}</p>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
