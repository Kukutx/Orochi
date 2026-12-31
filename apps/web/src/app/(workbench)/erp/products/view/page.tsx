'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { t } from '@ainative/i18n';
import { DetailState } from '@/components/app/query-state';
import { useConfirm } from '@/components/app/confirm-provider';
import { useSession } from '@/components/app/session-provider';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { InfoRow } from '@/components/app/info-row';
import { MovementTable } from '@/features/erp/movement-table';
import { ProductFormDialog } from '@/features/erp/product-form-dialog';
import { AdjustStockDialog, TransferStockDialog } from '@/features/erp/stock-dialogs';
import { RelatedRecords } from '@/features/objects/related-records';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { api } from '@/lib/api';
import { formatAmount, formatQuantity, formatTime } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

function ProductDetail() {
  const id = useSearchParams().get('id') ?? '';
  const router = useRouter();
  const { can } = useSession();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [adjusting, setAdjusting] = useState<{ warehouseId?: string } | null>(null);
  const [transferring, setTransferring] = useState<{ warehouseId?: string } | null>(null);
  const detail = useQuery({ queryKey: queryKeys.erpProduct(id), queryFn: ({ signal }) => api.erp.products.get(id, signal), enabled: !!id });
  const remove = useMutation({
    mutationFn: () => api.erp.products.delete(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['erp'] });
      router.replace('/erp/products');
    },
  });

  useDocumentTitle(detail.data?.product.name ?? t('nouns.product'));

  if (!detail.data) {
    return <DetailState id={id} query={detail} subject={t('nouns.product')} back={{ href: '/erp/products', label: t('nouns.products') }} />;
  }

  const { product, levels, movements } = detail.data;
  const manage = can('erp.inventory');

  return (
    <div className='space-y-6 p-6'>
      <Link href='/erp/products' className='text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm'>
        <Icons.chevronLeft className='size-4' />
        {t('nouns.products')}
      </Link>
      <div className='flex flex-wrap items-start justify-between gap-4'>
        <div className='space-y-2'>
          <div className='flex flex-wrap items-center gap-2'>
            <h1 className='text-2xl font-semibold tracking-tight'>{product.name}</h1>
            {product.isActive ? null : <Badge variant='outline'>{t('erp.inactive')}</Badge>}
            {product.lowStock ? <Badge variant='destructive'>{t('erp.toReorder')}</Badge> : null}
          </div>
          <p className='text-muted-foreground font-mono text-sm'>{product.sku}</p>
        </div>
        {manage ? (
          <div className='flex flex-wrap gap-2'>
            {product.trackInventory ? (
              <>
                <Button variant='outline' onClick={() => setAdjusting({})}>
                  <Icons.adjustments />
                  {t('erp.adjustStock')}
                </Button>
                <Button variant='outline' onClick={() => setTransferring({})}>
                  <Icons.arrowRight />
                  {t('erp.transfer')}
                </Button>
              </>
            ) : null}
            <Button variant='outline' onClick={() => setEditing(true)}>
              <Icons.edit />
              {t('common.edit')}
            </Button>
            <Button
              variant='ghost'
              disabled={remove.isPending}
              onClick={() =>
                void confirm({ title: t('erp.deleteProduct', { name: product.name }), description: t('erp.deleteProductHint'), confirmLabel: t('common.delete') }).then(
                  (ok) => ok && remove.mutate(),
                )
              }
            >
              <Icons.trash />
              {t('common.delete')}
            </Button>
          </div>
        ) : null}
      </div>
      <div className='grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]'>
        <div className='min-w-0 space-y-6'>
          {product.trackInventory ? (
            <Card>
              <CardHeader>
                <CardTitle>
                  {t('nouns.stock')} <span className='text-muted-foreground font-normal'>{t('erp.availableCount', { count: formatQuantity(product.available, product.unit) })}</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {levels.length ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('nouns.warehouse')}</TableHead>
                        <TableHead className='text-right'>{t('erp.onHand')}</TableHead>
                        <TableHead className='text-right'>{t('erp.reserved')}</TableHead>
                        <TableHead className='text-right'>{t('common.availableStock')}</TableHead>
                        <TableHead className='text-right'>{t('erp.averageCost')}</TableHead>
                        <TableHead className='text-right'>{t('erp.value')}</TableHead>
                        {manage ? <TableHead className='w-24' /> : null}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {levels.map((l) => (
                        <TableRow key={l.warehouseId}>
                          <TableCell>{l.warehouseName}</TableCell>
                          <TableCell className='text-right tabular-nums'>{formatQuantity(l.onHand)}</TableCell>
                          <TableCell className='text-muted-foreground text-right tabular-nums'>{formatQuantity(l.reserved)}</TableCell>
                          <TableCell className='text-right font-medium tabular-nums'>{formatQuantity(l.available, l.unit)}</TableCell>
                          <TableCell className='text-muted-foreground text-right tabular-nums'>{formatAmount(l.averageCost, l.currency)}</TableCell>
                          <TableCell className='text-right tabular-nums'>{formatAmount(l.stockValue, l.currency)}</TableCell>
                          {manage ? (
                            <TableCell className='text-right'>
                              <Button size='sm' variant='ghost' onClick={() => setAdjusting({ warehouseId: l.warehouseId })}>
                                {t('erp.stocktake')}
                              </Button>
                            </TableCell>
                          ) : null}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className='text-muted-foreground text-sm'>{t('erp.noStockOfProduct')}</p>
                )}
              </CardContent>
            </Card>
          ) : null}
          <Card>
            <CardHeader>
              <CardTitle>{t('erp.stockMovements')}</CardTitle>
            </CardHeader>
            <CardContent>
              {movements.length ? (
                <>
                  <MovementTable movements={movements} />
                  <Link href={`/erp/inventory?productId=${product.id}`} className='text-muted-foreground hover:text-foreground mt-3 inline-block text-xs'>
                    {t('erp.allMovements')}
                  </Link>
                </>
              ) : (
                <p className='text-muted-foreground text-sm'>{t('erp.noMovementsYet')}</p>
              )}
            </CardContent>
          </Card>
        </div>
        <div className='space-y-6'>
          <Card>
            <CardHeader>
              <CardTitle>{t('common.details')}</CardTitle>
            </CardHeader>
            <CardContent className='space-y-3 text-sm'>
              <InfoRow icon={Icons.tag} label={t('common.category')}>
                {product.category || null}
              </InfoRow>
              <InfoRow icon={Icons.product} label={t('erp.unit')}>
                {product.unit}
              </InfoRow>
              <InfoRow icon={Icons.creditCard} label={t('erp.price')}>
                <span className='tabular-nums'>{formatAmount(product.price, product.currency)}</span>
              </InfoRow>
              <InfoRow icon={Icons.billing} label={t('erp.cost')}>
                <span className='tabular-nums'>{formatAmount(product.cost, product.currency)}</span>
              </InfoRow>
              {product.trackInventory ? (
                <>
                  <InfoRow icon={Icons.chartLine} label={t('erp.averageCost')}>
                    {product.averageCost !== undefined ? <span className='tabular-nums'>{formatAmount(product.averageCost, product.currency)}</span> : null}
                  </InfoRow>
                  <InfoRow icon={Icons.receipt} label={t('erp.stockValue')}>
                    <span className='tabular-nums'>{formatAmount(product.stockValue, product.currency)}</span>
                  </InfoRow>
                </>
              ) : null}
              <InfoRow icon={Icons.warning} label={t('erp.reorderPointShort')}>
                {product.trackInventory ? (product.reorderPoint !== undefined ? formatQuantity(product.reorderPoint, product.unit) : t('erp.noReminder')) : t('erp.notStocked')}
              </InfoRow>
              {product.description ? <p className='border-t pt-3 whitespace-pre-wrap'>{product.description}</p> : null}
              <p className='text-muted-foreground border-t pt-3 text-xs'>{t('common.updatedOn', { time: formatTime(product.updatedAt) })}</p>
            </CardContent>
          </Card>
          <RelatedRecords target='erp_product' id={product.id} name={product.name} />
        </div>
      </div>
      <ProductFormDialog open={editing} product={product} onOpenChange={setEditing} />
      <AdjustStockDialog open={!!adjusting} product={product} warehouseId={adjusting?.warehouseId} onOpenChange={(open) => !open && setAdjusting(null)} />
      <TransferStockDialog open={!!transferring} product={product} onOpenChange={(open) => !open && setTransferring(null)} />
    </div>
  );
}

export default function ProductDetailPage() {
  return (
    <Suspense>
      <ProductDetail />
    </Suspense>
  );
}
