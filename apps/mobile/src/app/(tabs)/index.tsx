import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ConversationDto } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { TabGuard } from '@/components/tab-guard';
import { Button, Empty, Muted } from '@/components/ui';
import { getApi } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { formatTime } from '@/lib/labels';
import { usePalette } from '@/lib/theme';

export default function ConversationsTab() {
  return (
    <TabGuard tab='index'>
      <ConversationsScreen />
    </TabGuard>
  );
}

function ConversationsScreen() {
  const p = usePalette();
  const queryClient = useQueryClient();
  const conversations = useQuery({ queryKey: ['conversations'], queryFn: ({ signal }) => getApi().conversations.list(signal) });
  const remove = useMutation({
    mutationFn: (id: string) => getApi().conversations.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['conversations'] }),
  });
  const askRemove = (conversation: ConversationDto) =>
    confirm({
      title: t('chat.deleteThisTitle'),
      message: t('chat.deleteThisHint', { title: conversation.title }),
      confirmText: t('common.delete'),
      destructive: true,
      onConfirm: () => remove.mutate(conversation.id),
    });

  return (
    <View style={[styles.flex, { backgroundColor: p.background }]}>
      <Stack.Screen options={{ title: t('nouns.chat') }} />
      <FlatList
        data={conversations.data ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={conversations.isRefetching} onRefresh={() => void conversations.refetch()} />}
        ListHeaderComponent={<Button title={t('chat.new')} onPress={() => router.push('/chat/new')} style={styles.newButton} />}
        ListEmptyComponent={conversations.isPending ? undefined : <Empty title={t('chat.emptyTitle')} hint={t('chat.emptyHint')} />}
        ListFooterComponent={conversations.data?.length ? <Muted style={styles.footer}>{t('chat.holdHint')}</Muted> : undefined}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/chat/[id]', params: { id: item.id } })}
            onLongPress={() => askRemove(item)}
            accessibilityRole='button'
            accessibilityHint={t('chat.holdAction')}
            style={({ pressed }) => [styles.row, { borderColor: p.border }, pressed && { opacity: 0.6 }]}
          >
            <Text style={{ color: p.text, fontSize: 15 }} numberOfLines={1}>
              {item.title}
            </Text>
            <Muted>{formatTime(item.lastMessageAt)}</Muted>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { padding: 16, gap: 8 },
  newButton: { marginBottom: 8 },
  row: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, gap: 4 },
  footer: { textAlign: 'center', marginTop: 12 },
});
