'use client';

import { t } from '@ainative/i18n';
import { SectionTabs } from '@/components/app/section-tabs';

const tabs = [
  { href: '/analytics', get label() { return t('common.overview'); }, match: (path: string) => path === '/analytics' },
  { href: '/analytics/reports', get label() { return t('nouns.reports'); }, match: (path: string) => path.startsWith('/analytics/reports') },
  { href: '/analytics/explore', get label() { return t('analytics.explore'); }, match: (path: string) => path.startsWith('/analytics/explore') },
];

export function AnalyticsNav() {
  return <SectionTabs tabs={tabs} />;
}
