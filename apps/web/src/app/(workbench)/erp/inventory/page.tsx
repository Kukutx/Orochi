'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ErpStockMovementKind } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { Pager } from '@/components/app/pager';
import { ErrorState } from '@/components/app/query-state';
import { useSession } from '@/components/app/session-provider';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ErpNav } from '@/features/erp/erp-nav';
import { MovementTable } from '@/features/erp/movement-table';
import { AdjustStockDialog, TransferStockDialog } from '@/features/erp/stock-dialogs';
import { WarehouseSelect } from '@/features/erp/warehouse-select';
import { WarehousesDialog } from '@/features/erp/warehouses-dialog';
import { pickOption, useSearchText, useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { erpMovementKind, formatAmount, formatQuantity } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

const PAGE_SIZE = 50;
const ALL = '__all__';

/** 库存页记在地址里的状态：两个标签各自的筛选条件和页码互不影响；productId、low 也是其他页面跳转过来时带的参数。 */
const inventoryDefaults = { tab: '', warehouse: '', productId: '', q: '', low: false, page: 1, kind: '', mpage: 1 };
type InventoryState = typeof inventoryDefaults;
type SetInventoryState = (patch: Partial<InventoryState>) => void;

function Inventory() {
  const { can } = useSession();
  const [filters, setFilters] = useUrlState(inventoryDefaults);
  const productId = filters.productId || undefined;
  const tab = pickOption(filters.tab, ['levels', 'movements']) ?? (productId ? 'movements' : 'levels');
  const warehouseId = filters.warehouse || undefined;
  const [dialog, setDialog] = useState<'adjust' | 'transfer' | 'warehouses' | null>(null);
  const manage = can('erp.inventory');

  return (
    <div className='space-y-6 p-6'>
      <PageHeader
        title={t('nouns.stock')}
        description={t('erp.inventoryIntro')}
        actions={
          <>
            <Button variant='outline' onClick={() => setDialog('warehouses')}>
              <Icons.building />
              {t('nouns.warehouses')}
            </Button>
            {manage ? (
              <>
                <Button variant='outline' onClick={() => setDialog('transfer')}>
                  <Icons.arrowRight />
                  {t('erp.transfer')}
                </Button>
                <Button onClick={() => setDialog('adjust')}>
                  <Icons.adjustments />
                  {t('erp.adjustStock')}
                </Button>
              </>
            ) : null}
          </>
        }
      />
      <ErpNav />
      <Tabs value={tab} onValueChange={(next) => setFilters({ tab: next })}>
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <TabsList>
            <TabsTrigger value='levels'>{t('nouns.stock')}</TabsTrigger>
            <TabsTrigger value='movements'>{t('erp.movements')}</TabsTrigger>
          </TabsList>
          <WarehouseSelect
            value={warehouseId}
            onChange={(next) => setFilters({ warehouse: next ?? '', page: 1, mpage: 1 })}
            allLabel={t('erp.allWarehouses')}
            className='w-auto min-w-36'
          />
        </div>
        <TabsContent value='levels' className='mt-4'>
          <Levels warehouseId={warehouseId} filters={filters} setFilters={setFilters} />
        </TabsContent>
        <TabsContent value='movements' className='mt-4'>
          <Movements warehouseId={warehouseId} productId={productId} filters={filters} setFilters={setFilters} />
        </TabsContent>
      </Tabs>
      <AdjustStockDialog open={dialog === 'adjust'} warehouseId={warehouseId} onOpenChange={(open) => !open && setDialog(null)} />
      <TransferStockDialog open={dialog === 'transfer'} fromWarehouseId={warehouseId} onOpenChange={(open) => !open && setDialog(null)} />
      <WarehousesDialog open={dialog === 'warehouses'} canManage={manage} onOpenChange={(open) => !open && setDialog(null)} />
    </div>
  );
}

function Levels({ warehouseId, filters, setFilters }: { warehouseId?: string; filters: InventoryState; setFilters: SetInventoryState }) {
  const { q: term, low: lowOnly, page } = filters;
  const [search, setSearch] = useSearchText(term, (q) => setFilters({ q, page: 1 }));
  const levels = useQuery({
    queryKey: queryKeys.erpStock({ warehouseId, search: term, lowOnly, page }),
    queryFn: ({ signal }) => api.erp.stock.levels(warehouseId, undefined, term || undefined, lowOnly, page, PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <Card>
      <CardContent className='space-y-4'>
        <div className='flex flex-wrap gap-2'>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('erp.productSearchHint')}
            aria-label={t('erp.searchStock')}
            className='w-56'
          />
          <Select
            value={lowOnly ? 'low' : 'all'}
            onValueChange={(v) => setFilters({ low: v === 'low', page: 1 })}
          >
            <SelectTrigger className='min-w-32'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>{t('common.all')}</SelectItem>
              <SelectItem value='low'>{t('erp.toReorder')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {levels.isPending ? (
          <Skeleton className='h-40 w-full' />
        ) : levels.isError && !levels.data ? (
          <ErrorState query={levels} />
        ) : levels.data?.items.length ? (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('nouns.product')}</TableHead>
                  <TableHead>{t('nouns.warehouse')}</TableHead>
                  <TableHead className='text-right'>{t('erp.onHand')}</TableHead>
                  <TableHead className='text-right'>{t('erp.reserved')}</TableHead>
                  <TableHead className='text-right'>{t('common.availableStock')}</TableHead>
                  <TableHead className='text-right'>{t('erp.stockValue')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {levels.data.items.map((l) => (
                  <TableRow key={`${l.productId}:${l.warehouseId}`}>
                    <TableCell className='max-w-xs'>
                      <Link href={`/erp/products/view?id=${l.productId}`} className='block truncate font-medium hover:underline'>
                        {l.productName}
                      </Link>
                      <span className='text-muted-foreground font-mono text-xs'>{l.sku}</span>
                    </TableCell>
                    <TableCell>{l.warehouseName}</TableCell>
                    <TableCell className='text-right tabular-nums'>{formatQuantity(l.onHand)}</TableCell>
                    <TableCell className='text-muted-foreground text-right tabular-nums'>{formatQuantity(l.reserved)}</TableCell>
                    <TableCell className='text-right font-medium tabular-nums'>{formatQuantity(l.available, l.unit)}</TableCell>
                    <TableCell className='text-muted-foreground text-right tabular-nums' title={t('erp.averageCostOf', { cost: formatAmount(l.averageCost, l.currency) })}>
                      {formatAmount(l.stockValue, l.currency)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={page} pageSize={PAGE_SIZE} total={levels.data.total} onChange={(next) => setFilters({ page: next })} />
          </>
        ) : (
          <EmptyState
            title={lowOnly ? t('erp.nothingToReorder') : t('erp.noStock')}
            description={lowOnly ? t('erp.nothingToReorderHint') : t('erp.noStockHint')}
          />
        )}
      </CardContent>
    </Card>
  );
}

function Movements({
  warehouseId,
  productId,
  filters,
  setFilters,
}: {
  warehouseId?: string;
  productId?: string;
  filters: InventoryState;
  setFilters: SetInventoryState;
}) {
  const kind: ErpStockMovementKind | undefined = pickOption(filters.kind, erpMovementKind);
  const page = filters.mpage;
  const movements = useQuery({
    queryKey: queryKeys.erpMovements({ warehouseId, productId, kind, page }),
    queryFn: ({ signal }) => api.erp.stock.movements(productId, warehouseId, kind, page, PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });
  const productName = productId ? movements.data?.items[0]?.productName : undefined;

  return (
    <Card>
      <CardContent className='space-y-4'>
        <div className='flex flex-wrap items-center gap-2'>
          <Select
            value={kind ?? ALL}
            onValueChange={(v) => setFilters({ kind: v === ALL ? '' : v, mpage: 1 })}
          >
            <SelectTrigger className='min-w-32'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('common.allTypes')}</SelectItem>
              {Object.entries(erpMovementKind).map(([key, label]) => (
                <SelectItem key={key} value={key}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {productId ? (
            <button
              type='button'
              onClick={() => setFilters({ productId: '', mpage: 1 })}
              className='bg-muted inline-flex h-8 items-center gap-1 rounded-md px-3 text-sm'
              aria-label={t('erp.showAllProducts')}
            >
              {t('erp.onlyProduct', { name: productName ?? t('erp.chosenProduct') })}
              <Icons.close className='size-3.5' />
            </button>
          ) : null}
        </div>
        {movements.isPending ? (
          <Skeleton className='h-40 w-full' />
        ) : movements.isError && !movements.data ? (
          <ErrorState query={movements} />
        ) : movements.data?.items.length ? (
          <>
            <MovementTable movements={movements.data.items} showProduct={!productId} />
            <Pager page={page} pageSize={PAGE_SIZE} total={movements.data.total} onChange={(next) => setFilters({ mpage: next })} />
          </>
        ) : (
          <EmptyState title={t('erp.noMovements')} description={t('erp.noMovementsHint')} />
        )}
      </CardContent>
    </Card>
  );
}

export default function InventoryPage() {
  return (
    <Suspense>
      <Inventory />
    </Suspense>
  );
}
