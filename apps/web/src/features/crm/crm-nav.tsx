'use client';

import { t } from '@ainative/i18n';
import { SectionTabs, type SectionTab } from '@/components/app/section-tabs';

const tabs: SectionTab[] = [
  { href: '/crm', get label() { return t('nouns.deals'); }, match: (path) => path === '/crm' || path.startsWith('/crm/deals') },
  { href: '/crm/companies', get label() { return t('nouns.customers'); }, match: (path) => path.startsWith('/crm/companies') },
  { href: '/crm/contacts', get label() { return t('nouns.contacts'); }, match: (path) => path.startsWith('/crm/contacts') },
];

/** 客户管理各页面顶部的切换条。 */
export function CrmNav() {
  return <SectionTabs tabs={tabs} />;
}
