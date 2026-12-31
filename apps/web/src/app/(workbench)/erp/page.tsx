'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { t } from '@ainative/i18n';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState, InlineError, type QueryStatus } from '@/components/app/query-state';
import { useSession } from '@/components/app/session-provider';
import { StatCard } from '@/components/app/stat-card';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ErpNav } from '@/features/erp/erp-nav';
import { PurchaseOrderFormDialog } from '@/features/erp/purchase-order-form-dialog';
import { SalesOrderFormDialog } from '@/features/erp/sales-order-form-dialog';
import { api } from '@/lib/api';
import { formatAmount, formatDate, formatQuantity, formatTotals } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

const LIST_SIZE = 8;

export default function ErpOverviewPage() {
  const { can, session } = useSession();
  const currency = session?.tenant.defaultCurrency ?? '';
  const router = useRouter();
  const [creating, setCreating] = useState<'sales' | 'purchase' | null>(null);
  const summary = useQuery({ queryKey: queryKeys.erpSummary, queryFn: ({ signal }) => api.erp.summary.get(signal) });
  const toShip = useQuery({
    queryKey: queryKeys.erpSalesOrders({ pending: true, size: LIST_SIZE }),
    queryFn: ({ signal }) => api.erp.salesOrders.list(undefined, undefined, undefined, undefined, undefined, 1, LIST_SIZE, true, signal),
  });
  const incoming = useQuery({
    queryKey: queryKeys.erpPurchaseOrders({ pending: true, size: LIST_SIZE }),
    queryFn: ({ signal }) => api.erp.purchaseOrders.list(undefined, undefined, undefined, 1, LIST_SIZE, true, signal),
  });
  const lowStock = useQuery({
    queryKey: queryKeys.erpProducts({ lowStockOnly: true, size: LIST_SIZE }),
    queryFn: ({ signal }) => api.erp.products.list(undefined, undefined, true, undefined, 1, LIST_SIZE, signal),
  });

  return (
    <div className='space-y-6 p-6'>
      <PageHeader
        title={t('common.ordersAndStock')}
        description={t('erp.intro')}
        actions={
          <>
            {can('erp.purchase') ? (
              <Button variant='outline' onClick={() => setCreating('purchase')}>
                <Icons.add />
                {t('erp.newPurchaseOrder')}
              </Button>
            ) : null}
            {can('erp.sales') ? (
              <Button onClick={() => setCreating('sales')}>
                <Icons.add />
                {t('erp.newSalesOrder')}
              </Button>
            ) : null}
          </>
        }
      />
      <ErpNav />
      {summary.data ? (
        <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
          <StatCard label={t('erp.shippedThisMonth')} hint={t('erp.lessCustomerReturns')} value={formatTotals(summary.data.shippedThisMonth, currency)} />
          <StatCard label={t('erp.marginThisMonth')} hint={t('erp.marginHint')} value={formatTotals(summary.data.grossProfitThisMonth, currency)} />
          <StatCard
            label={t('erp.toShip')}
            hint={t('erp.toShipHint')}
            value={t('erp.orderCount', { count: summary.data.toShipSalesOrders })}
            detail={summary.data.toShipSalesOrders ? formatTotals(summary.data.toShipTotals, currency) : undefined}
          />
          <StatCard label={t('erp.receivedThisMonth')} hint={t('erp.lessSupplierReturns')} value={formatTotals(summary.data.receivedThisMonth, currency)} detail={t('erp.purchaseOrdersOpen', { count: summary.data.openPurchaseOrders })} />
          <StatCard label={t('erp.stockValue')} hint={t('erp.stockValueHint')} value={formatTotals(summary.data.stockValue, currency)} />
          <StatCard
            label={t('analytics.lowStock')}
            hint={t('erp.lowStockHint')}
            value={t('erp.productCount', { count: summary.data.lowStockProducts })}
            detail={t('erp.ofActiveProducts', { count: summary.data.activeProducts })}
            tone={summary.data.lowStockProducts ? 'warning' : undefined}
          />
        </div>
      ) : summary.isError ? (
        <ErrorState query={summary} />
      ) : (
        <Skeleton className='h-24 w-full' />
      )}
      <div className='grid gap-6 lg:grid-cols-3'>
        <ListCard title={t('erp.salesToShip')} href='/erp/sales-orders' empty={t('erp.noSalesToShip')} query={toShip}>
          {toShip.data?.items.map((o) => (
            <Row
              key={o.id}
              href={`/erp/sales-orders/view?id=${o.id}`}
              title={`${o.number} · ${o.companyName ?? t('erp.noCustomer')}`}
              hint={`${o.status === 'partially_shipped' ? t('erp.partlyShipped') : t('erp.orderedOnDate', { date: formatDate(o.orderDate) })} · ${o.warehouseName}`}
              value={formatAmount(o.total, o.currency)}
            />
          ))}
        </ListCard>
        <ListCard title={t('erp.purchasesToReceive')} href='/erp/purchase-orders' empty={t('erp.noPurchasesToReceive')} query={incoming}>
          {incoming.data?.items.map((o) => (
            <Row
              key={o.id}
              href={`/erp/purchase-orders/view?id=${o.id}`}
              title={`${o.number} · ${o.supplierName ?? t('nouns.supplier')}`}
              hint={o.status === 'partially_received' ? t('erp.partlyReceived') : o.expectedDate ? t('erp.expectedOn', { date: formatDate(o.expectedDate) }) : t('erp.orderedOnDate', { date: formatDate(o.orderDate) })}
              value={formatAmount(o.total, o.currency)}
            />
          ))}
        </ListCard>
        <ListCard title={t('erp.toReorder')} href='/erp/inventory?low=1' empty={t('erp.nothingLow')} query={lowStock}>
          {lowStock.data?.items.map((p) => (
            <Row
              key={p.id}
              href={`/erp/products/view?id=${p.id}`}
              title={p.name}
              hint={t('erp.skuAndReorder', { sku: p.sku, point: formatQuantity(p.reorderPoint, p.unit) })}
              value={t('erp.availableCount', { count: formatQuantity(p.available, p.unit) })}
              warning
            />
          ))}
        </ListCard>
      </div>
      <SalesOrderFormDialog
        open={creating === 'sales'}
        onOpenChange={(open) => setCreating(open ? 'sales' : null)}
        onSaved={(o) => router.push(`/erp/sales-orders/view?id=${o.id}`)}
      />
      <PurchaseOrderFormDialog
        open={creating === 'purchase'}
        onOpenChange={(open) => setCreating(open ? 'purchase' : null)}
        onSaved={(o) => router.push(`/erp/purchase-orders/view?id=${o.id}`)}
      />
    </div>
  );
}

