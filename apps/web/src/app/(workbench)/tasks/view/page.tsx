'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UpdateWorkItemRequest, WorkItemDto, WorkItemLinkDto } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { Markdown } from '@/components/app/markdown';
import { DetailState } from '@/components/app/query-state';
import { useSession } from '@/components/app/session-provider';
import { StatusBadge } from '@/components/app/status-badge';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ActorSelect } from '@/features/projects/actor-select';
import { ProjectPlacementFields } from '@/features/tasks/project-placement-fields';
import { TaskCreateDialog } from '@/features/tasks/task-create-dialog';
import { TaskPicker } from '@/features/tasks/task-picker';
import { TaskTextEditor } from '@/features/tasks/task-text-editor';
import { isClosed, updateRequest } from '@/features/tasks/task-update';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { api } from '@/lib/api';
import { formatDate, formatTime, priority, workItemStatus } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

function TaskDetail() {
  const id = useSearchParams().get('id') ?? '';
  const { can } = useSession();
  const queryClient = useQueryClient();
  const [comment, setComment] = useState('');
  const [creatingSubtask, setCreatingSubtask] = useState(false);
  const [editing, setEditing] = useState(false);
  const detail = useQuery({ queryKey: queryKeys.workItem(id), queryFn: ({ signal }) => api.workItems.get(id, signal), enabled: !!id });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.workItem(id) });
    await queryClient.invalidateQueries({ queryKey: ['work-items'] });
  };
  const update = useMutation({
    // 基于当前显示的数据修改：期间被别人或智能体改过时后端返回 409，而不是用旧值覆盖。
    mutationFn: (patch: Partial<UpdateWorkItemRequest>) => api.workItems.update(id, updateRequest(detail.data!.item, patch)),
    // 失败（包括冲突）也刷新，界面回到最新内容。
    onSettled: refresh,
  });
  const dependency = useMutation({
    mutationFn: async ({ dependsOnId, remove }: { dependsOnId: string; remove?: boolean }) => {
      await (remove ? api.workItems.removeDependency(id, dependsOnId) : api.workItems.addDependency(id, { dependsOnId }));
    },
    onSettled: refresh,
  });
  const addComment = useMutation({
    mutationFn: () => api.workItems.addComment(id, { body: comment.trim() }),
    onSuccess: async () => {
      setComment('');
      await refresh();
    },
  });

  useDocumentTitle(detail.data?.item.title ?? t('nouns.task'));

  if (!detail.data) {
    return <DetailState id={id} query={detail} subject={t('nouns.task')} back={{ href: '/tasks', label: t('nouns.tasks') }} />;
  }

  const { item, comments, subtasks, dependencies, dependents } = detail.data;
  const editable = can('tasks.manage');
  const waiting = dependencies.filter((d) => !isClosed(d.status));

  return (
    <div className='space-y-6 p-6'>
      <Link href='/tasks' className='text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm'>
        <Icons.chevronLeft className='size-4' />
        {t('nouns.tasks')}
      </Link>
      <div className='grid gap-6 lg:grid-cols-3'>
        <div className='min-w-0 space-y-6 lg:col-span-2'>
          {editing ? null : (
            <div className='flex items-start justify-between gap-4'>
              <div className='min-w-0'>
                <p className='text-muted-foreground font-mono text-sm'>{item.key}</p>
                <h1 className='text-2xl font-semibold tracking-tight break-words'>{item.title}</h1>
              </div>
              {editable ? (
                <Button variant='outline' size='sm' className='shrink-0' onClick={() => setEditing(true)}>
                  <Icons.edit />
                  {t('common.edit')}
                </Button>
              ) : null}
            </div>
          )}
          {waiting.length > 0 && !isClosed(item.status) ? (
            <p className='flex items-center gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm'>
              <Icons.hourglass className='size-4 shrink-0 text-warning' />
              {t('tasks.waitsFor', { tasks: waiting.map((d) => d.key).join(t('common.listSeparator')) })}
            </p>
          ) : null}
          {editing ? (
            <>
              <p className='text-muted-foreground font-mono text-sm'>{item.key}</p>
              <TaskTextEditor item={item} onDone={() => setEditing(false)} />
            </>
          ) : (
            <Card>
              <CardContent>{item.description ? <Markdown>{item.description}</Markdown> : <p className='text-muted-foreground text-sm'>{t('tasks.noDescription')}</p>}</CardContent>
            </Card>
          )}
          <Card>
            <CardHeader className='flex flex-row items-center justify-between'>
              <CardTitle>{t('tasks.subtasks')}</CardTitle>
              {editable ? (
                <Button size='sm' variant='outline' onClick={() => setCreatingSubtask(true)}>
                  <Icons.add />
                  {t('common.add')}
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>{subtasks.length ? <SubtaskList items={subtasks} /> : <p className='text-muted-foreground text-sm'>{t('tasks.noSubtasks')}</p>}</CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t('tasks.dependencies')}</CardTitle>
            </CardHeader>
            <CardContent className='space-y-4 text-sm'>
              <div className='space-y-2'>
                <p className='text-muted-foreground text-xs'>{t('tasks.predecessorsHint')}</p>
                {dependencies.length ? (
                  <LinkList
                    items={dependencies}
                    onRemove={editable ? (d) => dependency.mutate({ dependsOnId: d.id, remove: true }) : undefined}
                    disabled={dependency.isPending}
                  />
                ) : (
                  <p className='text-muted-foreground'>{t('tasks.noPredecessors')}</p>
                )}
                {editable ? (
                  <TaskPicker
                    exclude={[item.id, ...dependencies.map((d) => d.id), ...dependents.map((d) => d.id)]}
                    projectId={item.projectId}
                    placeholder={item.projectId ? t('tasks.addPredecessorInProject') : t('tasks.addPredecessor')}
                    disabled={dependency.isPending}
                    onPick={(task) => dependency.mutate({ dependsOnId: task.id })}
                  />
                ) : null}
              </div>
              {dependents.length ? (
                <div className='space-y-2'>
                  <p className='text-muted-foreground text-xs'>{t('tasks.successorsHint')}</p>
                  <LinkList items={dependents} />
                </div>
              ) : null}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t('tasks.discussion')}</CardTitle>
            </CardHeader>
            <CardContent className='space-y-4'>
              {comments.map((c) => (
                <div key={c.id} className='space-y-1'>
                  <div className='flex items-center gap-2 text-sm'>
                    <span className='font-medium'>{c.author.name ?? t('common.system')}</span>
                    {c.author.kind === 'agent' ? <span className='text-muted-foreground text-xs'>{t('nouns.agent')}</span> : null}
                    <span className='text-muted-foreground text-xs'>{formatTime(c.createdAt)}</span>
                    {c.runId ? (
                      <Link href={`/runs/view?id=${c.runId}`} className='text-muted-foreground text-xs underline'>
                        {t('tasks.agentWork')}
                      </Link>
                    ) : null}
                  </div>
                  <Markdown>{c.body}</Markdown>
                </div>
              ))}
              {can('tasks.comment') ? (
                <form
                  className='space-y-2'
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (comment.trim()) {
                      addComment.mutate();
                    }
                  }}
                >
                  <Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t('tasks.commentWakes')} rows={3} aria-label={t('tasks.comment')} />
                  <Button type='submit' size='sm' disabled={addComment.isPending || !comment.trim()}>
                    {t('common.send')}
                  </Button>
                </form>
              ) : null}
            </CardContent>
          </Card>
        </div>
        <Card className='h-fit'>
          <CardHeader>
            <CardTitle>{t('tasks.properties')}</CardTitle>
          </CardHeader>
          <CardContent className='space-y-4 text-sm'>
            <Field id='task-status' label={t('common.status')}>
              <Select value={item.status} disabled={!editable} onValueChange={(v) => update.mutate({ status: v as WorkItemDto['status'] })}>
                <SelectTrigger id='task-status' className='w-full'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(workItemStatus).map(([key, meta]) => (
                    <SelectItem key={key} value={key}>
                      {meta.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field id='task-priority' label={t('common.priority')}>
              <Select value={item.priority} disabled={!editable} onValueChange={(v) => update.mutate({ priority: v as WorkItemDto['priority'] })}>
                <SelectTrigger id='task-priority' className='w-full'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(priority).map(([key, label]) => (
                    <SelectItem key={key} value={key}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field id='task-assignee' label={t('common.owner')}>
              <ActorSelect
                id='task-assignee'
                value={{ userId: item.assigneeUserId, agentId: item.assigneeAgentId }}
                noneLabel={t('tasks.unassigned')}
                disabled={!editable || update.isPending}
                onChange={(next) => update.mutate({ assigneeAgentId: next.agentId, assigneeUserId: next.userId })}
              />
              {editable ? <p className='text-muted-foreground text-xs'>{t('tasks.assignWakes')}</p> : null}
            </Field>
            <ProjectPlacementFields
              value={{ projectId: item.projectId, milestoneId: item.milestoneId }}
              disabled={!editable || update.isPending}
              onChange={(placement) => update.mutate({ projectId: placement.projectId, milestoneId: placement.milestoneId })}
            />
            {item.projectId ? (
              <Link href={`/projects/view?id=${item.projectId}`} className='text-muted-foreground -mt-2 inline-flex items-center gap-1 text-xs hover:underline'>
                <Icons.project className='size-3' />
                {t('tasks.openProject')}
              </Link>
            ) : null}
            <div className='grid grid-cols-2 gap-3'>
              <Field id='task-start' label={t('common.startDate')}>
                <Input
                  id='task-start'
                  type='date'
                  key={item.startDate ?? 'none'}
                  defaultValue={item.startDate ?? ''}
                  max={item.dueDate}
                  disabled={!editable}
                  onBlur={(e) => (e.target.value || undefined) !== (item.startDate ?? undefined) && update.mutate({ startDate: e.target.value || undefined })}
                />
              </Field>
              <Field id='task-due' label={t('common.dueDate')}>
                <Input
                  id='task-due'
                  type='date'
                  key={item.dueDate ?? 'none'}
                  defaultValue={item.dueDate ?? ''}
                  min={item.startDate}
                  disabled={!editable}
                  onBlur={(e) => (e.target.value || undefined) !== (item.dueDate ?? undefined) && update.mutate({ dueDate: e.target.value || undefined })}
                />
              </Field>
            </div>
            <div className='text-muted-foreground space-y-1 pt-2'>
              <p>{t('tasks.createdBy', { name: item.createdBy.name ?? t('common.system') })}</p>
              <p>{t('tasks.createdAt', { time: formatTime(item.createdAt) })}</p>
              {item.completedAt ? <p>{t('tasks.completedAt', { time: formatTime(item.completedAt) })}</p> : null}
              {item.checkoutRunId ? (
                <p>
                  {t('tasks.running')}
                  <Link href={`/runs/view?id=${item.checkoutRunId}`} className='underline'>
                    {t('tasks.followLive')}
                  </Link>
                </p>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>
      <TaskCreateDialog open={creatingSubtask} onOpenChange={setCreatingSubtask} parentId={item.id} />
    </div>
  );
}

function SubtaskList({ items }: { items: WorkItemDto[] }) {
  return (
    <ul className='divide-y text-sm'>
      {items.map((task) => (
        <li key={task.id} className='flex items-center gap-3 py-2'>
          <span className='text-muted-foreground font-mono'>{task.key}</span>
          <Link href={`/tasks/view?id=${task.id}`} className='flex-1 truncate hover:underline'>
            {task.title}
          </Link>
          <StatusBadge meta={workItemStatus[task.status]} />
        </li>
      ))}
    </ul>
  );
}

function LinkList({ items, onRemove, disabled }: { items: WorkItemLinkDto[]; onRemove?: (item: WorkItemLinkDto) => void; disabled?: boolean }) {
  return (
    <ul className='divide-y'>
      {items.map((task) => (
        <li key={task.id} className='flex items-center gap-3 py-2'>
          <span className='text-muted-foreground font-mono text-xs'>{task.key}</span>
          <Link href={`/tasks/view?id=${task.id}`} className='min-w-0 flex-1 truncate hover:underline'>
            {task.title}
          </Link>
          {task.dueDate ? <span className='text-muted-foreground text-xs tabular-nums'>{formatDate(task.dueDate)}</span> : null}
          <StatusBadge meta={workItemStatus[task.status]} />
          {onRemove ? (
            <Button size='icon' variant='ghost' className='size-7' aria-label={t('tasks.removePredecessor', { key: task.key })} disabled={disabled} onClick={() => onRemove(task)}>
              <Icons.close className='size-4' />
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** 属性栏的一项：htmlFor 指向控件的 id，读屏软件和点击标签都能定位到控件。 */
function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className='grid gap-2'>
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

export default function TaskDetailPage() {
  return (
    <Suspense>
      <TaskDetail />
    </Suspense>
  );
}
