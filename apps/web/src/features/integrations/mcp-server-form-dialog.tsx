'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { McpApprovalMode, McpServerDto, SaveMcpServerRequest } from '@ainative/api-client';
import { rich, t } from '@ainative/i18n';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { mcpApprovalMode } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';
import { fieldError, fieldErrorsOf, FieldMessage } from '@/components/app/field-errors';

interface HeaderRow {
  uid: number;
  name: string;
  value: string;
}

let uid = 0;
const nextUid = () => ++uid;

const approvalModes = Object.keys(mcpApprovalMode) as McpApprovalMode[];

/**
 * 新建或编辑外部 MCP 服务。保存时平台会连接服务读取工具列表；连不上也会保存，之后可以再刷新。
 */
export function McpServerFormDialog({
  open,
  server,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  server?: McpServerDto;
  onOpenChange: (open: boolean) => void;
  onSaved?: (server: McpServerDto) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-2xl'>
        {open ? <McpServerForm server={server} onClose={() => onOpenChange(false)} onSaved={onSaved} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function McpServerForm({ server, onClose, onSaved }: { server?: McpServerDto; onClose: () => void; onSaved?: (server: McpServerDto) => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(server?.name ?? '');
  const [key, setKey] = useState(server?.key ?? '');
  const [url, setUrl] = useState(server?.url ?? '');
  const [description, setDescription] = useState(server?.description ?? '');
  const [approval, setApproval] = useState<McpApprovalMode>(server?.approvalMode ?? 'writes_only');
  const [enabled, setEnabled] = useState(server?.isEnabled ?? true);
  const [headers, setHeaders] = useState<HeaderRow[]>(() => (server?.headers ?? []).map((h) => ({ uid: nextUid(), ...h })));
  const save = useMutation({
    mutationFn: () => {
      const request: SaveMcpServerRequest = {
        key: key.trim(),
        name: name.trim(),
        description: description.trim(),
        url: url.trim(),
        headers: headers.filter((h) => h.name.trim() || h.value.trim()).map((h) => ({ name: h.name.trim(), value: h.value })),
        isEnabled: enabled,
        approvalMode: approval,
      };
      return server ? api.integrations.updateMcpServer(server.id, request) : api.integrations.createMcpServer(request);
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['integrations'] });
      await queryClient.invalidateQueries({ queryKey: queryKeys.actions });
      if (saved.lastError && !saved.toolsRefreshedAt) {
        toast.warning(t('integrations.savedUnreachable', { error: saved.lastError }));
      } else if (saved.lastError) {
        toast.warning(t('integrations.savedNotRefreshed', { error: saved.lastError }));
      } else {
        toast.success(t('integrations.savedWithTools', { count: saved.tools.length }));
      }

      onSaved?.(saved);
      onClose();
    },
  });
  const errors = fieldErrorsOf(save.error);
  const updateHeader = (row: number, patch: Partial<HeaderRow>) => setHeaders((list) => list.map((h) => (h.uid === row ? { ...h, ...patch } : h)));

  return (
    <form
      className='grid gap-4'
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <DialogHeader>
        <DialogTitle>{server ? t('workflows.editTitle', { name: server.name }) : t('integrations.connectService')}</DialogTitle>
        <DialogDescription>{t('integrations.connectHint')}</DialogDescription>
      </DialogHeader>
      <div className='grid items-start gap-4 sm:grid-cols-2'>
        <div className='grid gap-2'>
          <Label htmlFor='mcp-name'>{t('common.name')}</Label>
          <Input id='mcp-name' value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} placeholder={t('integrations.nameExample')} />
          <FieldMessage message={fieldError(errors, 'name')} />
        </div>
        <div className='grid gap-2'>
          <Label htmlFor='mcp-key'>{t('common.key')}</Label>
          <Input
            id='mcp-key'
            className='font-mono'
            value={key}
            onChange={(e) => setKey(e.target.value.toLowerCase())}
            required
            maxLength={20}
            pattern='[a-z][a-z0-9]{1,19}'
            title={t('integrations.keyRule')}
            placeholder='github'
          />
          <FieldMessage message={fieldError(errors, 'key')} />
          {fieldError(errors, 'key') ? null : (
            <p className='text-muted-foreground text-xs'>
              {rich('integrations.keyHint', { code: (text) => <code key='code' className='font-mono whitespace-nowrap'>{text}</code> }, { key: key || t('integrations.sampleKey') })}
            </p>
          )}
        </div>
      </div>
      <div className='grid gap-2'>
        <Label htmlFor='mcp-url'>{t('integrations.address')}</Label>
        <Input id='mcp-url' className='font-mono' type='url' value={url} onChange={(e) => setUrl(e.target.value)} required maxLength={2000} placeholder='https://example.com/mcp' />
        <FieldMessage message={fieldError(errors, 'url')} />
      </div>
      <div className='grid gap-2'>
        <Label>{t('integrations.headers')}</Label>
        {headers.map((header) => (
          <div key={header.uid} className='flex gap-2'>
            <Input
              aria-label={t('integrations.headerName')}
              className='w-40 shrink-0 font-mono sm:w-48'
              value={header.name}
              placeholder='Authorization'
              onChange={(e) => updateHeader(header.uid, { name: e.target.value })}
            />
            <Input
              aria-label={t('integrations.headerValue')}
              className='min-w-0 font-mono'
              value={header.value}
              placeholder='Bearer {{ secrets.GITHUB_TOKEN }}'
              onChange={(e) => updateHeader(header.uid, { value: e.target.value })}
            />
            <Button type='button' size='icon' variant='ghost' aria-label={t('integrations.removeHeader')} onClick={() => setHeaders((list) => list.filter((h) => h.uid !== header.uid))}>
              <Icons.close className='size-4' />
            </Button>
          </div>
        ))}
        <div>
          <Button type='button' variant='ghost' size='sm' className='-ml-2' onClick={() => setHeaders((list) => [...list, { uid: nextUid(), name: '', value: '' }])}>
            <Icons.add className='size-4' />
            {t('integrations.addHeader')}
          </Button>
        </div>
        <p className='text-muted-foreground text-xs'>
          {rich('integrations.headerHint', { code: (text) => <code key='code' className='font-mono whitespace-nowrap'>{text}</code> }, { reference: `Bearer {{ secrets.${t('integrations.sampleName')} }}` })}
        </p>
        <FieldMessage message={fieldError(errors, 'headers')} />
      </div>
      <div className='grid gap-2'>
        <Label>{t('integrations.whenAgentsUse')}</Label>
        <Select value={approval} onValueChange={(v) => setApproval(v as McpApprovalMode)}>
          <SelectTrigger className='w-full'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {approvalModes.map((mode) => (
              <SelectItem key={mode} value={mode}>
                {mcpApprovalMode[mode].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className='text-muted-foreground text-xs'>{t('integrations.approvalHint', { hint: mcpApprovalMode[approval].hint })}</p>
      </div>
      <div className='grid gap-2'>
        <Label htmlFor='mcp-description'>{t('common.description')}</Label>
        <Textarea id='mcp-description' value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={1000} placeholder={t('integrations.purposeHint')} />
        <FieldMessage message={fieldError(errors, 'description')} />
      </div>
      <label className='flex items-center justify-between gap-4 rounded-md border p-3 text-sm'>
        <span>
          <span className='font-medium'>{t('common.enable')}</span>
          <span className='text-muted-foreground block text-xs'>{t('integrations.disableHint')}</span>
        </span>
        <Switch checked={enabled} onCheckedChange={setEnabled} />
      </label>
      <DialogFooter>
        <Button type='button' variant='outline' onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type='submit' disabled={save.isPending}>
          {save.isPending ? <Icons.spinner className='animate-spin' /> : null}
          {save.isPending ? t('integrations.connecting') : server ? t('common.save') : t('integrations.connect')}
        </Button>
      </DialogFooter>
    </form>
  );
}
