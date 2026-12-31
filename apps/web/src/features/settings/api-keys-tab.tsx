'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiKeyDto, CreatedApiKeyDto } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { useConfirm } from '@/components/app/confirm-provider';
import { EmptyState } from '@/components/app/empty-state';
import { ErrorState } from '@/components/app/query-state';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { absoluteApiUrl } from '@/lib/config';
import { formatTime } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

const NEVER = 'never';

function keyState(key: ApiKeyDto): { label: string; tone: 'success' | 'outline' | 'destructive' } {
  if (key.revokedAt) {
    return { label: t('settings.keyRevoked'), tone: 'destructive' };
  }

  if (key.expiresAt && new Date(key.expiresAt) <= new Date()) {
    return { label: t('settings.keyExpired'), tone: 'outline' };
  }

  return { label: t('settings.keyActive'), tone: 'success' };
}

/**
 * 个人 API 密钥：给 Claude Code、Claude Desktop 等 MCP 客户端和脚本使用，权限不超过本人。
 */
export function ApiKeysTab() {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const keys = useQuery({ queryKey: queryKeys.apiKeys, queryFn: ({ signal }) => api.apiKeys.list(signal) });
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CreatedApiKeyDto | null>(null);
  const revoke = useMutation({
    mutationFn: (id: string) => api.apiKeys.revoke(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.apiKeys }),
  });

  return (
    <div className='space-y-4'>
      <div className='flex flex-wrap items-start justify-between gap-4'>
        <p className='text-muted-foreground max-w-2xl text-sm'>
          {t('settings.apiKeysHint')}
        </p>
        <Button onClick={() => setCreating(true)}>
          <Icons.add />
          {t('settings.createKey')}
        </Button>
      </div>
      {keys.data?.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('common.name')}</TableHead>
              <TableHead>{t('nouns.key')}</TableHead>
              <TableHead>{t('common.permissions')}</TableHead>
              <TableHead>{t('common.status')}</TableHead>
              <TableHead>{t('settings.lastUsed')}</TableHead>
              <TableHead>{t('settings.expires')}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {keys.data.map((key) => {
              const state = keyState(key);
              return (
                <TableRow key={key.id}>
                  <TableCell className='font-medium'>{key.name}</TableCell>
                  <TableCell className='text-muted-foreground font-mono text-xs'>{key.prefix}_…</TableCell>
                  <TableCell>{key.features.length ? t('common.readOnly') : t('settings.sameAsMember')}</TableCell>
                  <TableCell>
                    <Badge variant={state.tone}>{state.label}</Badge>
                  </TableCell>
                  <TableCell className='text-muted-foreground text-sm'>{formatTime(key.lastUsedAt)}</TableCell>
                  <TableCell className='text-muted-foreground text-sm'>{key.expiresAt ? formatTime(key.expiresAt) : t('settings.never')}</TableCell>
                  <TableCell className='text-right'>
                    {key.revokedAt ? null : (
                      <Button size='sm' variant='ghost' onClick={() =>
                          void confirm({ title: t('settings.revokeTitle', { name: key.name }), description: t('settings.revokeHint'), confirmLabel: t('settings.revoke') }).then(
                            (ok) => ok && revoke.mutate(key.id),
                          )
                        }>
                        {t('settings.revoke')}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : keys.isPending ? (
        <Skeleton className='h-40 w-full' />
      ) : keys.isError ? (
        <ErrorState query={keys} />
      ) : (
        <EmptyState title={t('settings.noKeys')} description={t('settings.noKeysHint')} />
      )}
      <CreateKeyDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(key) => {
          setCreating(false);
          setCreated(key);
        }}
      />
      {created ? <CreatedKeyDialog created={created} onClose={() => setCreated(null)} /> : null}
    </div>
  );
}

function CreateKeyDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; onCreated: (key: CreatedApiKeyDto) => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('Claude Code');
  const [readOnly, setReadOnly] = useState(false);
  const [expires, setExpires] = useState('90');
  const create = useMutation({
    mutationFn: () => api.apiKeys.create({ name, readOnly, expiresInDays: expires === NEVER ? undefined : Number(expires) }),
    onSuccess: async (key) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.apiKeys });
      onCreated(key);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('settings.createApiKey')}</DialogTitle>
        </DialogHeader>
        <form
          className='grid gap-4'
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <div className='grid gap-2'>
            <Label htmlFor='key-name'>{t('common.name')}</Label>
            <Input id='key-name' value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} placeholder={t('settings.keyNamePlaceholder')} />
          </div>
          <div className='grid gap-2'>
            <Label>{t('settings.validity')}</Label>
            <Select value={expires} onValueChange={setExpires}>
              <SelectTrigger className='w-full'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='30'>{t('settings.days30')}</SelectItem>
                <SelectItem value='90'>{t('settings.days90')}</SelectItem>
                <SelectItem value='365'>{t('settings.oneYear')}</SelectItem>
                <SelectItem value={NEVER}>{t('settings.neverExpires')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <label className='flex items-start gap-2 rounded-md border p-3 text-sm'>
            <input type='checkbox' className='accent-primary mt-0.5' checked={readOnly} onChange={(e) => setReadOnly(e.target.checked)} />
            <span>
              <span className='font-medium'>{t('common.readOnly')}</span>
              <span className='text-muted-foreground block text-xs'>{t('settings.readOnlyHint')}</span>
            </span>
          </label>
          <DialogFooter>
            <Button type='submit' disabled={create.isPending}>
              {t('common.create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CopyBlock({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className='grid gap-1.5'>
      <div className='flex items-center justify-between'>
        <Label>{label}</Label>
        <Button
          type='button'
          size='sm'
          variant='ghost'
          onClick={() => {
            void navigator.clipboard.writeText(value).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
        >
          {copied ? <Icons.check /> : <Icons.copy />}
          {copied ? t('settings.copied') : t('settings.copy')}
        </Button>
      </div>
      <pre className='bg-muted overflow-x-auto rounded-md p-3 font-mono text-xs leading-5 whitespace-pre-wrap break-all'>{value}</pre>
    </div>
  );
}

function CreatedKeyDialog({ created, onClose }: { created: CreatedApiKeyDto; onClose: () => void }) {
  const mcpUrl = absoluteApiUrl('/mcp');
  const claudeCode = `claude mcp add --transport http ainative ${mcpUrl} --header "Authorization: Bearer ${created.token}"`;
  const json = JSON.stringify(
    { mcpServers: { ainative: { type: 'http', url: mcpUrl, headers: { Authorization: `Bearer ${created.token}` } } } },
    null,
    2,
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className='sm:max-w-2xl'>
        <DialogHeader>
          <DialogTitle>{t('settings.keyCreated', { name: created.key.name })}</DialogTitle>
          <DialogDescription>{t('settings.keyOnce')}</DialogDescription>
        </DialogHeader>
        <div className='grid gap-4'>
          <CopyBlock label={t('settings.apiKeys')} value={created.token} />
          <CopyBlock label={t('settings.connectClaudeCode')} value={claudeCode} />
          <CopyBlock label={t('settings.otherClients')} value={json} />
        </div>
        <DialogFooter>
          <Button onClick={onClose}>{t('settings.keySaved')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
