'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { t } from '@ainative/i18n';
import { DetailState } from '@/components/app/query-state';
import { RestrictedNote } from '@/components/app/restricted-note';
import { useConfirm } from '@/components/app/confirm-provider';
import { useSession } from '@/components/app/session-provider';
import { StatusBadge } from '@/components/app/status-badge';
import { ValueRow } from '@/components/app/info-row';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RunSteps } from '@/features/workflows/run-steps';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { api } from '@/lib/api';
import { formatTime, workflowRunStatus, workflowTriggerKind } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

const active = new Set(['queued', 'running', 'waiting']);

function WorkflowRunDetail() {
  const id = useSearchParams().get('id') ?? '';
  const { can } = useSession();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  // 运行进度通过实时通道推送（workflow_run 变化），这里不需要轮询。
  const detail = useQuery({ queryKey: queryKeys.workflowRun(id), queryFn: ({ signal }) => api.workflows.run(id, signal), enabled: !!id });
  const cancel = useMutation({
    mutationFn: () => api.workflows.cancel(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.workflowRun(id) }),
  });

  useDocumentTitle(detail.data ? t('workflows.runOf', { name: detail.data.summary.workflowName }) : t('nouns.workflowRun'));

  if (!detail.data) {
    return <DetailState id={id} query={detail} subject={t('nouns.workflowRun')} back={{ href: '/workflows', label: t('common.automation') }} />;
  }

  const run = detail.data;
  const { summary } = run;

  return (
    <div className='space-y-6 p-6'>
      <Link href={`/workflows/view?id=${summary.workflowId}`} className='text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm'>
        <Icons.chevronLeft className='size-4' />
        {summary.workflowName}
      </Link>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div className='flex flex-wrap items-center gap-3'>
          <h1 className='text-2xl font-semibold tracking-tight'>
            {summary.workflowName}
            <span className='text-muted-foreground'> {t('workflows.runTail')}</span>
          </h1>
          <StatusBadge meta={workflowRunStatus[summary.status]} />
        </div>
        {active.has(summary.status) && can('workflows.run') ? (
          <Button variant='outline' disabled={cancel.isPending} onClick={() =>
              void confirm({ title: t('workflows.cancelRunTitle'), description: t('workflows.cancelRunHint'), confirmLabel: t('workflows.cancelRun'), cancelLabel: t('workflows.keepRunning') }).then(
                (ok) => ok && cancel.mutate(),
              )
            }>
            {t('workflows.cancelRun')}
          </Button>
        ) : null}
      </div>
      <div className='grid gap-6 lg:grid-cols-3'>
        <Card className='min-w-0 lg:col-span-2'>
          <CardHeader>
            <CardTitle>{t('nouns.steps')}</CardTitle>
          </CardHeader>
          <CardContent className='space-y-5'>
            {summary.contentHidden ? (
              <RestrictedNote>{t('workflows.restricted')}</RestrictedNote>
            ) : null}
            <RunSteps run={run} />
          </CardContent>
        </Card>
        <div className='space-y-6'>
          <Card>
            <CardHeader>
              <CardTitle>{t('common.overview')}</CardTitle>
            </CardHeader>
            <CardContent className='space-y-2 text-sm'>
              <ValueRow label={t('workflows.trigger')} value={summary.eventType ? `${workflowTriggerKind[summary.triggerKind]} · ${summary.eventType}` : workflowTriggerKind[summary.triggerKind]} />
              <ValueRow label={t('workflows.startedBy')} value={summary.triggeredBy.name ?? '—'} />
              <ValueRow label={t('workflows.runsAs')} value={`${run.owner.name ?? '—'}${run.owner.kind === 'agent' ? t('common.agentSuffix') : ''}`} />
              <ValueRow label={t('workflows.version')} value={run.workflowVersion} />
              <ValueRow label={t('common.progress')} value={`${Math.min(summary.currentStep, summary.stepCount)} / ${summary.stepCount}`} />
              <ValueRow label={t('workflows.createdAt')} value={formatTime(summary.createdAt)} />
              <ValueRow label={t('common.startedAt')} value={formatTime(summary.startedAt)} />
              <ValueRow label={t('common.finishedAt')} value={formatTime(summary.finishedAt)} />
              {summary.error ? <p className='text-destructive pt-2 whitespace-pre-wrap'>{summary.error}</p> : null}
            </CardContent>
          </Card>
          {summary.contentHidden ? null : (
            <Card>
              <CardHeader>
                <CardTitle>{t('workflows.triggerData')}</CardTitle>
              </CardHeader>
              <CardContent className='grid gap-3'>
                <pre className='bg-muted max-h-72 overflow-auto rounded-md p-3 font-mono text-xs'>{JSON.stringify(run.trigger ?? {}, null, 2)}</pre>
                {run.input && Object.keys(run.input as object).length ? (
                  <>
                    <p className='text-sm font-medium'>{t('workflows.input')}</p>
                    <pre className='bg-muted max-h-72 overflow-auto rounded-md p-3 font-mono text-xs'>{JSON.stringify(run.input, null, 2)}</pre>
                  </>
                ) : null}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}


export default function WorkflowRunPage() {
  return (
    <Suspense>
      <WorkflowRunDetail />
    </Suspense>
  );
}
