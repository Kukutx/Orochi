'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { ApprovalDto } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState } from '@/components/app/query-state';
import { RawKeyTooltip } from '@/components/app/raw-key';
import { RestrictedNote } from '@/components/app/restricted-note';
import { useSession } from '@/components/app/session-provider';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ActionSubject } from '@/features/objects/action-subject';
import { useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { approvalStatus, formatTime } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

export default function ApprovalsPage() {
  return (
    <Suspense>
      <Approvals />
    </Suspense>
  );
}

function Approvals() {
  const [filters, setFilters] = useUrlState({ tab: 'pending' });
  const tab = filters.tab === 'all' ? 'all' : 'pending';
  const status = tab === 'pending' ? 'pending' : undefined;
  const approvals = useQuery({
    queryKey: queryKeys.approvals(status),
    queryFn: ({ signal }) => api.approvals.list(status, signal),
  });

  return (
    <div className='space-y-6 p-6'>
      <PageHeader
        title={t('nouns.approvals')}
        description={t('approvals.intro')}
        actions={
          <Tabs value={tab} onValueChange={(v) => setFilters({ tab: v })}>
            <TabsList>
              <TabsTrigger value='pending'>{t('approvals.pending')}</TabsTrigger>
              <TabsTrigger value='all'>{t('approvals.all')}</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />
      {approvals.isPending ? (
        <Skeleton className='h-48 w-full' />
      ) : approvals.isError && !approvals.data ? (
        <ErrorState query={approvals} />
      ) : approvals.data?.length ? (
        <div className='grid gap-4'>
          {approvals.data.map((approval) => (
            <ApprovalCard key={approval.id} approval={approval} />
          ))}
        </div>
      ) : (
        <EmptyState title={tab === 'pending' ? t('approvals.nonePending') : t('approvals.none')} />
      )}
    </div>
  );
}

function ApprovalCard({ approval }: { approval: ApprovalDto }) {
  const { can } = useSession();
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const decide = useMutation({
    mutationFn: (approve: boolean) => api.approvals.decide(approval.id, { approve, note: note.trim() || undefined }),
    onSuccess: (decided, approve) => {
      if (!approve) {
        toast.success(t('approvals.rejected'));
      } else if (decided.executionError) {
        toast.warning(t('approvals.approvedButFailed', { error: decided.executionError }));
      } else {
        toast.success(t('approvals.approvedAndRun'));
      }

      return queryClient.invalidateQueries({ queryKey: ['approvals'] });
    },
  });
  const pending = approval.status === 'pending';

  return (
    <Card>
      <CardHeader className='flex flex-row flex-wrap items-start justify-between gap-2'>
        <div className='space-y-1'>
          <CardTitle>
            <RawKeyTooltip value={approval.actionKey}>
              <span tabIndex={0}>{approval.actionTitle}</span>
            </RawKeyTooltip>
          </CardTitle>
          <p className='text-muted-foreground text-xs'>
            {t('approvals.requestedBy', { name: approval.requestedBy.name ?? t('common.system'), time: formatTime(approval.createdAt) })}
          </p>
        </div>
        <StatusBadge meta={approvalStatus[approval.status]} />
      </CardHeader>
      <CardContent className='space-y-4 text-sm'>
        {approval.rationale ? (
          <div>
            <p className='text-muted-foreground mb-1 text-xs'>{t('approvals.reason')}</p>
            <p className='whitespace-pre-wrap'>{approval.rationale}</p>
          </div>
        ) : null}
        {approval.contentHidden ? (
          <RestrictedNote>{t('approvals.restricted')}</RestrictedNote>
        ) : (
          <>
            {approval.actionKey.startsWith('objects.') ? <ActionSubject input={approval.input} /> : null}
            <div>
              <p className='text-muted-foreground mb-1 text-xs'>{t('common.arguments')}</p>
              <pre className='bg-muted max-h-64 overflow-auto rounded-md p-3 font-mono text-xs'>{JSON.stringify(approval.input, null, 2)}</pre>
            </div>
          </>
        )}
        <div className='text-muted-foreground flex flex-wrap gap-4 text-xs'>
          {/* 执行过程同样是隐藏的，点进去什么也看不到。 */}
          {approval.runId && !approval.contentHidden ? (
            <Link href={`/runs/view?id=${approval.runId}`} className='underline'>
              {t('approvals.seeRun')}
            </Link>
          ) : null}
          {approval.workItemId ? (
            <Link href={`/tasks/view?id=${approval.workItemId}`} className='underline'>
              {t('approvals.linkedTask')}
            </Link>
          ) : null}
        </div>
        {pending && !approval.contentHidden && can('approvals.decide') ? (
          <div className='space-y-2'>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('approvals.notePlaceholder')} rows={2} aria-label={t('approvals.note')} />
            <div className='flex gap-2'>
              <Button disabled={decide.isPending} onClick={() => decide.mutate(true)}>
                {t('approvals.approve')}
              </Button>
              <Button variant='outline' disabled={decide.isPending} onClick={() => decide.mutate(false)}>
                {t('approvals.reject')}
              </Button>
            </div>
          </div>
        ) : null}
        {!pending ? (
          <div className='space-y-1 border-t pt-3'>
            <p className='text-muted-foreground text-xs'>{t('approvals.decidedAt', { time: formatTime(approval.decidedAt) })}</p>
            {approval.decisionNote ? <p>{t('approvals.noteLine', { note: approval.decisionNote })}</p> : null}
            {approval.executionError ? <p className='text-destructive'>{t('approvals.failedLine', { error: approval.executionError })}</p> : null}
            {approval.result !== undefined && approval.result !== null ? (
              <pre className='bg-muted max-h-48 overflow-auto rounded-md p-3 font-mono text-xs'>{JSON.stringify(approval.result, null, 2)}</pre>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
