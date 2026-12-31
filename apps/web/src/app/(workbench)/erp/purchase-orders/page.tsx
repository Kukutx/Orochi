'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ErpPurchaseOrderStatus } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { Pager } from '@/components/app/pager';
import { ErrorState } from '@/components/app/query-state';
import { useSession } from '@/components/app/session-provider';
import { StatusBadge } from '@/components/app/status-badge';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ErpNav } from '@/features/erp/erp-nav';
import { PurchaseOrderFormDialog } from '@/features/erp/purchase-order-form-dialog';
import { pickOption, useSearchText, useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { erpPurchaseOrderStatus, formatAmount, formatDate } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

const PAGE_SIZE = 50;
const ALL = '__all__';
const PENDING = 'pending';

export default function PurchaseOrdersPage() {
  return (
    <Suspense>
      <PurchaseOrders />
    </Suspense>
  );
}

function PurchaseOrders() {
  const { can } = useSession();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [filters, setFilters] = useUrlState({ q: '', status: '', page: 1 });
  const { q: term, page } = filters;
  const status: ErpPurchaseOrderStatus | typeof PENDING | undefined = filters.status === PENDING ? PENDING : pickOption(filters.status, erpPurchaseOrderStatus);
  const [search, setSearch] = useSearchText(term, (q) => setFilters({ q, page: 1 }));
  const orders = useQuery({
    queryKey: queryKeys.erpPurchaseOrders({ search: term, status, page }),
    queryFn: ({ signal }) =>
      api.erp.purchaseOrders.list(term || undefined, status === PENDING ? undefined : status, undefined, page, PAGE_SIZE, status === PENDING, signal),
    placeholderData: keepPreviousData,
  });
  const filtered = !!term || !!status;

  return (
    <div className='space-y-6 p-6'>
      <PageHeader
        title={t('nouns.purchaseOrders')}
        description={t('erp.purchasesIntro')}
        actions={
          <>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label={t('erp.searchPurchases')}
              placeholder={t('erp.purchaseSearchHint')}
              className='w-48'
            />
            <Select
              value={status ?? ALL}
              onValueChange={(v) => setFilters({ status: v === ALL ? '' : v, page: 1 })}
            >
              <SelectTrigger className='min-w-28'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t('common.anyStatus')}</SelectItem>
                <SelectItem value={PENDING}>{t('erp.notReceived')}</SelectItem>
                {Object.entries(erpPurchaseOrderStatus).map(([key, meta]) => (
                  <SelectItem key={key} value={key}>
                    {meta.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {can('erp.purchase') ? (
              <Button onClick={() => setCreating(true)}>
                <Icons.add />
                {t('erp.newPurchaseShort')}
              </Button>
            ) : null}
          </>
        }
      />
      <ErpNav />
      {orders.isPending ? (
        <Skeleton className='h-48 w-full' />
      ) : orders.isError && !orders.data ? (
        <ErrorState query={orders} />
      ) : orders.data?.items.length ? (
        <Card>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('erp.orderNumber')}</TableHead>
                  <TableHead>{t('nouns.supplier')}</TableHead>
                  <TableHead>{t('erp.orderDate')}</TableHead>
                  <TableHead>{t('erp.expectedDate')}</TableHead>
                  <TableHead>{t('common.status')}</TableHead>
                  <TableHead className='text-right'>{t('common.amount')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.data.items.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell>
                      <Link href={`/erp/purchase-orders/view?id=${o.id}`} className='font-mono font-medium hover:underline'>
                        {o.number}
                      </Link>
                    </TableCell>
                    <TableCell className='max-w-xs truncate'>{o.supplierName ?? '—'}</TableCell>
                    <TableCell className='text-muted-foreground'>{formatDate(o.orderDate)}</TableCell>
                    <TableCell className='text-muted-foreground'>{formatDate(o.expectedDate)}</TableCell>
                    <TableCell>
                      <StatusBadge meta={erpPurchaseOrderStatus[o.status]} />
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>{formatAmount(o.total, o.currency)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={page} pageSize={PAGE_SIZE} total={orders.data.total} onChange={(next) => setFilters({ page: next })} />
          </CardContent>
        </Card>
      ) : (
        <EmptyState title={filtered ? t('erp.noPurchaseMatches') : t('erp.noPurchases')} description={filtered ? t('common.tryOtherFilters') : t('erp.noPurchasesHint')} />
      )}
      <PurchaseOrderFormDialog open={creating} onOpenChange={setCreating} onSaved={(o) => router.push(`/erp/purchase-orders/view?id=${o.id}`)} />
    </div>
  );
}
