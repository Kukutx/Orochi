'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { TenantSecretDto } from '@ainative/api-client';
import { rich, t } from '@ainative/i18n';
import { useConfirm } from '@/components/app/confirm-provider';
import { ErrorState } from '@/components/app/query-state';
import { useSession } from '@/components/app/session-provider';
import { EmptyState } from '@/components/app/empty-state';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { formatTime } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';
import { fieldError, fieldErrorsOf, FieldMessage } from '@/components/app/field-errors';

const reference = (name: string) => `{{ secrets.${name} }}`;

/**
 * 空间密钥：加密保存的令牌，只能在外部服务和工作流 HTTP 步骤的请求头里按名称引用，保存后不再显示明文。
 */
export function SecretsTab() {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { can } = useSession();
  const manage = can('integrations.manage');
  const secrets = useQuery({ queryKey: queryKeys.secrets, queryFn: ({ signal }) => api.integrations.secrets(signal) });
  const [editing, setEditing] = useState<TenantSecretDto | 'new' | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => api.integrations.deleteSecret(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.secrets });
      toast.success(t('integrations.keyDeleted'));
    },
  });

  return (
    <div className='space-y-4'>
      <div className='flex flex-wrap items-start justify-between gap-4'>
        <p className='text-muted-foreground max-w-2xl text-sm'>
          {rich('integrations.keysIntro', { code: (text) => <code key='code' className='font-mono whitespace-nowrap'>{text}</code> }, { reference: reference(t('integrations.sampleName')) })}
        </p>
        {manage ? (
          <Button onClick={() => setEditing('new')}>
            <Icons.add />
            {t('integrations.addKey')}
          </Button>
        ) : null}
      </div>
      {secrets.data?.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('common.name')}</TableHead>
              <TableHead>{t('integrations.howToRefer')}</TableHead>
              <TableHead>{t('common.description')}</TableHead>
              <TableHead>{t('integrations.lastUpdated')}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {secrets.data.map((secret) => (
              <TableRow key={secret.id}>
                <TableCell className='font-mono text-sm font-medium'>{secret.name}</TableCell>
                <TableCell>
                  <CopyReference name={secret.name} />
                </TableCell>
                <TableCell className='text-muted-foreground max-w-xs truncate text-sm'>{secret.description || '—'}</TableCell>
                <TableCell className='text-muted-foreground text-sm'>
                  {secret.updatedBy.name} · {formatTime(secret.updatedAt)}
                </TableCell>
                <TableCell className='text-right whitespace-nowrap'>
                  {manage ? (
                    <>
                      <Button size='sm' variant='ghost' onClick={() => setEditing(secret)}>
                        {t('integrations.replace')}
                      </Button>
                      <Button
                        size='sm'
                        variant='ghost'
                        aria-label={t('integrations.deleteKeyNamed', { name: secret.name })}
                        onClick={() =>
                          void confirm({ title: t('integrations.deleteKeyTitle', { name: secret.name }), description: t('common.cannotUndo'), confirmLabel: t('common.delete') }).then(
                            (ok) => ok && remove.mutate(secret.id),
                          )
                        }
                      >
                        <Icons.trash />
                      </Button>
                    </>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : secrets.isPending ? (
        <Skeleton className='h-40 w-full' />
      ) : secrets.isError ? (
        <ErrorState query={secrets} />
      ) : (
        <EmptyState title={t('integrations.noKeys')} description={t('integrations.noKeysHint')} />
      )}
      <SecretDialog editing={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function CopyReference({ name }: { name: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type='button'
      className='text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 font-mono text-xs'
      title={t('integrations.copyReference')}
      onClick={() => {
        void navigator.clipboard.writeText(reference(name)).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {reference(name)}
      {copied ? <Icons.check className='size-3.5' /> : <Icons.copy className='size-3.5' />}
    </button>
  );
}

function SecretDialog({ editing, onClose }: { editing: TenantSecretDto | 'new' | null; onClose: () => void }) {
  return (
    <Dialog open={editing !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>{editing ? <SecretForm secret={editing === 'new' ? undefined : editing} onClose={onClose} /> : null}</DialogContent>
    </Dialog>
  );
}

function SecretForm({ secret, onClose }: { secret?: TenantSecretDto; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(secret?.name ?? '');
  const [value, setValue] = useState('');
  const [description, setDescription] = useState(secret?.description ?? '');
  const save = useMutation({
    mutationFn: () =>
      secret
        ? api.integrations.updateSecret(secret.id, { value: value || undefined, description: description.trim() })
        : api.integrations.createSecret({ name, value, description: description.trim() }),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.secrets });
      toast.success(secret ? (value ? t('integrations.valueReplaced', { name: saved.name }) : t('integrations.noteSaved')) : t('integrations.keySaved', { name: saved.name }));
      onClose();
    },
  });
  const errors = fieldErrorsOf(save.error);

  return (
    <form
      className='grid gap-4'
      autoComplete='off'
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <DialogHeader>
        <DialogTitle>{secret ? t('integrations.replaceTitle', { name: secret.name }) : t('integrations.addKey')}</DialogTitle>
        <DialogDescription>
          {secret ? t('integrations.replaceHint') : t('integrations.valueHint')}
        </DialogDescription>
      </DialogHeader>
      {secret ? null : (
        <div className='grid gap-2'>
          <Label htmlFor='secret-name'>{t('common.name')}</Label>
          <Input
            id='secret-name'
            className='font-mono'
            value={name}
            onChange={(e) => setName(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_'))}
            required
            maxLength={64}
            placeholder='GITHUB_TOKEN'
          />
          <FieldMessage message={fieldError(errors, 'name')} />
          {fieldError(errors, 'name') ? null : (
            <p className='text-muted-foreground text-xs'>
              {rich('integrations.referenceHint', { code: (text) => <code key='code' className='font-mono whitespace-nowrap'>{text}</code> }, { reference: reference(name || t('integrations.sampleName')) })}
            </p>
          )}
        </div>
      )}
      <div className='grid gap-2'>
        <Label htmlFor='secret-value'>{secret ? t('integrations.newValue') : t('integrations.value')}</Label>
        <Input
          id='secret-value'
          className='font-mono'
          type='password'
          autoComplete='new-password'
          value={value}
          onChange={(e) => setValue(e.target.value)}
          required={!secret}
          maxLength={8000}
          placeholder={secret ? t('integrations.keepValue') : t('integrations.pasteToken')}
        />
        <FieldMessage message={fieldError(errors, 'value')} />
      </div>
      <div className='grid gap-2'>
        <Label htmlFor='secret-description'>{t('common.description')}</Label>
        <Textarea id='secret-description' value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={500} placeholder={t('integrations.keyNoteHint')} />
        <FieldMessage message={fieldError(errors, 'description')} />
      </div>
      <DialogFooter>
        <Button type='button' variant='outline' onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type='submit' disabled={save.isPending}>
          {t('common.save')}
        </Button>
      </DialogFooter>
    </form>
  );
}
