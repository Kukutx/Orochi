'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { t } from '@ainative/i18n';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { Pager } from '@/components/app/pager';
import { ErrorState } from '@/components/app/query-state';
import { useSession } from '@/components/app/session-provider';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ErpNav } from '@/features/erp/erp-nav';
import { ProductFormDialog } from '@/features/erp/product-form-dialog';
import { useSearchText, useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { formatAmount, formatQuantity } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 50;
const ALL = '__all__';

export default function ErpProductsPage() {
  return (
    <Suspense>
      <ErpProducts />
    </Suspense>
  );
}

function ErpProducts() {
  const { can } = useSession();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [filters, setFilters] = useUrlState({ q: '', category: '', inactive: false, page: 1 });
  const { q: term, inactive: includeInactive, page } = filters;
  const category = filters.category || undefined;
  const [search, setSearch] = useSearchText(term, (q) => setFilters({ q, page: 1 }));
  const categories = useQuery({ queryKey: queryKeys.erpCategories, queryFn: ({ signal }) => api.erp.products.categories(signal) });
  const products = useQuery({
    queryKey: queryKeys.erpProducts({ search: term, category, includeInactive, page }),
    queryFn: ({ signal }) => api.erp.products.list(term || undefined, category, undefined, includeInactive, page, PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });
  const filtered = !!term || !!category;

  return (
    <div className='space-y-6 p-6'>
      <PageHeader
        title={t('nouns.products')}
        description={t('erp.productsIntro')}
        actions={
          <>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('erp.productSearchShort')}
              aria-label={t('erp.searchProducts')}
              className='w-48'
            />
            {categories.data?.length ? (
              <Select
                value={category ?? ALL}
                onValueChange={(v) => setFilters({ category: v === ALL ? '' : v, page: 1 })}
              >
                <SelectTrigger className='min-w-32'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t('erp.allCategories')}</SelectItem>
                  {categories.data.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
            <Select
              value={includeInactive ? 'all' : 'active'}
              onValueChange={(v) => setFilters({ inactive: v === 'all', page: 1 })}
            >
              <SelectTrigger className='min-w-28'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='active'>{t('erp.active')}</SelectItem>
                <SelectItem value='all'>{t('erp.inclInactive')}</SelectItem>
              </SelectContent>
            </Select>
            {can('erp.inventory') ? (
              <Button onClick={() => setCreating(true)}>
                <Icons.add />
                {t('erp.newProduct')}
              </Button>
            ) : null}
          </>
        }
      />
      <ErpNav />
      {products.isPending ? (
        <Skeleton className='h-48 w-full' />
      ) : products.isError && !products.data ? (
        <ErrorState query={products} />
      ) : products.data?.items.length ? (
        <Card>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('erp.sku')}</TableHead>
                  <TableHead>{t('common.name')}</TableHead>
                  <TableHead className='text-right'>{t('erp.price')}</TableHead>
                  <TableHead className='text-right'>{t('erp.onHand')}</TableHead>
                  <TableHead className='text-right'>{t('erp.reserved')}</TableHead>
                  <TableHead className='text-right'>{t('common.availableStock')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.data.items.map((p) => (
                  <TableRow key={p.id} className={cn(!p.isActive && 'text-muted-foreground')}>
                    <TableCell className='font-mono text-xs'>{p.sku}</TableCell>
                    <TableCell className='max-w-xs'>
                      <Link href={`/erp/products/view?id=${p.id}`} className='font-medium hover:underline'>
                        {p.name}
                      </Link>
                      <div className='mt-1 flex flex-wrap gap-1'>
                        {p.category ? (
                          <Badge variant='outline' className='text-xs font-normal'>
                            {p.category}
                          </Badge>
                        ) : null}
                        {p.isActive ? null : (
                          <Badge variant='outline' className='text-xs font-normal'>
                            {t('erp.inactive')}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>{formatAmount(p.price, p.currency)}</TableCell>
                    {p.trackInventory ? (
                      <>
                        <TableCell className='text-right tabular-nums'>{formatQuantity(p.onHand)}</TableCell>
                        <TableCell className='text-muted-foreground text-right tabular-nums'>{formatQuantity(p.reserved)}</TableCell>
                        <TableCell className={cn('text-right font-medium tabular-nums', p.lowStock && 'text-warning')}>
                          {formatQuantity(p.available, p.unit)}
                        </TableCell>
                      </>
                    ) : (
                      <TableCell colSpan={3} className='text-muted-foreground text-right text-xs'>
                        {t('erp.notStocked')}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={page} pageSize={PAGE_SIZE} total={products.data.total} onChange={(next) => setFilters({ page: next })} />
          </CardContent>
        </Card>
      ) : (
        <EmptyState
          title={filtered ? t('erp.noProductFound') : t('erp.noProducts')}
          description={filtered ? t('erp.noProductFoundHint') : t('erp.noProductsHint')}
        />
      )}
      <ProductFormDialog open={creating} onOpenChange={setCreating} onSaved={(p) => router.push(`/erp/products/view?id=${p.id}`)} />
    </div>
  );
}
