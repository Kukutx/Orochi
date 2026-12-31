import Link from 'next/link';
import type { RunDto } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { RestrictedLabel } from '@/components/app/restricted-note';
import { StatusBadge } from '@/components/app/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatTime, formatUsd, runStatus } from '@/lib/labels';

export function RunTable({ runs, showAgent = true }: { runs: RunDto[]; showAgent?: boolean }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {showAgent ? <TableHead>{t('nouns.agent')}</TableHead> : null}
          <TableHead>{t('common.status')}</TableHead>
          <TableHead>{t('runs.summary')}</TableHead>
          <TableHead className='text-right'>{t('runs.stepCount')}</TableHead>
          <TableHead className='text-right'>{t('common.cost')}</TableHead>
          <TableHead>{t('runs.startTime')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {runs.map((run) => (
          <TableRow key={run.id}>
            {showAgent ? <TableCell className='font-medium'>{run.agentName}</TableCell> : null}
            <TableCell>
              <StatusBadge meta={runStatus[run.status]} />
            </TableCell>
            <TableCell className='max-w-md'>
              <Link href={`/runs/view?id=${run.id}`} className='line-clamp-1 hover:underline'>
                {run.error ?? run.summary ?? (run.contentHidden ? <RestrictedLabel /> : t('runs.seeDetails'))}
              </Link>
            </TableCell>
            <TableCell className='text-right'>{run.steps}</TableCell>
            <TableCell className='text-right'>{formatUsd(run.costUsd)}</TableCell>
            <TableCell className='text-muted-foreground'>{formatTime(run.startedAt ?? run.createdAt)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
