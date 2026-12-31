import { t } from '@ainative/i18n';
import { Icons } from '@/components/icons';

export interface NavigationEntry {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /** 进入这个入口需要的功能权限；所属模块停用时同样不可用（见 sessionCan）。 */
  feature: string;
}

/** 工作台的一级入口：侧栏导航、页面权限检查和登录后的默认页都以它为准。 */
export const navigation: NavigationEntry[] = [
  { href: '/chat', get label() { return t('nouns.chat'); }, icon: Icons.chat, feature: 'chat.use' },
  { href: '/agents', get label() { return t('nouns.agents'); }, icon: Icons.teams, feature: 'agents.view' },
  { href: '/tasks', get label() { return t('nouns.tasks'); }, icon: Icons.checks, feature: 'tasks.view' },
  { href: '/projects', get label() { return t('nouns.projects'); }, icon: Icons.project, feature: 'projects.view' },
  { href: '/crm', get label() { return t('nouns.customers'); }, icon: Icons.crm, feature: 'crm.view' },
  { href: '/erp', get label() { return t('common.ordersAndStock'); }, icon: Icons.product, feature: 'erp.view' },
  { href: '/objects', get label() { return t('nouns.customObjects'); }, icon: Icons.objects, feature: 'objects.view' },
  { href: '/knowledge', get label() { return t('nouns.knowledgeBase'); }, icon: Icons.knowledge, feature: 'knowledge.view' },
  { href: '/analytics', get label() { return t('common.analytics'); }, icon: Icons.analytics, feature: 'analytics.view' },
  { href: '/workflows', get label() { return t('common.automation'); }, icon: Icons.workflow, feature: 'workflows.view' },
  { href: '/integrations', get label() { return t('common.integrations'); }, icon: Icons.integration, feature: 'integrations.view' },
  { href: '/runs', get label() { return t('nouns.runs'); }, icon: Icons.clock, feature: 'runs.view' },
  { href: '/approvals', get label() { return t('nouns.approvals'); }, icon: Icons.badgeCheck, feature: 'approvals.view' },
  { href: '/settings', get label() { return t('common.settings'); }, icon: Icons.settings, feature: 'platform.members.view' },
];

/** 路径所属的一级入口（例如 /crm/deals/view 属于「客户」）；不属于任何入口时返回 undefined。 */
export function navigationEntryFor(pathname: string) {
  // 静态导出后路径可能带结尾斜杠。
  const path = pathname.replace(/\/+$/, '') || '/';
  return navigation.find((entry) => path === entry.href || path.startsWith(`${entry.href}/`));
}

/** 当前身份可以进入的第一个入口，作为首页和登录后的默认页。 */
export function firstAllowedEntry(can: (feature: string) => boolean) {
  return navigation.find((entry) => can(entry.feature));
}
