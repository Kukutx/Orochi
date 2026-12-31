'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { t } from '@ainative/i18n';
import { AppSidebar } from '@/components/app/app-sidebar';
import { firstAllowedEntry, navigationEntryFor } from '@/components/app/navigation';
import { useSession } from '@/components/app/session-provider';
import { useSidebarPreference } from '@/components/app/sidebar-resizer';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { Spinner } from '@/components/ui/spinner';
import { API_URL, absoluteApiUrl } from '@/lib/config';
import { errorMessage } from '@/lib/errors';

export default function WorkbenchLayout({ children }: { children: React.ReactNode }) {
  const { token, session, loading, error } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !token) {
      router.replace('/login');
    }
  }, [loading, token, router]);

  if (token && !session && error) {
    return <SessionError />;
  }

  if (loading || !token || !session) {
    return (
      <div className='flex min-h-svh items-center justify-center'>
        <Spinner />
      </div>
    );
  }

  return (
    <WorkbenchFrame>
      <RouteGuard>{children}</RouteGuard>
    </WorkbenchFrame>
  );
}

/** 侧栏和内容区。侧栏的宽窄、收起状态按这台设备上次的样子打开。 */
function WorkbenchFrame({ children }: { children: React.ReactNode }) {
  const [sidebar, setSidebar] = useSidebarPreference();

  return (
    <SidebarProvider
      open={sidebar.open}
      onOpenChange={(open) => setSidebar({ open })}
      style={{ '--sidebar-width': `${sidebar.width}px` } as React.CSSProperties}
    >
      <AppSidebar width={sidebar.width} onWidthChange={(width) => setSidebar({ width })} />
      <SidebarInset className='min-w-0'>
        <header className='flex h-12 shrink-0 items-center gap-2 border-b px-4 md:hidden'>
          <SidebarTrigger aria-label={t('app.openMenu')} />
        </header>
        <div className='flex min-h-0 flex-1 flex-col'>{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}

/** 会话加载失败（服务器没启动、接口地址配置错误、网络断开等）：说明原因，可以重试或退出重新登录。 */
function SessionError() {
  const { error, retry, retrying, signOut } = useSession();

  return (
    <main className='bg-muted/40 flex min-h-svh items-center justify-center p-6'>
      <Card className='w-full max-w-md'>
        <CardHeader>
          <CardTitle className='flex items-center gap-2'>
            <Icons.warning className='text-destructive size-5' />
            {t('app.serviceUnreachable')}
          </CardTitle>
          <CardDescription>{errorMessage(error)}</CardDescription>
        </CardHeader>
        <CardContent className='space-y-2 text-sm'>
          <p className='text-muted-foreground'>{t('app.currentApi')}</p>
          <p className='bg-muted rounded-md px-3 py-2 font-mono text-xs break-all'>{API_URL || t('app.sameOrigin', { url: absoluteApiUrl('') })}</p>
          <p className='text-muted-foreground text-xs'>{t('app.serviceUnreachableHint')}</p>
        </CardContent>
        <CardFooter className='flex flex-wrap justify-end gap-2'>
          <Button variant='outline' onClick={signOut}>
            <Icons.logout />
            {t('app.signOut')}
          </Button>
          <Button disabled={retrying} onClick={retry}>
            {retrying ? <Spinner /> : <Icons.refresh />}
            {t('app.retry')}
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}

/**
 * 页面级权限检查：一级入口需要的功能权限与侧栏一致，没有权限或模块未启用时不渲染页面，
 * 避免页面发出一串注定 403 的请求、显示成空数据。
 */
function RouteGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { can } = useSession();
  const entry = navigationEntryFor(pathname);

  if (!entry || can(entry.feature)) {
    return children;
  }

  const fallback = firstAllowedEntry(can);
  return (
    <div className='p-6'>
      <Empty className='border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <Icons.lock />
          </EmptyMedia>
          <EmptyTitle>{t('app.noAccess')}</EmptyTitle>
          <EmptyDescription>{t('app.noAccessHint', { label: entry.label })}</EmptyDescription>
        </EmptyHeader>
        {fallback ? (
          <EmptyContent>
            <Button variant='outline' asChild>
              <Link href={fallback.href}>{t('app.goTo', { label: fallback.label })}</Link>
            </Button>
          </EmptyContent>
        ) : null}
      </Empty>
    </div>
  );
}
