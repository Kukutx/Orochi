import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { t } from '@ainative/i18n';
import { Card, Muted } from '@/components/ui';
import { getApi } from '@/lib/api';
import { erpMovementKind, formatAmount, formatQuantity, formatTime } from '@/lib/labels';
import { usePalette } from '@/lib/theme';

export default function ProductScreen() {
  const p = usePalette();
  const { id } = useLocalSearchParams<{ id: string }>();
  const detail = useQuery({ queryKey: ['erp', 'product', id], queryFn: ({ signal }) => getApi().erp.products.get(id, signal) });

  if (!detail.data) {
    return <View style={[styles.flex, { backgroundColor: p.background }]} />;
  }

  const { product, levels, movements } = detail.data;
  return (
    <ScrollView style={{ backgroundColor: p.background }} contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: product.sku }} />
      <Text style={[styles.title, { color: p.text }]}>{product.name}</Text>
      <Muted>
        {[product.sku, product.category, product.isActive ? '' : t('erp.inactive')].filter(Boolean).join(' · ')}
      </Muted>
      <Card>
        <Muted>{t('erp.priceAndCost', { price: formatAmount(product.price, product.currency), cost: formatAmount(product.cost, product.currency) })}</Muted>
        {product.trackInventory ? (
          <>
            <Text style={[styles.amount, { color: product.lowStock ? p.warning : p.text }]}>{t('erp.availableCount', { count: formatQuantity(product.available, product.unit) })}</Text>
            <Muted>
              {t('erp.onHandAndReserved', { onHand: formatQuantity(product.onHand), reserved: formatQuantity(product.reserved) })}
              {product.reorderPoint !== undefined ? t('erp.reorderTail', { point: formatQuantity(product.reorderPoint) }) : ''}
            </Muted>
          </>
        ) : (
          <Muted>{t('erp.notStocked')}</Muted>
        )}
      </Card>
      {levels.length ? (
        <Card>
          <Text style={[styles.heading, { color: p.text }]}>{t('erp.byWarehouse')}</Text>
          {levels.map((l) => (
            <View key={l.warehouseId} style={styles.row}>
              <Text style={{ color: p.text, flex: 1 }}>{l.warehouseName}</Text>
              <Muted>
                {t('erp.onHandAndAvailable', { onHand: formatQuantity(l.onHand), available: formatQuantity(l.available) })}
              </Muted>
            </View>
          ))}
        </Card>
      ) : null}
      {movements.length ? (
        <Card>
          <Text style={[styles.heading, { color: p.text }]}>{t('erp.recentMovements')}</Text>
          {movements.map((m) => (
            <View key={m.id} style={styles.movement}>
              <View style={styles.row}>
                <Text style={{ color: p.text, flex: 1 }}>
                  {erpMovementKind[m.kind]} · {m.warehouseName}
                </Text>
                <Text style={{ color: m.quantity > 0 ? p.success : p.text, fontWeight: '600' }}>
                  {m.quantity > 0 ? '+' : ''}
                  {formatQuantity(m.quantity)}
                </Text>
              </View>
              <Muted>
                {t('erp.timeAndBalance', { time: formatTime(m.createdAt), balance: formatQuantity(m.balanceAfter) })}
                {m.salesOrderNumber ? ` · ${m.salesOrderNumber}` : ''}
                {m.purchaseOrderNumber ? ` · ${m.purchaseOrderNumber}` : ''}
              </Muted>
              {m.note ? <Muted>{m.note}</Muted> : null}
            </View>
          ))}
        </Card>
      ) : null}
      {product.description ? <Text style={{ color: p.text, fontSize: 15, lineHeight: 22 }}>{product.description}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 16, gap: 12 },
  title: { fontSize: 22, fontWeight: '700' },
  amount: { fontSize: 22, fontWeight: '700' },
  heading: { fontSize: 16, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  movement: { gap: 2, paddingVertical: 4 },
});
