import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toProblem, type AgentDto, type ModuleDto } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { LimitNote, LinkRow } from '@/components/crm';
import { ProgressBar } from '@/components/progress';
import { RunRow } from '@/components/runs';
import { Button, Card, Empty, Muted, Status } from '@/components/ui';
import { getApi } from '@/lib/api';
import { agentStatus, formatTime, formatUsd, workItemStatus } from '@/lib/labels';
import { useCan } from '@/lib/session';
import { usePalette } from '@/lib/theme';

const RECENT_RUNS = 10;

function heartbeat(seconds: number) {
  if (seconds <= 0) {
    return t('agents.off');
  }

  if (seconds % 3600 === 0) {
    return t('agents.everyHours', { hours: seconds / 3600 });
  }

  return seconds % 60 === 0 ? t('agents.everyMinutes', { minutes: seconds / 60 }) : t('agents.everySeconds', { seconds });
}

/** What a permission is called: `*` is everything, `crm.*` everything of a module. A key nobody knows stays as it is. */
function permissionName(key: string, modules: ModuleDto[]) {
  if (key === '*') {
    return t('app.allPermissions');
  }

  const owner = key.endsWith('.*') ? modules.find((m) => m.key === key.slice(0, -2)) : undefined;
  return owner ? t('app.nameAll', { name: owner.name }) : (modules.flatMap((m) => m.features).find((f) => f.key === key)?.name ?? key);
}

