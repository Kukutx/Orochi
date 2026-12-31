'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { toProblem, type SaveWorkflowRequest, type WorkflowDto, type WorkflowTriggerDto, type WorkflowTriggerKind } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { EditConflictAlert, isEditConflict, useEditVersion } from '@/components/app/edit-conflict';
import { useSession } from '@/components/app/session-provider';
import { Icons } from '@/components/icons';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes';
import { api } from '@/lib/api';
import { catalogQueries } from '@/lib/catalogs';
import { localTimeZone } from '@/lib/dates';
import { workflowTriggerKind } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';
import { cronPresets } from './describe';
import { freeKey, fromDraftSteps, toDraftStep, type DraftStep, type FieldErrors } from './draft';
import { FieldError, StepList } from './step-card';

interface Draft {
  name: string;
  description: string;
  isEnabled: boolean;
  trigger: WorkflowTriggerDto;
  steps: DraftStep[];
}

function toDraft(workflow?: WorkflowDto): Draft {
  if (!workflow) {
    return { name: '', description: '', isEnabled: true, trigger: { kind: 'manual' }, steps: [] };
  }

  return {
    name: workflow.name,
    description: workflow.description,
    isEnabled: workflow.isEnabled,
    trigger: { ...workflow.trigger },
    steps: workflow.steps.map(toDraftStep),
  };
}

/** 比较草稿是否改动过：uid 只是编辑期间的界面标识，不算内容。 */
const snapshot = (draft: Draft) => JSON.stringify(draft, (key, value: unknown) => (key === 'uid' ? undefined : value));

const triggerKinds = Object.keys(workflowTriggerKind) as WorkflowTriggerKind[];
const NO_PRESET = '__custom__';

