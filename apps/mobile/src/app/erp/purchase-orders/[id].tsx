import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { sessionCan } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { LinkRow } from '@/components/crm';
import { OrderLines } from '@/components/erp';
import { Button, Card, Muted } from '@/components/ui';
import { getApi } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { erpPurchaseOrderStatus, formatDate, formatTime } from '@/lib/labels';
import { usePalette } from '@/lib/theme';

type Transition = 'place' | 'receive' | 'close' | 'cancel';

export default function PurchaseOrderScreen() {
  const p = usePalette();
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const session = useQuery({ queryKey: ['session'], queryFn: ({ signal }) => getApi().auth.session(signal) });
  const detail = useQuery({ queryKey: ['erp', 'purchase-order', id], queryFn: ({ signal }) => getApi().erp.purchaseOrders.get(id, signal) });
  const transition = useMutation({
    mutationFn: (action: Transition) => getApi().erp.purchaseOrders[action](id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['erp'] }),
  });

  if (!detail.data) {
    return <View style={[styles.flex, { backgroundColor: p.background }]} />;
  }

  const order = detail.data;
  const manage = sessionCan(session.data, 'erp.purchase');
  const started = order.status === 'partially_received' || order.status === 'received';
  const ask = (title: string, message: string, action: Transition) =>
    confirm({ title, message, confirmText: title, cancelText: t('common.notYet'), onConfirm: () => transition.mutate(action) });

  return (
    <ScrollView style={{ backgroundColor: p.background }} contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: order.number }} />
      <Text style={[styles.title, { color: p.text }]}>{order.supplierName ?? t('nouns.supplier')}</Text>
      <Muted>
        {erpPurchaseOrderStatus[order.status]} · {order.expectedDate ? t('erp.expectedOn', { date: formatDate(order.expectedDate) }) : t('erp.orderedOnDate', { date: formatDate(order.orderDate) }).toLocaleLowerCase()} ·{' '}
        {order.warehouseName}
      </Muted>
      <OrderLines lines={order.lines} currency={order.currency} total={order.total} deliveredLabel={started ? t('erp.receivedQuantity') : undefined} />
      {manage ? (
        <View style={styles.actions}>
          {order.status === 'draft' ? <Button title={t('erp.placeOrder')} onPress={() => transition.mutate('place')} loading={transition.isPending} /> : null}
          {order.status === 'ordered' || order.status === 'partially_received' ? (
            <Button
              title={order.status === 'ordered' ? t('erp.receiveAll') : t('erp.receiveRest')}
              onPress={() => ask(t('erp.receiveGoods'), t('erp.receiveAllHint', { warehouse: order.warehouseName }), 'receive')}
              loading={transition.isPending}
            />
          ) : null}
          {order.status === 'partially_received' ? (
            <Button title={t('erp.finishReceivingButton')} variant='outline' onPress={() => ask(t('erp.finishReceivingButton'), t('erp.finishReceivingHint'), 'close')} disabled={transition.isPending} />
          ) : null}
          {order.status === 'draft' || order.status === 'ordered' ? (
            <Button title={t('erp.cancelOrderButton')} variant='outline' onPress={() => ask(t('erp.cancelPurchaseButton'), t('erp.cancelPurchase'), 'cancel')} disabled={transition.isPending} />
          ) : null}
        </View>
      ) : null}
      <Card>
        {order.supplierId ? (
          <LinkRow title={order.supplierName ?? t('nouns.supplier')} subtitle={t('nouns.supplier')} href={{ pathname: '/crm/companies/[id]', params: { id: order.supplierId } }} />
        ) : null}
        <Muted>
          {t('common.createdBy', { name: order.createdBy.name ?? t('common.system'), createdAt: formatTime(order.createdAt) })}
        </Muted>
        {order.orderedAt ? <Muted>{t('erp.orderedAt', { orderedAt: formatTime(order.orderedAt) })}</Muted> : null}
        {order.receivedAt ? <Muted>{t('erp.receivedAt', { receivedAt: formatTime(order.receivedAt) })}</Muted> : null}
        {order.cancelledAt ? <Muted>{t('erp.cancelledAt', { cancelledAt: formatTime(order.cancelledAt) })}</Muted> : null}
      </Card>
      {order.note ? <Text style={{ color: p.text, fontSize: 15, lineHeight: 22 }}>{order.note}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 16, gap: 12 },
  title: { fontSize: 22, fontWeight: '700' },
  actions: { gap: 8 },
});
