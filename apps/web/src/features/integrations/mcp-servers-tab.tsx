'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { t } from '@ainative/i18n';
import { ErrorState } from '@/components/app/query-state';
import { useSession } from '@/components/app/session-provider';
import { EmptyState } from '@/components/app/empty-state';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatTime, mcpApprovalMode } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';
import { McpServerFormDialog } from './mcp-server-form-dialog';

/**
 * 外部 MCP 服务列表：每个服务的工具都会成为平台动作，供智能体、对话和工作流调用。
 */
export function McpServersTab() {
  const router = useRouter();
  const { can } = useSession();
  const [creating, setCreating] = useState(false);
  const servers = useQuery({ queryKey: queryKeys.mcpServers, queryFn: ({ signal }) => api.integrations.mcpServers(signal) });

  return (
    <div className='space-y-4'>
      <div className='flex flex-wrap items-start justify-between gap-4'>
        <p className='text-muted-foreground max-w-2xl text-sm'>
          {t('integrations.tabHint')}
        </p>
        {can('integrations.manage') ? (
          <Button onClick={() => setCreating(true)}>
            <Icons.add />
            {t('integrations.connectButton')}
          </Button>
        ) : null}
      </div>
      {servers.data?.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('integrations.service')}</TableHead>
              <TableHead>{t('nouns.tool')}</TableHead>
              <TableHead>{t('integrations.agentCalls')}</TableHead>
              <TableHead>{t('common.status')}</TableHead>
              <TableHead>{t('integrations.toolsUpdated')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {servers.data.map((server) => {
              const enabledTools = server.tools.filter((t) => t.enabled).length;
              return (
                <TableRow key={server.id}>
                  <TableCell>
                    <Link href={`/integrations/mcp/view?id=${server.id}`} className='font-medium hover:underline'>
                      {server.name}
                    </Link>
                    <div className='text-muted-foreground font-mono text-xs'>{server.key}</div>
                  </TableCell>
                  <TableCell className='text-sm'>
                    {enabledTools === server.tools.length ? t('integrations.toolCount', { count: server.tools.length }) : t('integrations.toolsEnabled', { enabled: enabledTools, count: server.tools.length })}
                  </TableCell>
                  <TableCell className='text-sm'>{mcpApprovalMode[server.approvalMode].label}</TableCell>
                  <TableCell>
                    {!server.isEnabled ? (
                      <Badge variant='outline'>{t('common.disabled')}</Badge>
                    ) : server.lastError ? (
                      <Badge variant='destructive' title={server.lastError}>
                        {t('integrations.connectionProblem')}
                      </Badge>
                    ) : (
                      <Badge variant='success'>{t('common.active')}</Badge>
                    )}
                  </TableCell>
                  <TableCell className='text-muted-foreground text-sm'>{formatTime(server.toolsRefreshedAt)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : servers.isPending ? (
        <Skeleton className='h-40 w-full' />
      ) : servers.isError ? (
        <ErrorState query={servers} />
      ) : (
        <EmptyState title={t('integrations.noServices')} description={t('integrations.noServicesHint')} />
      )}
      <McpServerFormDialog open={creating} onOpenChange={setCreating} onSaved={(server) => router.push(`/integrations/mcp/view?id=${server.id}`)} />
    </div>
  );
}
