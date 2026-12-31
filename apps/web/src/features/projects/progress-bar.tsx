import type { ProjectProgressDto } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { cn } from '@/lib/utils';

/** 任务完成进度条，附「已完成/总数」；有阻塞或逾期时在后面提示。 */
export function ProgressBar({ progress, className, compact }: { progress: ProjectProgressDto; className?: string; compact?: boolean }) {
  return (
    <div className={cn('space-y-1', className)}>
      <div className='bg-muted h-1.5 overflow-hidden rounded-full'>
        <div className='bg-primary h-full rounded-full transition-[width]' style={{ width: `${progress.percent}%` }} />
      </div>
      <div className='text-muted-foreground flex flex-wrap gap-x-3 text-xs tabular-nums'>
        <span>
          {progress.total ? t('projects.progress', { done: progress.done, total: progress.total, percent: progress.percent }) : t('common.noTasks')}
        </span>
        {!compact && progress.inProgress ? <span>{t('projects.inProgressCount', { count: progress.inProgress })}</span> : null}
        {progress.blocked ? <span className='text-destructive'>{t('common.blockedCount', { blocked: progress.blocked })}</span> : null}
        {progress.overdue ? <span className='text-warning'>{t('common.overdueCount', { overdue: progress.overdue })}</span> : null}
      </div>
    </div>
  );
}
