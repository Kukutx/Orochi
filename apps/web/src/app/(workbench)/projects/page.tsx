'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ProjectStatus } from '@ainative/api-client';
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
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ProgressBar } from '@/features/projects/progress-bar';
import { ProjectFormDialog } from '@/features/projects/project-form-dialog';
import { pickOption, useSearchText, useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { formatDate, projectStatus } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

const PAGE_SIZE = 50;
const OPEN = 'open';
const ALL = 'all';

export default function ProjectsPage() {
  return (
    <Suspense>
      <Projects />
    </Suspense>
  );
}

function Projects() {
  const { can } = useSession();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [filters, setFilters] = useUrlState({ q: '', status: OPEN, page: 1 });
  const { q: term, page } = filters;
  const status: ProjectStatus | undefined = pickOption(filters.status, projectStatus);
  const filter = status ?? (filters.status === ALL ? ALL : OPEN);
  const [search, setSearch] = useSearchText(term, (q) => setFilters({ q, page: 1 }));
  const projects = useQuery({
    queryKey: queryKeys.projects({ search: term, filter, page }),
    queryFn: ({ signal }) => api.projects.list(term || undefined, status, filter === OPEN, page, PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <div className='space-y-6 p-6'>
      <PageHeader
        title={t('nouns.projects')}
        description={t('projects.intro')}
        actions={
          <>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('projects.search')}
              aria-label={t('projects.search')}
              className='w-48'
            />
            <Select
              value={filter}
              onValueChange={(v) => setFilters({ status: v, page: 1 })}
            >
              <SelectTrigger className='min-w-32'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={OPEN}>{t('projects.notClosed')}</SelectItem>
                <SelectItem value={ALL}>{t('common.all')}</SelectItem>
                {Object.entries(projectStatus).map(([key, meta]) => (
                  <SelectItem key={key} value={key}>
                    {meta.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {can('projects.manage') ? (
              <Button onClick={() => setCreating(true)}>
                <Icons.add />
                {t('projects.new')}
              </Button>
            ) : null}
          </>
        }
      />
      {projects.isPending ? (
        <Skeleton className='h-48 w-full' />
      ) : projects.isError && !projects.data ? (
        <ErrorState query={projects} />
      ) : projects.data?.items.length ? (
        <Card>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('nouns.project')}</TableHead>
                  <TableHead>{t('common.status')}</TableHead>
                  <TableHead className='w-64'>{t('common.progress')}</TableHead>
                  <TableHead>{t('common.owner')}</TableHead>
                  <TableHead>{t('common.targetDate')}</TableHead>
                  <TableHead className='text-right'>{t('nouns.milestones')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {projects.data.items.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className='max-w-xs'>
                      <Link href={`/projects/view?id=${p.id}`} className='font-medium hover:underline'>
                        {p.name}
                      </Link>
                      {p.description ? <p className='text-muted-foreground line-clamp-1 text-xs'>{p.description}</p> : null}
                    </TableCell>
                    <TableCell>
                      <StatusBadge meta={projectStatus[p.status]} />
                    </TableCell>
                    <TableCell>
                      <ProgressBar progress={p.progress} compact />
                    </TableCell>
                    <TableCell className='text-muted-foreground'>
                      {p.lead?.name ?? '—'}
                      {p.lead?.kind === 'agent' ? <span className='ml-1 text-xs'>{t('common.agentSuffix')}</span> : null}
                    </TableCell>
                    <TableCell className='text-muted-foreground'>
                      {formatDate(p.targetDate)}
                      {p.isOverdue ? (
                        <Badge variant='destructive' className='ml-2'>
                          {t('common.overdue')}
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>{p.milestoneCount}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={page} pageSize={PAGE_SIZE} total={projects.data.total} onChange={(next) => setFilters({ page: next })} />
          </CardContent>
        </Card>
      ) : (
        <EmptyState
          title={term || filter !== OPEN ? t('projects.noMatch') : t('projects.none')}
          description={term || filter !== OPEN ? t('common.tryOtherFilters') : t('projects.noneHint')}
        />
      )}
      <ProjectFormDialog open={creating} onOpenChange={setCreating} onSaved={(id) => router.push(`/projects/view?id=${id}`)} />
    </div>
  );
}
