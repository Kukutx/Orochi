'use client';

import { useQuery } from '@tanstack/react-query';
import type { AgentDto, MemberDto, WorkItemDto, WorkItemPriority } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { useSession } from '@/components/app/session-provider';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select';
import { pickOption, useSearchText } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { priority as priorityLabels } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

const ALL = '__all__';

/** 任务页记在地址里的状态：视图、筛选条件和列表页码。 */
export const taskFilterDefaults = { view: 'board', q: '', assignee: '', project: '', priority: '', page: 1 };

export type TaskFilterState = { [K in keyof typeof taskFilterDefaults]: (typeof taskFilterDefaults)[K] extends number ? number : string };

/**
 * 负责人筛选：me（我负责的）、none（未指派）、user:&lt;id&gt;、agent:&lt;id&gt;。
 * 智能体和成员交给后端筛选；“未指派”在已加载的任务里筛选。
 */
export interface AssigneeFilter {
  agentId?: string;
  userId?: string;
  none?: boolean;
}

export function parseAssignee(value: string, me: string | undefined): AssigneeFilter | undefined {
  if (value === 'me') {
    return me ? { userId: me } : undefined;
  }

  if (value === 'none') {
    return { none: true };
  }

  const [kind, id] = value.split(':');
  if (!id) {
    return undefined;
  }

  return kind === 'agent' ? { agentId: id } : kind === 'user' ? { userId: id } : undefined;
}

/** 后端不支持、需要在浏览器里筛选的条件：未指派。 */
export function clientFilter(filters: { assignee?: AssigneeFilter }) {
  if (!filters.assignee?.none) {
    return undefined;
  }

  return (task: WorkItemDto) => !task.assigneeUserId && !task.assigneeAgentId;
}

export function priorityFilter(value: string): WorkItemPriority | undefined {
  return pickOption(value, priorityLabels);
}

/** 任务看板和列表共用的筛选栏：关键词、负责人、项目、优先级。 */
export function TaskFilterBar({
  filters,
  onChange,
  members,
  agents,
}: {
  filters: TaskFilterState;
  onChange: (patch: Partial<TaskFilterState>) => void;
  members?: MemberDto[];
  agents?: AgentDto[];
}) {
  const { can } = useSession();
  const [search, setSearch] = useSearchText(filters.q, (q) => onChange({ q, page: 1 }));
  const projects = useQuery({
    queryKey: queryKeys.projects({ open: true, picker: true }),
    queryFn: ({ signal }) => api.projects.list(undefined, undefined, true, 1, 200, signal),
    enabled: can('projects.view'),
  });
  const people = members?.filter((m) => m.status === 'active' || `user:${m.userId}` === filters.assignee) ?? [];
  const bots = agents?.filter((a) => a.status !== 'terminated' || `agent:${a.id}` === filters.assignee) ?? [];
  const active = !!(filters.q || filters.assignee || filters.project || filters.priority);
  // 地址里的负责人不在名单里（例如已被移除）时也保留一项，下拉框不至于显示空白。
  const knownAssignee =
    !filters.assignee ||
    filters.assignee === 'me' ||
    filters.assignee === 'none' ||
    people.some((m) => `user:${m.userId}` === filters.assignee) ||
    bots.some((a) => `agent:${a.id}` === filters.assignee);
  const projectOptions = projects.data?.items ?? [];

  return (
    <div className='flex flex-wrap items-center gap-2' role='search' aria-label={t('tasks.filter')}>
      <div className='relative'>
        <Icons.search className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2' />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('tasks.searchHint')} className='w-56 pl-8' aria-label={t('tasks.search')} />
      </div>
      <Select value={filters.assignee || ALL} onValueChange={(v) => onChange({ assignee: v === ALL ? '' : v, page: 1 })}>
        <SelectTrigger className='min-w-36' aria-label={t('tasks.filterByOwner')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t('tasks.allOwners')}</SelectItem>
          <SelectItem value='me'>{t('common.mine')}</SelectItem>
          <SelectItem value='none'>{t('tasks.unassigned')}</SelectItem>
          {knownAssignee ? null : <SelectItem value={filters.assignee}>{filters.assignee.startsWith('agent:') ? t('nouns.agent') : t('nouns.member')}</SelectItem>}
          {people.length ? (
            <>
              <SelectSeparator />
              <SelectGroup>
                <SelectLabel>{t('nouns.members')}</SelectLabel>
                {people.map((m) => (
                  <SelectItem key={m.userId} value={`user:${m.userId}`}>
                    {m.displayName}
                  </SelectItem>
                ))}
              </SelectGroup>
            </>
          ) : null}
          {bots.length ? (
            <>
              <SelectSeparator />
              <SelectGroup>
                <SelectLabel>{t('nouns.agents')}</SelectLabel>
                {bots.map((a) => (
                  <SelectItem key={a.id} value={`agent:${a.id}`}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </>
          ) : null}
        </SelectContent>
      </Select>
      {can('projects.view') && (projectOptions.length || filters.project) ? (
        <Select value={filters.project || ALL} onValueChange={(v) => onChange({ project: v === ALL ? '' : v, page: 1 })}>
          <SelectTrigger className='min-w-40' aria-label={t('tasks.filterByProject')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('tasks.allProjects')}</SelectItem>
            {filters.project && !projectOptions.some((p) => p.id === filters.project) ? <SelectItem value={filters.project}>{t('tasks.chosenProject')}</SelectItem> : null}
            {projectOptions.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      <Select value={priorityFilter(filters.priority) ?? ALL} onValueChange={(v) => onChange({ priority: v === ALL ? '' : v, page: 1 })}>
        <SelectTrigger className='min-w-32' aria-label={t('tasks.filterByPriority')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t('tasks.allPriorities')}</SelectItem>
          {(Object.keys(priorityLabels) as WorkItemPriority[]).reverse().map((key) => (
            <SelectItem key={key} value={key}>
              {t('tasks.priorityOption', { priority: priorityLabels[key] })}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {active ? (
        <Button variant='ghost' size='sm' onClick={() => onChange({ q: '', assignee: '', project: '', priority: '', page: 1 })}>
          <Icons.close />
          {t('common.clearFilters')}
        </Button>
      ) : null}
    </div>
  );
}
