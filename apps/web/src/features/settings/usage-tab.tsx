'use client';

import { useQuery } from '@tanstack/react-query';
import { formatNumber, t } from '@ainative/i18n';
import { useSession } from '@/components/app/session-provider';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { catalogQueries } from '@/lib/catalogs';
import { formatTime, formatUsd } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

export function UsageTab() {
  const { can } = useSession();
  const usage = useQuery({ queryKey: queryKeys.usage, queryFn: ({ signal }) => api.usage.summary(signal), enabled: can('platform.usage.view') });
  const models = useQuery({ ...catalogQueries.models(), enabled: can('agents.view') });

  return (
    <div className='space-y-6'>
      {usage.data ? (
        <div className='grid gap-6 lg:grid-cols-2'>
          <Card>
            <CardHeader>
              <CardTitle>{t('settings.costThisMonth', { totalCostUsd: formatUsd(usage.data.totalCostUsd) })}</CardTitle>
              <p className='text-muted-foreground text-xs'>{t('settings.since', { periodStart: formatTime(usage.data.periodStart) })}</p>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('nouns.agent')}</TableHead>
                    <TableHead className='text-right'>{t('settings.used')}</TableHead>
                    <TableHead className='text-right'>{t('settings.monthlyBudget')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usage.data.byAgent.map((a) => (
                    <TableRow key={a.agentId}>
                      <TableCell>{a.name}</TableCell>
                      <TableCell className='text-right'>{formatUsd(a.costUsd)}</TableCell>
                      <TableCell className='text-muted-foreground text-right'>{a.budgetUsd > 0 ? formatUsd(a.budgetUsd) : t('settings.unlimited')}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t('settings.byModel')}</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('common.model')}</TableHead>
                    <TableHead className='text-right'>{t('settings.input')}</TableHead>
                    <TableHead className='text-right'>{t('settings.output')}</TableHead>
                    <TableHead className='text-right'>{t('common.cost')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usage.data.byModel.map((m) => (
                    <TableRow key={`${m.provider}/${m.model}`}>
                      <TableCell className='font-mono text-xs'>
                        {m.provider}/{m.model}
                      </TableCell>
                      <TableCell className='text-right'>{formatNumber(m.inputTokens)}</TableCell>
                      <TableCell className='text-right'>{formatNumber(m.outputTokens)}</TableCell>
                      <TableCell className='text-right'>{formatUsd(m.costUsd)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      ) : null}
      {models.data ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('settings.providers')}</CardTitle>
            <p className='text-muted-foreground text-xs'>
              {t('settings.providersHint', { defaultProvider: models.data.defaultProvider, defaultModel: models.data.defaultModel })}
            </p>
          </CardHeader>
          <CardContent className='grid gap-3 md:grid-cols-2'>
            {models.data.providers.map((p) => (
              <div key={p.name} className='rounded-md border p-3 text-sm'>
                <div className='flex items-center justify-between'>
                  <span className='font-medium'>{p.name}</span>
                  <Badge variant={p.configured ? 'secondary' : 'outline'}>{p.configured ? t('settings.configured') : t('settings.missingKey')}</Badge>
                </div>
                <p className='text-muted-foreground mt-1 text-xs'>{t('settings.kind', { kind: p.kind })}</p>
                <div className='mt-2 flex flex-wrap gap-1'>
                  {p.models.map((m) => (
                    <Badge key={m} variant='outline' className='font-mono text-[11px]'>
                      {m}
                    </Badge>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
