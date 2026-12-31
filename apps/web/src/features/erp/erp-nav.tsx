'use client';

import { t } from '@ainative/i18n';
import { SectionTabs, type SectionTab } from '@/components/app/section-tabs';

const tabs: SectionTab[] = [
  { href: '/erp', get label() { return t('common.overview'); }, match: (path) => path === '/erp' },
  { href: '/erp/sales-orders', get label() { return t('nouns.salesOrders'); }, match: (path) => path.startsWith('/erp/sales-orders') },
  { href: '/erp/purchase-orders', get label() { return t('nouns.purchaseOrders'); }, match: (path) => path.startsWith('/erp/purchase-orders') },
  { href: '/erp/inventory', get label() { return t('nouns.stock'); }, match: (path) => path.startsWith('/erp/inventory') },
  { href: '/erp/products', get label() { return t('nouns.products'); }, match: (path) => path.startsWith('/erp/products') },
];

/** 进销存各页面顶部的切换条。 */
export function ErpNav() {
  return <SectionTabs tabs={tabs} />;
}
