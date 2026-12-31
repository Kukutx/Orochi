'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ErpOrderLineDto, ErpQuantityLineRequest } from '@ainative/api-client';
import { toast } from 'sonner';
import { t } from '@ainative/i18n';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatQuantity } from '@/lib/labels';
import { WarehouseSelect } from './warehouse-select';

export type DeliveryMode = 'ship' | 'receive' | 'sales_return' | 'purchase_return';

const modes: Record<DeliveryMode, { title: string; limit: string; submit: string; note: string; placeholder: string; returns: boolean }> = {
  ship: {
    get title() { return t('erp.ship'); },
    get limit() { return t('erp.leftToShip'); },
    get submit() { return t('erp.confirmShipping'); },
    get note() { return t('common.note'); },
    get placeholder() { return t('erp.trackingExample'); },
    returns: false,
  },
  receive: {
    get title() { return t('erp.receiveGoods'); },
    get limit() { return t('erp.leftToReceive'); },
    get submit() { return t('erp.confirmReceiving'); },
    get note() { return t('common.note'); },
    get placeholder() { return t('erp.deliveryNoteExample'); },
    returns: false,
  },
  sales_return: {
    get title() { return t('erp.customerReturn'); },
    get limit() { return t('erp.returnable'); },
    get submit() { return t('erp.recordReturn'); },
    get note() { return t('erp.returnReason'); },
    get placeholder() { return t('erp.returnReasonExample'); },
    returns: true,
  },
  purchase_return: {
    get title() { return t('erp.supplierReturn'); },
    get limit() { return t('erp.returnable'); },
    get submit() { return t('erp.recordReturn'); },
    get note() { return t('erp.returnReason'); },
    get placeholder() { return t('erp.returnQualityExample'); },
    returns: true,
  },
};

function description(mode: DeliveryMode, warehouseName: string) {
  switch (mode) {
    case 'ship':
      return t('erp.shipHint', { warehouse: warehouseName });
    case 'receive':
      return t('erp.receiveHint', { warehouse: warehouseName });
    case 'sales_return':
      return t('erp.customerReturnHint');
    case 'purchase_return':
      return t('erp.supplierReturnHint');
  }
}

interface DeliveryOrder {
  id: string;
  warehouseId: string;
  warehouseName: string;
  lines: ErpOrderLineDto[];
}

/** 发货、收货、客户退货、退给供应商：逐行填写本次数量。发货和收货默认填满剩下的数量，退货默认为 0。 */
export function DeliveryDialog({
  open,
  mode,
  order,
  onOpenChange,
}: {
  open: boolean;
  mode: DeliveryMode;
  order: DeliveryOrder;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-xl'>{open ? <DeliveryForm mode={mode} order={order} onClose={() => onOpenChange(false)} /> : null}</DialogContent>
    </Dialog>
  );
}

function DeliveryForm({ mode, order, onClose }: { mode: DeliveryMode; order: DeliveryOrder; onClose: () => void }) {
  const queryClient = useQueryClient();
  const meta = modes[mode];
  const lines = order.lines
    .map((line) => ({ line, limit: meta.returns ? line.delivered - line.returned : line.quantity - line.delivered }))
    .filter((l) => l.limit > 0);
  const [quantities, setQuantities] = useState<Record<string, string>>(() =>
    Object.fromEntries(lines.map(({ line, limit }) => [line.productId, meta.returns ? '' : String(limit)])),
  );
  const [warehouseId, setWarehouseId] = useState<string | undefined>(order.warehouseId);
  const [note, setNote] = useState('');
  const picked: ErpQuantityLineRequest[] = lines
    .map(({ line }) => ({ productId: line.productId, quantity: Number(quantities[line.productId] || 0) }))
    .filter((l) => l.quantity > 0);
  const save = useMutation({
    mutationFn: (): Promise<unknown> => {
      switch (mode) {
        case 'ship':
          return api.erp.salesOrders.ship(order.id, { lines: picked, note });
        case 'receive':
          return api.erp.purchaseOrders.receive(order.id, { lines: picked, note });
        case 'sales_return':
          return api.erp.salesOrders.return(order.id, { lines: picked, warehouseId, note });
        case 'purchase_return':
          return api.erp.purchaseOrders.return(order.id, { lines: picked, warehouseId, note });
      }
    },
    onSuccess: async () => {
      toast.success(meta.returns ? t('erp.returnRecorded') : mode === 'ship' ? t('erp.shipped') : t('erp.received'));
      await queryClient.invalidateQueries({ queryKey: ['erp'] });
      onClose();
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
        <DialogTitle>{meta.title}</DialogTitle>
        <DialogDescription>{description(mode, order.warehouseName)}</DialogDescription>
      </DialogHeader>
      {lines.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('nouns.product')}</TableHead>
              <TableHead className='text-right'>{meta.limit}</TableHead>
              <TableHead className='w-32 text-right'>{t('erp.quantityNow')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map(({ line, limit }) => (
              <TableRow key={line.productId}>
                <TableCell className='max-w-56'>
                  <span className='block truncate font-medium'>{line.productName}</span>
                  <span className='text-muted-foreground font-mono text-xs'>{line.sku}</span>
                </TableCell>
                <TableCell className='text-muted-foreground text-right tabular-nums'>{formatQuantity(limit, line.unit)}</TableCell>
                <TableCell>
                  <Input
                    type='number'
                    step='any'
                    min={0}
                    max={limit}
                    value={quantities[line.productId] ?? ''}
                    onChange={(e) => setQuantities((current) => ({ ...current, [line.productId]: e.target.value }))}
                    placeholder='0'
                    aria-label={t('erp.quantityNowOf', { name: line.productName })}
                    className='text-right'
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className='text-muted-foreground text-sm'>{meta.returns ? t('erp.nothingToReturn') : t('erp.allDelivered')}</p>
      )}
      {meta.returns ? (
        <div className='grid gap-2'>
          <Label>{mode === 'sales_return' ? t('erp.returnWarehouse') : t('erp.issueWarehouse')}</Label>
          <WarehouseSelect value={warehouseId} onChange={setWarehouseId} />
        </div>
      ) : null}
      <div className='grid gap-2'>
        <Label htmlFor='delivery-note'>{meta.note}</Label>
        <Input id='delivery-note' value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder={meta.placeholder} />
      </div>
      <DialogFooter>
        <Button type='button' variant='outline' onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type='submit' disabled={save.isPending || !picked.length}>
          {meta.submit}
        </Button>
      </DialogFooter>
    </form>
  );
}