function ListCard({ title, href, empty, query, children }: { title: string; href: string; empty: string; query: QueryStatus & { isPending: boolean }; children?: React.ReactNode[] }) {
  return (
    <Card>
      <CardHeader className='flex flex-row items-center justify-between gap-3'>
        <CardTitle>{title}</CardTitle>
        <Link href={href} className='text-muted-foreground hover:text-foreground shrink-0 text-xs whitespace-nowrap'>
          {t('common.viewAll')}
        </Link>
      </CardHeader>
      <CardContent>
        {query.isPending ? (
          <Skeleton className='h-24 w-full' />
        ) : query.isError && !children?.length ? (
          <InlineError query={query} />
        ) : children?.length ? (
          <ul className='divide-y text-sm'>{children}</ul>
        ) : (
          <p className='text-muted-foreground text-sm'>{empty}</p>
        )}
      </CardContent>
    </Card>
  );
}

function Row({ href, title, hint, value, warning }: { href: string; title: string; hint: string; value: string; warning?: boolean }) {
  return (
    <li className='flex items-center gap-3 py-2'>
      <div className='min-w-0 flex-1'>
        <Link href={href} className='block truncate font-medium hover:underline'>
          {title}
        </Link>
        <p className='text-muted-foreground truncate text-xs'>{hint}</p>
      </div>
      <span className={warning ? 'shrink-0 text-xs font-medium text-warning tabular-nums' : 'shrink-0 tabular-nums'}>{value}</span>
    </li>
  );
}
