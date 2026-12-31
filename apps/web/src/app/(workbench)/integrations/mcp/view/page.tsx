'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { McpServerDto, UpdateMcpToolRequest } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { useConfirm } from '@/components/app/confirm-provider';
import { EmptyState } from '@/components/app/empty-state';
import { DetailState } from '@/components/app/query-state';
import { useSession } from '@/components/app/session-provider';
import { Icons } from '@/components/icons';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { McpServerFormDialog } from '@/features/integrations/mcp-server-form-dialog';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { api } from '@/lib/api';
import { formatTime, mcpApprovalMode } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

function McpServerDetail() {
  const id = useSearchParams().get('id') ?? '';
  const router = useRouter();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { can } = useSession();
  const manage = can('integrations.manage');
  const [editing, setEditing] = useState(false);
  const detail = useQuery({ queryKey: queryKeys.mcpServer(id), queryFn: ({ signal }) => api.integrations.getMcpServer(id, signal), enabled: !!id });

  const applied = async (server: McpServerDto) => {
    queryClient.setQueryData(queryKeys.mcpServer(server.id), server);
    await queryClient.invalidateQueries({ queryKey: queryKeys.mcpServers });
    await queryClient.invalidateQueries({ queryKey: queryKeys.actions });
  };
  const refresh = useMutation({
    mutationFn: () => api.integrations.refreshMcpServer(id),
    onSuccess: async (server) => {
      await applied(server);
      if (server.lastError) {
        toast.warning(t('integrations.refreshFailed', { error: server.lastError }));
      } else {
        toast.success(t('integrations.refreshed', { count: server.tools.length }));
      }
    },
  });
  const updateTool = useMutation({
    mutationFn: (request: UpdateMcpToolRequest) => api.integrations.updateMcpTool(id, request),
    onSuccess: applied,
  });
  const remove = useMutation({
    mutationFn: () => api.integrations.deleteMcpServer(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['integrations'] });
      await queryClient.invalidateQueries({ queryKey: queryKeys.actions });
      toast.success(t('common.deleted'));
      router.push('/integrations');
    },
  });

  useDocumentTitle(detail.data?.name ?? t('nouns.externalService'));

  const server = detail.data;
  if (!server) {
    return <DetailState id={id} query={detail} subject={t('nouns.externalService')} back={{ href: '/integrations', label: t('common.integrations') }} />;
  }

  return (
    <div className='space-y-6 p-6'>
      <div className='flex flex-wrap items-start justify-between gap-4'>
        <div className='space-y-2'>
          <Link href='/integrations' className='text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline'>
            <Icons.chevronLeft className='size-4' />
            {t('common.integrations')}
          </Link>
          <div className='flex flex-wrap items-center gap-2'>
            <h1 className='text-2xl font-semibold tracking-tight'>{server.name}</h1>
            {server.isEnabled ? null : <Badge variant='outline'>{t('common.disabled')}</Badge>}
          </div>
          <div className='text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-sm'>
            <span className='font-mono'>{server.key}</span>
            <span className='font-mono break-all'>{server.url}</span>
            <span>{t('integrations.toolsRefreshedAt', { time: formatTime(server.toolsRefreshedAt) })}</span>
          </div>
        </div>
        {manage ? (
          <div className='flex gap-2'>
            <Button variant='outline' disabled={refresh.isPending} onClick={() => refresh.mutate()}>
              {refresh.isPending ? <Icons.spinner className='animate-spin' /> : <Icons.refresh />}
              {t('integrations.refreshTools')}
            </Button>
            <Button variant='outline' onClick={() => setEditing(true)}>
              <Icons.edit />
              {t('common.edit')}
            </Button>
            <Button
              variant='ghost'
              aria-label={t('integrations.deleteService')}
              disabled={remove.isPending}
              onClick={() =>
                void confirm({
                  title: t('integrations.deleteTitle', { name: server.name }),
                  description: t('integrations.deleteHint'),
                  confirmLabel: t('common.delete'),
                }).then((ok) => ok && remove.mutate())
              }
            >
              <Icons.trash />
            </Button>
          </div>
        ) : null}
      </div>

      {server.lastError ? (
        <Alert variant='destructive'>
          <Icons.warning />
          <AlertTitle>{server.toolsRefreshedAt ? t('integrations.staleTools') : t('integrations.neverConnected')}</AlertTitle>
          <AlertDescription>{server.lastError}</AlertDescription>
        </Alert>
      ) : null}

      <div className='grid gap-4 md:grid-cols-2'>
        <Card>
          <CardHeader>
            <CardTitle className='text-base'>{t('integrations.agentCalls')}</CardTitle>
          </CardHeader>
          <CardContent className='space-y-1 text-sm'>
            <div className='font-medium'>{mcpApprovalMode[server.approvalMode].label}</div>
            <p className='text-muted-foreground'>{mcpApprovalMode[server.approvalMode].hint}</p>
            {server.description ? <p className='pt-2 whitespace-pre-wrap'>{server.description}</p> : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className='text-base'>{t('integrations.headers')}</CardTitle>
          </CardHeader>
          <CardContent className='text-sm'>
            {server.headers.length ? (
              <dl className='grid gap-1.5'>
                {server.headers.map((h) => (
                  <div key={h.name} className='flex gap-2 font-mono text-xs'>
                    <dt className='shrink-0 font-medium'>{h.name}:</dt>
                    <dd className='text-muted-foreground min-w-0 break-all'>{h.value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className='text-muted-foreground'>{t('integrations.noHeaders')}</p>
            )}
          </CardContent>
        </Card>
      </div>

      <section className='space-y-3'>
        <div className='flex flex-wrap items-baseline justify-between gap-2'>
          <h2 className='text-lg font-semibold'>{t('nouns.tools')}</h2>
          <p className='text-muted-foreground max-w-2xl text-sm'>
            {t('integrations.toolsHint')}
          </p>
        </div>
        {server.tools.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('nouns.tool')}</TableHead>
                <TableHead>{t('common.description')}</TableHead>
                <TableHead>{t('common.type')}</TableHead>
                <TableHead>{t('common.readOnly')}</TableHead>
                <TableHead>{t('common.enabled')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {server.tools.map((tool) => (
                <TableRow key={tool.name}>
                  <TableCell className='align-top'>
                    <div className='font-medium'>{tool.title ?? tool.name}</div>
                    <div className='text-muted-foreground font-mono text-xs'>{tool.key}</div>
                  </TableCell>
                  <TableCell className='max-w-md align-top'>
                    <p className='text-muted-foreground line-clamp-3 text-sm whitespace-pre-wrap'>{tool.description || '—'}</p>
                    <details className='mt-1'>
                      <summary className='text-muted-foreground hover:text-foreground cursor-pointer text-xs'>{t('common.arguments')}</summary>
                      <pre className='bg-muted mt-1 max-h-64 overflow-auto rounded-md p-2 font-mono text-xs'>{JSON.stringify(tool.inputSchema, null, 2)}</pre>
                    </details>
                  </TableCell>
                  <TableCell className='align-top'>
                    <div className='flex flex-wrap gap-1'>
                      <Badge variant={tool.readOnly ? 'secondary' : 'outline'}>{tool.readOnly ? t('common.readOnly') : t('integrations.mayChange')}</Badge>
                      {tool.readOnlyHint && !tool.readOnly ? (
                        <Badge variant='outline' title={t('integrations.claimsReadOnlyHint')}>
                          {t('integrations.claimsReadOnly')}
                        </Badge>
                      ) : null}
                      {tool.requiresApproval ? <Badge variant='outline'>{t('integrations.needsApproval')}</Badge> : null}
                    </div>
                  </TableCell>
                  <TableCell className='align-top'>
                    <Switch
                      aria-label={t('integrations.confirmReadOnly', { name: tool.name })}
                      checked={tool.readOnly}
                      disabled={!manage || updateTool.isPending}
                      onCheckedChange={(readOnly) => updateTool.mutate({ tool: tool.name, readOnly })}
                    />
                  </TableCell>
                  <TableCell className='align-top'>
                    <Switch
                      aria-label={t('integrations.turnOn', { name: tool.name })}
                      checked={tool.enabled}
                      disabled={!manage || updateTool.isPending}
                      onCheckedChange={(enabled) => updateTool.mutate({ tool: tool.name, enabled })}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyState title={t('integrations.toolsNotRead')} description={server.lastError ? t('integrations.toolsNotReadHint') : t('integrations.noTools')} />
        )}
      </section>

      <McpServerFormDialog open={editing} server={server} onOpenChange={setEditing} onSaved={applied} />
    </div>
  );
}

export default function McpServerPage() {
  return (
    <Suspense>
      <McpServerDetail />
    </Suspense>
  );
}
