import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import Ionicons from '@expo/vector-icons/Ionicons';
import { t } from '@ainative/i18n';
import { TabGuard } from '@/components/tab-guard';
import { Chip, Empty, Muted } from '@/components/ui';
import { getApi } from '@/lib/api';
import { priority, workItemStatus } from '@/lib/labels';
import { useCan } from '@/lib/session';
import { usePalette } from '@/lib/theme';

export default function TasksTab() {
  return (
    <TabGuard tab='tasks'>
      <TasksScreen />
    </TabGuard>
  );
}

function TasksScreen() {
  const p = usePalette();
  const can = useCan();
  const manage = can('tasks.manage');
  const [openOnly, setOpenOnly] = useState(true);
  const tasks = useQuery({
    queryKey: ['work-items', { openOnly }],
    queryFn: ({ signal }) => getApi().workItems.list(undefined, undefined, undefined, undefined, openOnly, 1, 100, undefined, undefined, undefined, undefined, signal),
  });
  const agents = useQuery({ queryKey: ['agents'], queryFn: ({ signal }) => getApi().agents.list(signal), enabled: can('agents.view') });
  const agentNames = new Map(agents.data?.map((a) => [a.id, a.name]));

  return (
    <View style={[styles.flex, { backgroundColor: p.background }]}>
      <Stack.Screen
        options={{
          title: t('nouns.tasks'),
          headerRight: manage
            ? () => (
                <Pressable onPress={() => router.push('/tasks/new')} accessibilityLabel={t('common.newTask')} style={styles.headerButton}>
                  <Ionicons name='add' size={26} color={p.text} />
                </Pressable>
              )
            : undefined,
        }}
      />
      <FlatList
        data={tasks.data?.items ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={tasks.isRefetching} onRefresh={() => void tasks.refetch()} />}
        ListHeaderComponent={
          <View style={styles.filters}>
            <Chip label={t('analytics.openTasks')} active={openOnly} onPress={() => setOpenOnly(true)} />
            <Chip label={t('common.all')} active={!openOnly} onPress={() => setOpenOnly(false)} />
          </View>
        }
        ListEmptyComponent={
          tasks.isPending ? undefined : <Empty title={t('tasks.none')} hint={manage ? t('tasks.noneHintMobile') : undefined} />
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/tasks/[id]', params: { id: item.id } })}
            style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}
          >
            <View style={styles.cardTop}>
              <Muted>{item.key}</Muted>
              <Muted>{item.checkoutRunId ? t('tasks.runningPrefix') : ''}{workItemStatus[item.status]}</Muted>
            </View>
            <Text style={{ color: p.text, fontSize: 15, fontWeight: '500' }} numberOfLines={2}>
              {item.title}
            </Text>
            <View style={styles.cardTop}>
              <Muted>{item.assigneeAgentId ? (agentNames.get(item.assigneeAgentId) ?? t('nouns.agent')) : t('tasks.unassigned')}</Muted>
              <Muted>{t('tasks.priorityLine', { priority: priority[item.priority] })}</Muted>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { padding: 16, gap: 10 },
  filters: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  headerButton: { paddingHorizontal: 12 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 6 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between' },
});
