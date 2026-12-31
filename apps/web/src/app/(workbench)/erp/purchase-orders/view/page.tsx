'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { t } from '@ainative/i18n';
import { DetailState } from '@/components/app/query-state';
import { useConfirm } from '@/components/app/confirm-provider';
import { useSession } from '@/components/app/session-provider';
import { StatusBadge } from '@/components/app/status-badge';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { InfoRow } from '@/components/app/info-row';
import { DeliveryDialog, type DeliveryMode } from '@/features/erp/delivery-dialog';
import { OrderLinesTable } from '@/features/erp/order-lines-table';
import { PurchaseOrderFormDialog } from '@/features/erp/purchase-order-form-dialog';
import { StockDocumentList } from '@/features/erp/stock-document-list';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { api } from '@/lib/api';
import { erpPurchaseOrderStatus, formatAmount, formatDate, formatTime } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

type Transition = 'place' | 'close' | 'cancel';

function PurchaseOrderDetail() {
  const id = useSearchParams().get('id') ?? '';
  const router = useRouter();
  const { can } = useSession();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [delivery, setDelivery] = useState<DeliveryMode | null>(null);
  const detail = useQuery({ queryKey: queryKeys.erpPurchaseOrder(id), queryFn: ({ signal }) => api.erp.purchaseOrders.get(id, signal), enabled: !!id });
  const transition = useMutation({
    mutationFn: (action: Transition) => api.erp.purchaseOrders[action](id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['erp'] }),
  });
  const remove = useMutation({
    mutationFn: () => api.erp.purchaseOrders.delete(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['erp'] });
      router.replace('/erp/purchase-orders');
    },
  });

  useDocumentTitle(detail.data ? t('erp.purchaseTitle', { number: detail.data.number }) : t('nouns.purchaseOrder'));

  if (!detail.data) {
    return <DetailState id={id} query={detail} subject={t('nouns.purchaseOrder')} back={{ href: '/erp/purchase-orders', label: t('nouns.purchaseOrders') }} />;
  }

  const order = detail.data;
  const manage = can('erp.purchase');
  const busy = transition.isPending || remove.isPending;
  const started = order.status === 'partially_received' || order.status === 'received';

  return (
    <div className='space-y-6 p-6'>
      <Link href='/erp/purchase-orders' className='text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm'>
        <Icons.chevronLeft className='size-4' />
        {t('nouns.purchaseOrders')}
      </Link>
      <div className='flex flex-wrap items-start justify-between gap-4'>
        <div className='space-y-2'>
          <div className='flex items-center gap-2'>
            <h1 className='font-mono text-2xl font-semibold tracking-tight'>{order.number}</h1>
            <StatusBadge meta={erpPurchaseOrderStatus[order.status]} />
          </div>
          {order.supplierId ? (
            <Link href={`/crm/companies/view?id=${order.supplierId}`} className='inline-flex items-center gap-1 text-sm hover:underline'>
              <Icons.building className='size-4' />
              {order.supplierName}
            </Link>
          ) : null}
        </div>
        {manage ? (
          <div className='flex flex-wrap gap-2'>
            {order.status === 'draft' ? (
              <>
                <Button variant='outline' onClick={() => setEditing(true)} disabled={busy}>
                  <Icons.edit />
                  {t('common.edit')}
                </Button>
                <Button onClick={() => transition.mutate('place')} disabled={busy}>
                  <Icons.send />
                  {t('erp.placeOrder')}
                </Button>
              </>
            ) : null}
            {order.status === 'ordered' || order.status === 'partially_received' ? (
              <Button onClick={() => setDelivery('receive')} disabled={busy} title={t('erp.receiveInParts')}>
                <Icons.check />
                {t('erp.receiveGoods')}
              </Button>
            ) : null}
            {order.status === 'partially_received' ? (
              <Button
                variant='outline'
                onClick={() =>
                  void confirm({
                    title: t('erp.finishReceiving'),
                    description: t('erp.finishReceivingHint'),
                    confirmLabel: t('erp.finishReceivingButton'),
                    destructive: false,
                  }).then((ok) => ok && transition.mutate('close'))
                }
                disabled={busy}
              >
                <Icons.circleCheck />
                {t('erp.finishReceivingButton')}
              </Button>
            ) : null}
            {started ? (
              <Button variant='outline' onClick={() => setDelivery('purchase_return')} disabled={busy}>
                <Icons.undo />
                {t('erp.return')}
              </Button>
            ) : null}
            {order.status === 'draft' || order.status === 'ordered' ? (
              <Button
                variant='ghost'
                onClick={() =>
                  void confirm({ title: t('erp.cancelPurchase'), confirmLabel: t('erp.cancelPurchaseButton'), cancelLabel: t('erp.keepOrder') }).then((ok) => ok && transition.mutate('cancel'))
                }
                disabled={busy}
              >
                <Icons.circleX />
                {t('erp.cancelOrderButton')}
              </Button>
            ) : null}
            {order.status === 'draft' || order.status === 'cancelled' ? (
              <Button variant='ghost' onClick={() => void confirm({ title: t('erp.deletePurchase', { number: order.number }), confirmLabel: t('common.delete') }).then((ok) => ok && remove.mutate())} disabled={busy}>
                <Icons.trash />
                {t('common.delete')}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className='grid gap-6 lg:grid-cols-3'>
        <div className='min-w-0 space-y-6 lg:col-span-2'>
          <Card>
            <CardHeader>
              <CardTitle>{t('erp.lines')}</CardTitle>
            </CardHeader>
            <CardContent>
              <OrderLinesTable lines={order.lines} currency={order.currency} total={order.total} deliveredLabel={started ? t('erp.receivedQuantity') : undefined} />
            </CardContent>
          </Card>
          {started ? <StockDocumentList purchaseOrderId={order.id} /> : null}
          {order.note ? (
            <Card>
              <CardContent className='text-sm whitespace-pre-wrap'>{order.note}</CardContent>
            </Card>
          ) : null}
        </div>
        <Card className='h-fit'>
          <CardHeader>
            <CardTitle>{t('common.information')}</CardTitle>
          </CardHeader>
          <CardContent className='space-y-3 text-sm'>
            <InfoRow icon={Icons.building} label={t('nouns.warehouse')}>
              {order.warehouseName}
            </InfoRow>
            <InfoRow icon={Icons.calendar} label={t('erp.orderedOn')}>
              {formatDate(order.orderDate)}
            </InfoRow>
            <InfoRow icon={Icons.clock} label={t('erp.expectedDate')}>
              {order.expectedDate ? formatDate(order.expectedDate) : null}
            </InfoRow>
            {started ? (
              <InfoRow icon={Icons.receipt} label={t('erp.received')}>
                <span className='tabular-nums'>{formatAmount(order.receivedAmount, order.currency)}</span>
              </InfoRow>
            ) : null}
            <div className='text-muted-foreground space-y-1 border-t pt-3 text-xs'>
              <p>
                {t('common.createdBy', { name: order.createdBy.name ?? t('common.system'), createdAt: formatTime(order.createdAt) })}
              </p>
              {order.orderedAt ? <p>{t('erp.orderedAt', { orderedAt: formatTime(order.orderedAt) })}</p> : null}
              {order.receivedAt ? <p>{t('erp.receivedAt', { receivedAt: formatTime(order.receivedAt) })}</p> : null}
              {order.cancelledAt ? <p>{t('erp.cancelledAt', { cancelledAt: formatTime(order.cancelledAt) })}</p> : null}
            </div>
          </CardContent>
        </Card>
      </div>
      <PurchaseOrderFormDialog open={editing} order={order} onOpenChange={setEditing} />
      <DeliveryDialog open={!!delivery} mode={delivery ?? 'receive'} order={order} onOpenChange={(open) => !open && setDelivery(null)} />
    </div>
  );
}

export default function PurchaseOrderDetailPage() {
  return (
    <Suspense>
      <PurchaseOrderDetail />
    </Suspense>
  );
}