export function WorkflowEditor({ workflow }: { workflow?: WorkflowDto }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { session } = useSession();
  const [draft, setDraft] = useState<Draft>(() => toDraft(workflow));
  const [errors, setErrors] = useState<FieldErrors>({});
  // 与草稿比较的基准：打开编辑器（或载入最新）时的内容。
  const [baseline, setBaseline] = useState(() => snapshot(draft));
  // 打开编辑器时的版本：后台刷新拿到别人保存的新版本后，不能用它悄悄覆盖对方的修改。
  const edit = useEditVersion(workflow, () => {
    const id = workflow!.id;
    return queryClient.fetchQuery({ queryKey: queryKeys.workflow(id), queryFn: ({ signal }) => api.workflows.get(id, signal), staleTime: 0 });
  });
  const catalog = useQuery({ queryKey: queryKeys.workflowCatalog, queryFn: ({ signal }) => api.workflows.catalog(signal) });
  const actions = useQuery(catalogQueries.actions());
  const agents = useQuery({ queryKey: queryKeys.agents, queryFn: ({ signal }) => api.agents.list(signal) });

  useUnsavedChangesGuard(snapshot(draft) !== baseline);

  const events = catalog.data?.events;
  const setTrigger = (patch: Partial<WorkflowTriggerDto>) => setDraft((d) => ({ ...d, trigger: { ...d.trigger, ...patch } }));

  const save = useMutation({
    mutationFn: (request: SaveWorkflowRequest) => (workflow ? api.workflows.update(workflow.id, request) : api.workflows.create(request)),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.workflows });
      toast.success(workflow ? t('common.saved') : t('workflows.created'));
      router.push(`/workflows/view?id=${saved.id}`);
    },
    meta: { handledError: isEditConflict },
    onError: (error) => {
      setErrors(toProblem(error).errors ?? {});
      // 期间被别人修改过：保留用户的草稿，由用户选择载入最新或仍然覆盖。
      edit.onError(error);
    },
  });

  const submit = () => {
    const local: FieldErrors = {};
    const payload = fromDraftSteps(draft.steps, 'steps', local);
    setErrors(local);
    if (Object.keys(local).length) {
      return;
    }

    const trigger: WorkflowTriggerDto =
      draft.trigger.kind === 'event'
        ? { kind: 'event', eventType: draft.trigger.eventType, filter: draft.trigger.filter || undefined }
        : draft.trigger.kind === 'schedule'
          ? { kind: 'schedule', cron: draft.trigger.cron, timeZone: draft.trigger.timeZone || 'UTC' }
          : draft.trigger.kind === 'webhook'
            ? { kind: 'webhook', filter: draft.trigger.filter || undefined }
            : { kind: 'manual' };
    save.mutate({
      name: draft.name,
      description: draft.description,
      isEnabled: draft.isEnabled,
      trigger,
      steps: payload,
      expectedUpdatedAt: edit.expected(),
    });
  };

  const ownerChanges = workflow && !(workflow.owner.kind === 'user' && workflow.owner.id === session?.user.id);
  const event = events?.find((e) => e.key === draft.trigger.eventType);

  return (
    <form
      className='grid gap-6'
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Card>
        <CardHeader>
          <CardTitle>{t('common.basicInfo')}</CardTitle>
        </CardHeader>
        <CardContent className='grid gap-4'>
          <div className='grid gap-2'>
            <Label htmlFor='wf-name'>{t('common.name')}</Label>
            <Input id='wf-name' value={draft.name} maxLength={100} required onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} placeholder={t('workflows.nameExample')} />
            <FieldError errors={errors} path='name' />
          </div>
          <div className='grid gap-2'>
            <Label htmlFor='wf-description'>{t('common.description')}</Label>
            <Textarea
              id='wf-description'
              rows={2}
              value={draft.description}
              onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
              placeholder={t('workflows.descriptionHint')}
            />
            <FieldError errors={errors} path='description' />
          </div>
          <label className='flex items-center gap-2 text-sm'>
            <input type='checkbox' className='accent-primary size-4' checked={draft.isEnabled} onChange={(e) => setDraft((d) => ({ ...d, isEnabled: e.target.checked }))} />
            {t('workflows.enabledHint')}
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('workflows.triggerKind')}</CardTitle>
          <CardDescription>{t('workflows.runsAsHint')}</CardDescription>
        </CardHeader>
        <CardContent className='grid gap-4'>
          <div className='flex flex-wrap gap-2'>
            {triggerKinds.map((kind) => (
              <Button
                key={kind}
                type='button'
                size='sm'
                variant={(draft.trigger.kind ?? 'manual') === kind ? 'default' : 'outline'}
                onClick={() => setTrigger(kind === 'schedule' && !draft.trigger.timeZone ? { kind, timeZone: localTimeZone() ?? 'UTC', cron: draft.trigger.cron ?? '0 9 * * *' } : { kind })}
              >
                {workflowTriggerKind[kind]}
              </Button>
            ))}
          </div>

          {draft.trigger.kind === 'event' ? (
            <>
              <div className='grid gap-2'>
                <Label>{t('workflows.event')}</Label>
                <Select value={draft.trigger.eventType ?? ''} onValueChange={(value) => setTrigger({ eventType: value })}>
                  <SelectTrigger className='w-full sm:w-96'>
                    <SelectValue placeholder={t('workflows.chooseEvent')} />
                  </SelectTrigger>
                  <SelectContent>
                    {events?.map((e) => (
                      <SelectItem key={e.key} value={e.key}>
                        {e.name} <span className='text-muted-foreground font-mono text-xs'>{e.key}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {event ? <p className='text-muted-foreground text-xs'>{event.description}</p> : null}
                <FieldError errors={errors} path='trigger.eventType' />
              </div>
              <div className='grid gap-2'>
                <Label htmlFor='wf-filter'>{t('workflows.filterCondition')}</Label>
                <Input
                  id='wf-filter'
                  className='font-mono'
                  value={draft.trigger.filter ?? ''}
                  onChange={(e) => setTrigger({ filter: e.target.value })}
                  placeholder={t('workflows.eventFilterExample')}
                />
                <FieldError errors={errors} path='trigger.filter' />
              </div>
            </>
          ) : null}

          {draft.trigger.kind === 'schedule' ? (
            <div className='grid gap-4 sm:grid-cols-3'>
              <div className='grid gap-2'>
                <Label>{t('common.frequent')}</Label>
                <Select value={cronPresets.some((p) => p.cron === draft.trigger.cron) ? draft.trigger.cron : NO_PRESET} onValueChange={(value) => value !== NO_PRESET && setTrigger({ cron: value })}>
                  <SelectTrigger className='w-full'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {cronPresets.map((p) => (
                      <SelectItem key={p.cron} value={p.cron}>
                        {p.label}
                      </SelectItem>
                    ))}
                    <SelectItem value={NO_PRESET}>{t('workflows.custom')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className='grid gap-2'>
                <Label htmlFor='wf-cron'>{t('workflows.cron')}</Label>
                <Input id='wf-cron' className='font-mono' value={draft.trigger.cron ?? ''} onChange={(e) => setTrigger({ cron: e.target.value })} />
                <FieldError errors={errors} path='trigger.cron' />
              </div>
              <div className='grid gap-2'>
                <Label htmlFor='wf-tz'>{t('settings.timeZone')}</Label>
                <Input id='wf-tz' value={draft.trigger.timeZone ?? ''} onChange={(e) => setTrigger({ timeZone: e.target.value })} placeholder='Asia/Shanghai' />
                <FieldError errors={errors} path='trigger.timeZone' />
              </div>
            </div>
          ) : null}

          {draft.trigger.kind === 'webhook' ? (
            <>
              <p className='text-muted-foreground text-sm'>
                {t('workflows.webhookSaveHint')}
              </p>
              <div className='grid gap-2'>
                <Label htmlFor='wf-webhook-filter'>{t('workflows.filterCondition')}</Label>
                <Input
                  id='wf-webhook-filter'
                  className='font-mono'
                  value={draft.trigger.filter ?? ''}
                  onChange={(e) => setTrigger({ filter: e.target.value })}
                  placeholder={t('workflows.webhookFilterExample')}
                />
                <FieldError errors={errors} path='trigger.filter' />
              </div>
            </>
          ) : null}

          {(draft.trigger.kind ?? 'manual') === 'manual' ? (
            <p className='text-muted-foreground text-sm'>{t('workflows.manualHint')}</p>
          ) : null}
        </CardContent>
      </Card>

      <div className='grid gap-4'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <h2 className='text-lg font-semibold'>{t('nouns.steps')}</h2>
          <FieldError errors={errors} path='steps' />
        </div>
        <StepList
          drafts={draft.steps}
          path='steps'
          depth={0}
          before={[]}
          loop={false}
          ctx={{ trigger: draft.trigger, events, actions: actions.data, agents: agents.data, errors, newKey: () => freeKey(draft.steps) }}
          onChange={(steps: DraftStep[]) => setDraft((d) => ({ ...d, steps }))}
        />
      </div>

      {ownerChanges ? (
        <Alert>
          <Icons.info className='size-4' />
          <AlertDescription>
            {t('workflows.runsAsOther', { name: workflow.owner.name ?? t('workflows.someoneElse') })}
          </AlertDescription>
        </Alert>
      ) : null}

      <EditConflictAlert
        edit={edit}
        subject={t('nouns.workflow')}
        onLoadLatest={(latest) => {
          const next = toDraft(latest);
          setDraft(next);
          setBaseline(snapshot(next));
          setErrors({});
        }}
        onOverwrite={submit}
        disabled={save.isPending}
      />

      <div className='flex justify-end gap-2'>
        {/* 有未保存的修改时，后退会先弹出确认框。 */}
        <Button type='button' variant='outline' onClick={() => router.back()}>
          {t('common.cancel')}
        </Button>
        <Button type='submit' disabled={save.isPending || edit.conflict || draft.steps.length === 0}>
          {workflow ? t('common.save') : t('common.create')}
        </Button>
      </div>
    </form>
  );
}
