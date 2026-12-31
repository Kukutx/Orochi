import { FlatList, Pressable, RefreshControl, StyleSheet, Switch, Text, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { sessionCan } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { Empty, Muted } from '@/components/ui';
import { getApi } from '@/lib/api';
import { formatTime, workflowRunStatus, workflowTriggerKind } from '@/lib/labels';
import { usePalette } from '@/lib/theme';

export default function WorkflowsScreen() {
  const p = usePalette();
  const queryClient = useQueryClient();
  const session = useQuery({ queryKey: ['session'], queryFn: ({ signal }) => getApi().auth.session(signal) });
  const workflows = useQuery({ queryKey: ['workflows'], queryFn: ({ signal }) => getApi().workflows.list(signal) });
  const setEnabled = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => getApi().workflows.setEnabled(id, { enabled }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['workflows'] }),
  });
  const manage = sessionCan(session.data, 'workflows.manage');

  return (
    <View style={[styles.flex, { backgroundColor: p.background }]}>
      <Stack.Screen options={{ title: t('common.automation') }} />
      <FlatList
        data={workflows.data ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={workflows.isRefetching} onRefresh={() => void workflows.refetch()} />}
        ListEmptyComponent={workflows.isPending ? undefined : <Empty title={t('workflows.none')} hint={t('workflows.noneHintMobile')} />}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/workflows/[id]', params: { id: item.id } })}
            style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}
          >
            <View style={styles.row}>
              <Text style={{ color: p.text, fontSize: 16, fontWeight: '600', flex: 1 }} numberOfLines={1}>
                {item.name}
              </Text>
              <Switch
                value={item.isEnabled}
                disabled={!manage || setEnabled.isPending}
                onValueChange={(enabled) => setEnabled.mutate({ id: item.id, enabled })}
                trackColor={{ false: p.border, true: p.primary }}
                thumbColor={p.card}
                accessibilityLabel={item.isEnabled ? t('common.disable') : t('common.enable')}
              />
            </View>
            {item.description ? <Muted>{item.description}</Muted> : null}
            <View style={styles.row}>
              <Muted>
                {t('workflows.triggerAndSteps', { trigger: workflowTriggerKind[item.trigger.kind ?? 'manual'], count: item.steps.length })}
              </Muted>
              <Muted>{item.lastRun ? `${workflowRunStatus[item.lastRun.status]} · ${formatTime(item.lastRun.createdAt)}` : t('workflows.neverRun')}</Muted>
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
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
});