/** 智能体详情（只读）：状态、岗位职责、本月花费和最近的执行记录。 */
export default function AgentScreen() {
  const p = usePalette();
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const can = useCan();
  const detail = useQuery({
    queryKey: ['agents', id],
    queryFn: ({ signal }) => getApi().agents.get(id, signal),
    // 从列表进来时先用列表里的数据显示，后台再取最新的。
    initialData: () => queryClient.getQueryData<AgentDto[]>(['agents'])?.find((a) => a.id === id),
    initialDataUpdatedAt: () => queryClient.getQueryState(['agents'])?.dataUpdatedAt,
  });
  const agents = useQuery({ queryKey: ['agents'], queryFn: ({ signal }) => getApi().agents.list(signal) });
  const tasks = useQuery({
    queryKey: ['work-items', { assigneeAgentId: id, openOnly: true }],
    queryFn: ({ signal }) => getApi().workItems.list(undefined, id, undefined, undefined, true, 1, 20, undefined, undefined, undefined, undefined, signal),
    enabled: can('tasks.view'),
  });
  const modules = useQuery({ queryKey: ['modules'], queryFn: ({ signal }) => getApi().modules.list(signal), staleTime: 5 * 60_000 });
  const runs = useQuery({
    queryKey: ['runs', id, 'recent'],
    queryFn: ({ signal }) => getApi().runs.list(id, 1, RECENT_RUNS, signal),
    enabled: can('runs.view'),
  });

  if (!detail.data) {
    return (
      <View style={[styles.flex, { backgroundColor: p.background }]}>
        {detail.isError ? <Empty title={t('common.loadFailed')} hint={toProblem(detail.error).title} /> : <ActivityIndicator style={styles.loading} color={p.muted} />}
      </View>
    );
  }

  const agent = detail.data;
  const status = agentStatus[agent.status];
  const manager = agent.reportsToId ? agents.data?.find((a) => a.id === agent.reportsToId) : undefined;
  const budget = agent.monthlyBudgetUsd;

  return (
    <ScrollView
      style={{ backgroundColor: p.background }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={detail.isRefetching}
          onRefresh={() => {
            // refetch 不看 enabled，没有权限的部分不刷新，免得请求被拒。
            void detail.refetch();
            if (can('tasks.view')) {
              void tasks.refetch();
            }

            if (can('runs.view')) {
              void runs.refetch();
            }
          }}
        />
      }
    >
      <Stack.Screen options={{ title: agent.name }} />
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text style={[styles.title, { color: p.text }]}>{agent.name}</Text>
          {agent.title ? <Muted>{agent.title}</Muted> : null}
        </View>
        <Status label={status.label} tone={status.tone} />
      </View>
      {agent.status === 'paused' && agent.pauseReason ? <Text style={{ color: p.warning, lineHeight: 21 }}>{t('agents.pauseReason', { reason: agent.pauseReason })}</Text> : null}
      {agent.lastError ? <Text style={{ color: p.danger, lineHeight: 21 }}>{t('agents.latestError', { error: agent.lastError })}</Text> : null}

      <Card>
        <Text style={[styles.section, { color: p.text }]}>{t('agents.spentThisMonth')}</Text>
        <Text style={{ color: p.text, fontSize: 20, fontWeight: '700' }}>
          {formatUsd(agent.spentThisMonthUsd)}
          <Text style={{ color: p.muted, fontSize: 14, fontWeight: '400' }}>{budget > 0 ? t('agents.ofBudget', { budget: formatUsd(budget) }) : t('agents.unlimited')}</Text>
        </Text>
        {budget > 0 ? <ProgressBar percent={(agent.spentThisMonthUsd / budget) * 100} /> : null}
      </Card>

      <Card>
        <Text style={[styles.section, { color: p.text }]}>{t('common.overview')}</Text>
        <Muted>
          {t('agents.modelLine', { provider: agent.modelProvider, model: agent.model })}
        </Muted>
        <Muted>{t('agents.managerLine')}{agent.reportsToId ? (manager?.name ?? '—') : t('agents.none')}</Muted>
        <Muted>
          {t('agents.heartbeatLine', { interval: heartbeat(agent.heartbeatIntervalSeconds) })}
          {agent.lastHeartbeatAt ? t('agents.lastHeartbeatLine', { time: formatTime(agent.lastHeartbeatAt) }) : ''}
        </Muted>
        <Muted>{t('agents.permissionsLine')}{agent.permissions.length ? agent.permissions.map((key) => permissionName(key, modules.data ?? [])).join(' · ') : t('agents.none')}</Muted>
        {agent.approvalRequiredActions.length ? <Muted>{t('agents.approvalActionsLine', { actions: agent.approvalRequiredActions.join(t('common.listSeparator')) })}</Muted> : null}
        <Muted>{t('agents.joinedAt', { date: formatTime(agent.createdAt) })}</Muted>
      </Card>

      <Card>
        <Text style={[styles.section, { color: p.text }]}>{t('agents.jobDescription')}</Text>
        <Text style={{ color: agent.instructions ? p.text : p.muted, fontSize: 15, lineHeight: 22 }}>{agent.instructions || t('agents.noInstructionsInList')}</Text>
      </Card>

      {can('tasks.view') && tasks.data?.items.length ? (
        <Card>
          <Text style={[styles.section, { color: p.text }]}>{t('agents.openTasks')}</Text>
          {tasks.data.items.map((task) => (
            <LinkRow key={task.id} title={`${task.key} ${task.title}`} subtitle={workItemStatus[task.status]} href={{ pathname: '/tasks/[id]', params: { id: task.id } }} />
          ))}
          <LimitNote shown={tasks.data.items.length} total={tasks.data.total} />
        </Card>
      ) : null}

      {can('runs.view') ? (
        <View style={styles.runs}>
          <Text style={[styles.section, { color: p.text }]}>{t('agents.recentRuns')}</Text>
          {runs.data?.items.length ? (
            runs.data.items.map((run) => <RunRow key={run.id} run={run} />)
          ) : runs.isPending ? null : (
            <Muted>{t('agents.noRunsHint')}</Muted>
          )}
          {runs.data && runs.data.total > runs.data.items.length ? (
            <Button
              title={t('agents.allRuns', { total: runs.data.total })}
              variant='outline'
              onPress={() => router.push({ pathname: '/runs', params: { agentId: agent.id } })}
            />
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loading: { marginTop: 48 },
  container: { padding: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 22, fontWeight: '700' },
  section: { fontSize: 16, fontWeight: '600' },
  runs: { gap: 10, marginTop: 4 },
});
