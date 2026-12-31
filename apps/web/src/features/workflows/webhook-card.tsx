'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { WorkflowDto } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { useConfirm } from '@/components/app/confirm-provider';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { absoluteApiUrl } from '@/lib/config';
import { queryKeys } from '@/lib/query-keys';

/** Webhook 触发的地址、调用示例和重新生成。地址只对能管理工作流的成员返回。 */
export function WebhookCard({ workflow, canManage }: { workflow: WorkflowDto; canManage: boolean }) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const regenerate = useMutation({
    mutationFn: () => api.workflows.regenerateWebhook(workflow.id),
    onSuccess: async (saved) => {
      queryClient.setQueryData(queryKeys.workflow(workflow.id), saved);
      await queryClient.invalidateQueries({ queryKey: queryKeys.workflows });
      toast.success(t('workflows.addressReplaced'));
    },
  });

  const url = workflow.webhookToken ? absoluteApiUrl(`/api/hooks/workflows/${workflow.webhookToken}`) : null;
  const example = url ? t('workflows.curlExample', { url }) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('workflows.webhookAddress')}</CardTitle>
        <CardDescription>
          {t('workflows.webhookHint')}
          {workflow.isEnabled ? null : t('workflows.webhookOff')}
        </CardDescription>
      </CardHeader>
      <CardContent className='grid gap-4'>
        {url && example ? (
          <>
            <CopyBlock value={url} label={t('workflows.copyAddress')} />
            <div className='grid gap-1'>
              <p className='text-muted-foreground text-xs'>{t('workflows.webhookExample')}</p>
              <CopyBlock value={example} label={t('workflows.copyExample')} />
            </div>
            <div>
              <Button
                variant='outline'
                size='sm'
                disabled={regenerate.isPending}
                onClick={() =>
                  void confirm({
                    title: t('workflows.replaceAddressTitle'),
                    description: t('workflows.replaceAddressHint'),
                    confirmLabel: t('workflows.replaceAddress'),
                  }).then((ok) => ok && regenerate.mutate())
                }
              >
                <Icons.refresh className='size-4' />
                {t('workflows.newAddress')}
              </Button>
            </div>
          </>
        ) : (
          <p className='text-muted-foreground text-sm'>{canManage ? t('workflows.addressPending') : t('workflows.addressHidden')}</p>
        )}
      </CardContent>
    </Card>
  );
}

function CopyBlock({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className='bg-muted relative rounded-md'>
      <pre className='overflow-x-auto p-3 pr-12 font-mono text-xs break-all whitespace-pre-wrap'>{value}</pre>
      <Button
        type='button'
        size='icon'
        variant='ghost'
        className='absolute top-1.5 right-1.5 size-8'
        aria-label={label}
        onClick={() => {
          void navigator.clipboard.writeText(value).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
      >
        {copied ? <Icons.check className='size-4' /> : <Icons.copy className='size-4' />}
      </Button>
    </div>
  );
}
