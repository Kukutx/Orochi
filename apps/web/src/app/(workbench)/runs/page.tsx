'use client';

import { Suspense } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { t } from '@ainative/i18n';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { Pager } from '@/components/app/pager';
import { ErrorState } from '@/components/app/query-state';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { RunTable } from '@/features/runs/run-table';
import { useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

const ALL = '__all__';
const PAGE_SIZE = 30;

export default function RunsPage() {
  return (
    <Suspense>
      <Runs />
    </Suspense>
  );
}

function Runs() {
  const [{ agent, page }, setFilters] = useUrlState({ agent: '', page: 1 });
  const filter = agent || undefined;
  const agents = useQuery({ queryKey: queryKeys.agents, queryFn: ({ signal }) => api.agents.list(signal) });
  const runs = useQuery({
    queryKey: [...queryKeys.runs(filter), page],
    queryFn: ({ signal }) => api.runs.list(filter, page, PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <div className='space-y-6 p-6'>
      <PageHeader
        title={t('nouns.runs')}
        description={t('runs.intro')}
        actions={
          <Select
            value={agent || ALL}
            onValueChange={(value) => setFilters({ agent: value === ALL ? '' : value, page: 1 })}
          >
            <SelectTrigger className='min-w-48' aria-label={t('runs.filterByAgent')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('runs.allAgents')}</SelectItem>
              {agents.data?.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      {runs.isPending ? (
        <Skeleton className='h-64 w-full' />
      ) : runs.isError && !runs.data ? (
        <ErrorState query={runs} />
      ) : runs.data?.items.length ? (
        <Card>
          <CardContent>
            <RunTable runs={runs.data.items} />
            <Pager page={page} pageSize={PAGE_SIZE} total={runs.data.total} onChange={(next) => setFilters({ page: next })} />
          </CardContent>
        </Card>
      ) : (
        <EmptyState title={t('agents.noRuns')} description={t('runs.noneHint')} />
      )}
    </div>
  );
}
