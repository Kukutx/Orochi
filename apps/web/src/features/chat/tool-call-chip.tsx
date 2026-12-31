'use client';

import Link from 'next/link';
import { t } from '@ainative/i18n';
import { RawKeyTooltip, useActionTitles } from '@/components/app/raw-key';
import { useSession } from '@/components/app/session-provider';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';

const statusText: Record<string, string> = {
  get succeeded() { return t('common.completed'); },
  get pending_approval() { return t('chat.toolPending'); },
  get failed() { return t('common.failed'); },
  get forbidden() { return t('chat.toolForbidden'); },
  get not_found() { return t('chat.toolNotFound'); },
  get invalid_input() { return t('chat.toolInvalid'); },
  get needs_confirmation() { return t('chat.toolConfirm'); },
  get expired() { return t('chat.toolExpired'); },
  get declined() { return t('common.notRun'); },
  get unknown() { return t('chat.toolConfirmed'); },
};

/** 模型调用平台动作的可视化：动作名称 + 结果状态，悬停显示动作键；等待审批时点击进入审批页。 */
export function ToolCallChip({ actionKey, status }: { actionKey: string; status?: string }) {
  const { can } = useSession();
  const title = useActionTitles()(actionKey);
  const pending = status === 'pending_approval';
  const attention = pending || status === 'needs_confirmation' || status === 'unknown';
  const content = (
    <>
      <Icons.code className='size-3' />
      {title ?? <span className='font-mono'>{actionKey}</span>}
      {status ? <span className={attention ? 'text-warning' : 'text-muted-foreground'}>· {statusText[status] ?? status}</span> : null}
    </>
  );

  return (
    <RawKeyTooltip value={actionKey}>
      {pending && can('approvals.view') ? (
        <Badge variant='outline' className='gap-1 text-[11px]' asChild>
          <Link href='/approvals'>
            {content}
            <Icons.chevronRight className='size-3' />
          </Link>
        </Badge>
      ) : (
        <Badge variant='outline' className='gap-1 text-[11px]' tabIndex={0}>
          {content}
        </Badge>
      )}
    </RawKeyTooltip>
  );
}
