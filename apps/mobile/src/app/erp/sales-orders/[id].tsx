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
import { erpSalesOrderStatus, formatAmount, formatDate, formatTime } from '@/lib/labels';
import { usePalette } from '@/lib/theme';

type Transition = 'confirm' | 'ship' | 'close' | 'cancel';

export default function SalesOrderScreen() {
  const p = usePalette();
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const session = useQuery({ queryKey: ['session'], queryFn: ({ signal }) => getApi().auth.session(signal) });
  const detail = useQuery({ queryKey: ['erp', 'sales-order', id], queryFn: ({ signal }) => getApi().erp.salesOrders.get(id, signal) });
  const transition = useMutation({
    mutationFn: (action: Transition) => getApi().erp.salesOrders[action](id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['erp'] }),
  });

  if (!detail.data) {
    return <View style={[styles.flex, { backgroundColor: p.background }]} />;
  }

  const order = detail.data;
  const manage = sessionCan(session.data, 'erp.sales');
  const started = order.status === 'partially_shipped' || order.status === 'shipped';
  const ask = (title: string, message: string, action: Transition) =>
    confirm({ title, message, confirmText: title, cancelText: t('common.notYet'), onConfirm: () => transition.mutate(action) });

  return (
    <ScrollView style={{ backgroundColor: p.background }} contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: order.number }} />
      <Text style={[styles.title, { color: p.text }]}>{order.companyName ?? t('erp.noCustomer')}</Text>
      <Muted>
        {t('erp.statusDateWarehouse', { status: erpSalesOrderStatus[order.status], date: formatDate(order.orderDate), warehouse: order.warehouseName })}
      </Muted>
      <OrderLines lines={order.lines} currency={order.currency} total={order.total} deliveredLabel={started ? t('erp.shippedQuantity') : undefined} />
      {manage ? (
        <View style={styles.actions}>
          {order.status === 'draft' ? (
            <Button title={t('erp.confirmAndReserve')} onPress={() => transition.mutate('confirm')} loading={transition.isPending} />
          ) : null}
          {order.status === 'confirmed' || order.status === 'partially_shipped' ? (
            <Button
              title={order.status === 'confirmed' ? t('erp.shipAll') : t('erp.shipRest')}
              onPress={() => ask(t('erp.ship'), t('erp.shipAllHint', { warehouse: order.warehouseName }), 'ship')}
              loading={transition.isPending}
            />
          ) : null}
          {order.status === 'partially_shipped' ? (
            <Button
              title={t('erp.finishShippingButton')}
              variant='outline'
              onPress={() => ask(t('erp.finishShippingButton'), t('erp.finishShippingHintMobile'), 'close')}
              disabled={transition.isPending}
            />
          ) : null}
          {order.status === 'draft' || order.status === 'confirmed' ? (
            <Button
              title={t('erp.cancelOrderButton')}
              variant='outline'
              onPress={() => ask(t('erp.cancelOrderButton'), order.status === 'confirmed' ? t('erp.cancelReleases') : t('erp.cancelDraft'), 'cancel')}
              disabled={transition.isPending}
            />
          ) : null}
        </View>
      ) : null}
      <Card>
        {order.companyId ? <LinkRow title={order.companyName ?? t('nouns.customer')} subtitle={t('nouns.customer')} href={{ pathname: '/crm/companies/[id]', params: { id: order.companyId } }} /> : null}
        {order.contactId ? <LinkRow title={order.contactName ?? t('nouns.contact')} subtitle={t('nouns.contact')} href={{ pathname: '/crm/contacts/[id]', params: { id: order.contactId } }} /> : null}
        {order.dealId ? <LinkRow title={order.dealTitle ?? t('nouns.deal')} subtitle={t('nouns.deal')} href={{ pathname: '/crm/deals/[id]', params: { id: order.dealId } }} /> : null}
        <Muted>{t('crm.ownerLine', { name: order.owner?.name ?? '—' })}</Muted>
        {started ? (
          <Muted>
            {t('erp.shippedAmount', { amount: formatAmount(order.shippedAmount, order.currency) })}
            {order.grossProfit !== undefined ? t('erp.marginTail', { amount: formatAmount(order.grossProfit, order.currency) }) : ''}
          </Muted>
        ) : null}
        <Muted>
          {t('common.createdBy', { name: order.createdBy.name ?? t('common.system'), createdAt: formatTime(order.createdAt) })}
        </Muted>
        {order.confirmedAt ? <Muted>{t('erp.confirmedAt', { confirmedAt: formatTime(order.confirmedAt) })}</Muted> : null}
        {order.shippedAt ? <Muted>{t('erp.shippedAt', { shippedAt: formatTime(order.shippedAt) })}</Muted> : null}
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
