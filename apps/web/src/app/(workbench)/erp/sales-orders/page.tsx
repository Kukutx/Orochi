'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ErpSalesOrderStatus } from '@ainative/api-client';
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
import { SalesOrderFormDialog } from '@/features/erp/sales-order-form-dialog';
import { pickOption, useSearchText, useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { erpSalesOrderStatus, formatAmount, formatDate } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

const PAGE_SIZE = 50;
const ALL = '__all__';
const PENDING = 'pending';

export default function SalesOrdersPage() {
  return (
    <Suspense>
      <SalesOrders />
    </Suspense>
  );
}

function SalesOrders() {
  const { can, session } = useSession();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [filters, setFilters] = useUrlState({ q: '', status: '', mine: false, page: 1 });
  const { q: term, mine, page } = filters;
  const status: ErpSalesOrderStatus | typeof PENDING | undefined = filters.status === PENDING ? PENDING : pickOption(filters.status, erpSalesOrderStatus);
  const [search, setSearch] = useSearchText(term, (q) => setFilters({ q, page: 1 }));
  const owner = mine ? session?.user.id : undefined;
  const orders = useQuery({
    queryKey: queryKeys.erpSalesOrders({ search: term, status, owner, page }),
    queryFn: ({ signal }) =>
      api.erp.salesOrders.list(term || undefined, status === PENDING ? undefined : status, undefined, undefined, owner, page, PAGE_SIZE, status === PENDING, signal),
    placeholderData: keepPreviousData,
  });
  const filtered = !!term || !!status || mine;

  return (
    <div className='space-y-6 p-6'>
      <PageHeader
        title={t('nouns.salesOrders')}
        description={t('erp.salesIntro')}
        actions={
          <>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label={t('erp.searchSales')}
              placeholder={t('erp.salesSearchHint')}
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
                <SelectItem value={PENDING}>{t('erp.notShipped')}</SelectItem>
                {Object.entries(erpSalesOrderStatus).map(([key, meta]) => (
                  <SelectItem key={key} value={key}>
                    {meta.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={mine ? 'mine' : 'all'}
              onValueChange={(v) => setFilters({ mine: v === 'mine', page: 1 })}
            >
              <SelectTrigger className='min-w-28'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='all'>{t('erp.allOrders')}</SelectItem>
                <SelectItem value='mine'>{t('common.mine')}</SelectItem>
              </SelectContent>
            </Select>
            {can('erp.sales') ? (
              <Button onClick={() => setCreating(true)}>
                <Icons.add />
                {t('erp.newOrder')}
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
                  <TableHead>{t('nouns.customer')}</TableHead>
                  <TableHead>{t('erp.orderDate')}</TableHead>
                  <TableHead>{t('common.status')}</TableHead>
                  <TableHead className='text-right'>{t('common.amount')}</TableHead>
                  <TableHead>{t('common.owner')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.data.items.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell>
                      <Link href={`/erp/sales-orders/view?id=${o.id}`} className='font-mono font-medium hover:underline'>
                        {o.number}
                      </Link>
                    </TableCell>
                    <TableCell className='max-w-xs'>
                      <span className='block truncate'>{o.companyName ?? '—'}</span>
                      {o.dealTitle ? <span className='text-muted-foreground block truncate text-xs'>{t('erp.dealLine', { title: o.dealTitle })}</span> : null}
                    </TableCell>
                    <TableCell className='text-muted-foreground'>{formatDate(o.orderDate)}</TableCell>
                    <TableCell>
                      <StatusBadge meta={erpSalesOrderStatus[o.status]} />
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>{formatAmount(o.total, o.currency)}</TableCell>
                    <TableCell className='text-muted-foreground'>{o.owner?.name ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={page} pageSize={PAGE_SIZE} total={orders.data.total} onChange={(next) => setFilters({ page: next })} />
          </CardContent>
        </Card>
      ) : (
        <EmptyState
          title={filtered ? t('erp.noOrderMatches') : t('erp.noSales')}
          description={filtered ? t('common.tryOtherFilters') : t('erp.noSalesHint')}
        />
      )}
      <SalesOrderFormDialog open={creating} onOpenChange={setCreating} onSaved={(o) => router.push(`/erp/sales-orders/view?id=${o.id}`)} />
    </div>
  );
}
