'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ProjectDto, ProjectStatus } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { EditConflictAlert, isEditConflict, ReloadableForm, useEditVersion } from '@/components/app/edit-conflict';
import { useSession } from '@/components/app/session-provider';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { projectStatus } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';
import { ActorSelect, type ActorRef } from './actor-select';

/** project 为 null 时新建，否则编辑。 */
export function ProjectFormDialog({
  open,
  project,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  project?: ProjectDto | null;
  onOpenChange: (open: boolean) => void;
  onSaved?: (projectId: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-xl'>
        {open ? (
          <ReloadableForm entity={project ?? null}>
            {(current, reload, key) => <ProjectForm key={key} project={current} onReload={reload} onClose={() => onOpenChange(false)} onSaved={onSaved} />}
          </ReloadableForm>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ProjectForm({
  project,
  onReload,
  onClose,
  onSaved,
}: {
  project: ProjectDto | null;
  onReload: (latest: ProjectDto) => void;
  onClose: () => void;
  onSaved?: (projectId: string) => void;
}) {
  const queryClient = useQueryClient();
  const edit = useEditVersion(project, async () => {
    const id = project!.id;
    const detail = await queryClient.fetchQuery({ queryKey: queryKeys.project(id), queryFn: ({ signal }) => api.projects.get(id, signal), staleTime: 0 });
    return detail.project;
  });
  const { session } = useSession();
  const [name, setName] = useState(project?.name ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [status, setStatus] = useState<ProjectStatus>(project?.status ?? 'active');
  const [lead, setLead] = useState<ActorRef>(
    project
      ? project.lead?.kind === 'agent'
        ? { agentId: project.lead.id }
        : project.lead?.kind === 'user'
          ? { userId: project.lead.id }
          : {}
      : { userId: session?.user.id },
  );
  const [startDate, setStartDate] = useState(project?.startDate ?? '');
  const [targetDate, setTargetDate] = useState(project?.targetDate ?? '');
  const save = useMutation({
    mutationFn: async () => {
      const request = {
        name,
        description,
        status,
        leadUserId: lead.userId,
        leadAgentId: lead.agentId,
        startDate: startDate || undefined,
        targetDate: targetDate || undefined,
        expectedUpdatedAt: edit.expected(),
      };
      return project ? (await api.projects.update(project.id, request)).id : (await api.projects.create(request)).project.id;
    },
    onSuccess: async (id) => {
      await queryClient.invalidateQueries({ queryKey: ['projects'] });
      await queryClient.invalidateQueries({ queryKey: ['project', id] });
      onSaved?.(id);
      onClose();
    },
    meta: { handledError: isEditConflict },
    // 冲突时保留表单里的修改，由用户选择载入最新或仍然覆盖；页面上的数据照常刷新。
    onError: (error) => {
      edit.onError(error);
      void queryClient.invalidateQueries({ queryKey: ['project'] });
    },
  });

  return (
    <form
      className='grid gap-4'
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <DialogHeader>
        <DialogTitle>{project ? t('projects.edit') : t('projects.new')}</DialogTitle>
      </DialogHeader>
      <div className='grid gap-2'>
        <Label htmlFor='project-name'>{t('common.name')}</Label>
        <Input id='project-name' value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} placeholder={t('projects.nameExample')} />
      </div>
      <div className='grid gap-2'>
        <Label htmlFor='project-description'>{t('projects.goal')}</Label>
        <Textarea
          id='project-description'
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={4}
          maxLength={10000}
          placeholder={t('projects.goalHint')}
        />
      </div>
      <div className='grid gap-4 sm:grid-cols-2'>
        <div className='grid gap-2'>
          <Label htmlFor='project-lead'>{t('common.owner')}</Label>
          <ActorSelect id='project-lead' value={lead} onChange={setLead} noneLabel={t('common.noOwner')} />
        </div>
        <div className='grid gap-2'>
          <Label>{t('common.status')}</Label>
          <Select value={status} onValueChange={(v) => setStatus(v as ProjectStatus)}>
            <SelectTrigger className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(projectStatus).map(([key, meta]) => (
                <SelectItem key={key} value={key}>
                  {meta.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className='grid gap-2'>
          <Label htmlFor='project-start'>{t('common.startDate')}</Label>
          <Input id='project-start' type='date' value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </div>
        <div className='grid gap-2'>
          <Label htmlFor='project-target'>{t('common.targetDate')}</Label>
          <Input id='project-target' type='date' value={targetDate} min={startDate || undefined} onChange={(e) => setTargetDate(e.target.value)} />
        </div>
      </div>
      {lead.agentId ? <p className='text-muted-foreground text-xs'>{t('projects.agentLeadHint')}</p> : null}
      <EditConflictAlert edit={edit} subject={t('nouns.project')} onLoadLatest={onReload} onOverwrite={() => save.mutate()} disabled={save.isPending} />
      <DialogFooter>
        <Button type='button' variant='outline' onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type='submit' disabled={save.isPending || edit.conflict}>
          {t('common.save')}
        </Button>
      </DialogFooter>
    </form>
  );
}
