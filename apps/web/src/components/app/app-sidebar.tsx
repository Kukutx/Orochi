'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import type { TenantSummaryDto } from '@ainative/api-client';
import { localeNames, locales, matchLocale, t } from '@ainative/i18n';
import { Icons } from '@/components/icons';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { useConfirmDiscard } from '@/hooks/use-unsaved-changes';
import { Spinner } from '@/components/ui/spinner';
import { ObjectsNav } from '@/features/objects/objects-nav';
import { api } from '@/lib/api';
import { PRODUCT_NAME } from '@/lib/config';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';
import { navigation, navigationEntryFor } from './navigation';
import { useSession } from './session-provider';
import { SidebarResizer } from './sidebar-resizer';

export function AppSidebar({ width, onWidthChange }: { width: number; onWidthChange: (width: number) => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { session, can, setLanguage, signOut, switchTenant } = useSession();
  const { isMobile, open, setOpenMobile } = useSidebar();
  const { resolvedTheme, setTheme } = useTheme();
  const active = navigationEntryFor(pathname);
  const confirmDiscard = useConfirmDiscard();
  const pending = useQuery({
    queryKey: queryKeys.approvals('pending'),
    queryFn: ({ signal }) => api.approvals.list('pending', signal),
    enabled: can('approvals.view'),
  });
  // 只数自己能处理的：内容看不到的要由别人处理。
  const waiting = pending.data?.filter((approval) => !approval.contentHidden).length ?? 0;
  // 切换失败时由全局错误提示说明原因；成功后回到当前模块的首页，原来打开的记录属于上一个空间。
  const switching = useMutation({
    mutationFn: async (tenant: TenantSummaryDto) => (await confirmDiscard()) && switchTenant(tenant.id),
    onSuccess: (switched, tenant) => {
      if (!switched) {
        return;
      }

      toast.success(t('app.switchedTo', { name: tenant.name }));
      router.push(active?.href ?? '/');
    },
  });
  const choosing = useMutation({
    mutationFn: async (language: string) => {
      if (await confirmDiscard()) {
        await setLanguage(language || null);
      }
    },
  });
  const closeOnMobile = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  return (
    <Sidebar collapsible='icon' mobileTitle={t('app.menu')} className='[&_[data-sidebar=menu-badge]]:opacity-[var(--sidebar-label-opacity,1)] [&_[data-sidebar=menu-button]>:not(:first-child)]:opacity-[var(--sidebar-label-opacity,1)]'>
      {/* 收起后按钮叠到标志下面，去掉页头下边和导航上边的留白，导航图标的位置就和展开时一样，不会往下跳。 */}
      <SidebarHeader className={cn('flex-row items-center gap-1 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:pb-0', isMobile && 'pr-11')}>
        <SidebarMenu className='min-w-0 flex-1'>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size='lg' disabled={switching.isPending} aria-label={t('app.switchWorkspace')} title={session?.tenant.name}>
                  <div className='bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-lg'>
                    {switching.isPending ? <Spinner /> : <Icons.sparkles className='size-4' />}
                  </div>
                  <div className='grid flex-1 text-left text-sm leading-tight'>
                    <span className='truncate font-medium'>{switching.isPending ? t('app.switching') : (session?.tenant.name ?? t('app.workspace'))}</span>
                    <span className='text-muted-foreground truncate text-xs'>{PRODUCT_NAME}</span>
                  </div>
                  <Icons.chevronsUpDown className='ml-auto size-4' />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align='start' className='min-w-56'>
                <DropdownMenuLabel className='text-muted-foreground text-xs'>{t('app.switchWorkspace')}</DropdownMenuLabel>
                {session?.tenants.map((tenant) => {
                  const current = tenant.id === session.tenant.id;
                  return (
                    <DropdownMenuItem key={tenant.id} disabled={switching.isPending} onSelect={() => !current && switching.mutate(tenant)}>
                      {tenant.name}
                      {current ? <Icons.check className='ml-auto size-4' /> : null}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
        {isMobile ? null : <SidebarTrigger aria-label={open ? t('app.collapseSidebar') : t('app.expandSidebar')} title={open ? t('app.collapseSidebar') : t('app.expandSidebar')} className='text-muted-foreground shrink-0' />}
      </SidebarHeader>
      <SidebarContent className='group-data-[collapsible=icon]:overflow-x-hidden group-data-[collapsible=icon]:overflow-y-auto group-data-[collapsible=icon]:[scrollbar-width:none]'>
        <SidebarGroup className='group-data-[collapsible=icon]:pt-0'>
          <SidebarGroupContent>
            <SidebarMenu>
              {navigation
                // 业务对象单独成组，每个对象一个入口。
                .filter((item) => item.href !== '/objects' && can(item.feature))
                .map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton asChild isActive={active?.href === item.href} tooltip={item.label}>
                      <Link href={item.href} onClick={closeOnMobile}>
                        <item.icon />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                    {item.href === '/approvals' && waiting ? (
                      <SidebarMenuBadge aria-label={t('app.waitingApprovals', { waiting })}>{waiting}</SidebarMenuBadge>
                    ) : null}
                  </SidebarMenuItem>
                ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <ObjectsNav onNavigate={closeOnMobile} />
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size='lg' aria-label={t('app.accountMenu')} title={session?.user.displayName}>
                  <div className='bg-muted flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-medium'>
                    {session?.user.displayName.slice(0, 1) ?? t('app.me')}
                  </div>
                  <div className='grid flex-1 text-left text-sm leading-tight'>
                    <span className='truncate font-medium'>{session?.user.displayName}</span>
                    <span className='text-muted-foreground truncate text-xs'>{session?.user.email}</span>
                  </div>
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align='end' side='top' className='min-w-56'>
                <DropdownMenuItem onSelect={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
                  {resolvedTheme === 'dark' ? <Icons.sun className='size-4' /> : <Icons.moon className='size-4' />}
                  {resolvedTheme === 'dark' ? t('app.lightMode') : t('app.darkMode')}
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger disabled={choosing.isPending}>
                    <Icons.language className='size-4' />
                    {t('app.language')}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup value={session?.user.language ?? ''} onValueChange={(language) => choosing.mutate(language)}>
                      <DropdownMenuRadioItem value=''>{t('app.languageOfWorkspace', { language: localeNames[matchLocale([session?.tenant.language]) ?? 'en'] })}</DropdownMenuRadioItem>
                      {locales.map((locale) => (
                        <DropdownMenuRadioItem key={locale} value={locale}>
                          {localeNames[locale]}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={signOut}>
                  <Icons.logout className='size-4' />
                  {t('app.signOut')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarResizer width={width} onWidthChange={onWidthChange} />
    </Sidebar>
  );
}
