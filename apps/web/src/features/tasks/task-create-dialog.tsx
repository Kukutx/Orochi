'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateWorkItemRequest, WorkItemPriority } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ActorSelect } from '@/features/projects/actor-select';
import { api } from '@/lib/api';
import { priority } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';
import { ProjectPlacementFields } from './project-placement-fields';

/**
 * 新建任务。parentId 为子任务（项目和里程碑沿用上级任务）；projectId / milestoneId 给定时直接放进该项目或里程碑。
 */
export function TaskCreateDialog({
  open,
  onOpenChange,
  parentId,
  projectId,
  milestoneId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  parentId?: string;
  projectId?: string;
  milestoneId?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-lg'>
        {open ? (
          <TaskForm
            key={`${parentId}-${projectId}-${milestoneId}`}
            parentId={parentId}
            projectId={projectId}
            milestoneId={milestoneId}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function TaskForm({ parentId, projectId, milestoneId, onClose }: { parentId?: string; projectId?: string; milestoneId?: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CreateWorkItemRequest>({ title: '', description: '', priority: 'medium', projectId, milestoneId });
  const fixedPlacement = !!parentId || !!projectId;
  const create = useMutation({
    mutationFn: () => api.workItems.create({ ...form, parentId, startDate: form.startDate || undefined, dueDate: form.dueDate || undefined }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['work-items'] });
      if (parentId) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.workItem(parentId) });
      }

      if (form.projectId) {
        await queryClient.invalidateQueries({ queryKey: ['projects'] });
        await queryClient.invalidateQueries({ queryKey: queryKeys.project(form.projectId) });
      }

      onClose();
    },
  });

  return (
    <form
      className='grid gap-4'
      onSubmit={(event) => {
        event.preventDefault();
        create.mutate();
      }}
    >
      <DialogHeader>
        <DialogTitle>{parentId ? t('tasks.newSubtask') : t('common.newTask')}</DialogTitle>
      </DialogHeader>
      <div className='grid gap-2'>
        <Label htmlFor='task-title'>{t('common.title')}</Label>
        <Input id='task-title' value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required maxLength={300} />
      </div>
      <div className='grid gap-2'>
        <Label htmlFor='task-description'>{t('common.longDescription')}</Label>
        <Textarea id='task-description' value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={4} />
      </div>
      <div className='grid gap-4 sm:grid-cols-2'>
        <div className='grid gap-2'>
          <Label>{t('common.priority')}</Label>
          <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v as WorkItemPriority })}>
            <SelectTrigger className='w-full'>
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
        </div>
        <div className='grid gap-2'>
          <Label htmlFor='task-assignee'>{t('common.owner')}</Label>
          <ActorSelect
            id='task-assignee'
            value={{ userId: form.assigneeUserId, agentId: form.assigneeAgentId }}
            noneLabel={t('tasks.notAssignedYet')}
            onChange={(next) => setForm({ ...form, assigneeUserId: next.userId, assigneeAgentId: next.agentId })}
          />
        </div>
        {fixedPlacement ? null : (
          <ProjectPlacementFields
            value={{ projectId: form.projectId, milestoneId: form.milestoneId }}
            onChange={(placement) => setForm({ ...form, ...placement })}
          />
        )}
        <div className='grid gap-2'>
          <Label htmlFor='task-start'>{t('common.startDate')}</Label>
          <Input
            id='task-start'
            type='date'
            value={form.startDate ?? ''}
            max={form.dueDate}
            onChange={(e) => setForm({ ...form, startDate: e.target.value || undefined })}
          />
        </div>
        <div className='grid gap-2'>
          <Label htmlFor='task-due'>{t('common.dueDate')}</Label>
          <Input
            id='task-due'
            type='date'
            value={form.dueDate ?? ''}
            min={form.startDate}
            onChange={(e) => setForm({ ...form, dueDate: e.target.value || undefined })}
          />
        </div>
      </div>
      <p className='text-muted-foreground text-xs'>{parentId ? t('tasks.subtaskPlace') : null}{t('tasks.assignWakes')}</p>
      <DialogFooter>
        <Button type='submit' disabled={create.isPending}>
          {t('common.create')}
        </Button>
      </DialogFooter>
    </form>
  );
}
