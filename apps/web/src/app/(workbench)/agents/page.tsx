'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { t } from '@ainative/i18n';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState } from '@/components/app/query-state';
import { useSession } from '@/components/app/session-provider';
import { StatusBadge } from '@/components/app/status-badge';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AgentFormDialog } from '@/features/agents/agent-form-dialog';
import { OrgChart } from '@/features/agents/org-chart';
import { api } from '@/lib/api';
import { agentStatus, formatUsd } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

export default function AgentsPage() {
  const { can } = useSession();
  const [creating, setCreating] = useState(false);
  const agents = useQuery({ queryKey: queryKeys.agents, queryFn: ({ signal }) => api.agents.list(signal) });
  const orgChart = useQuery({ queryKey: queryKeys.orgChart, queryFn: ({ signal }) => api.agents.orgChart(signal) });
  const active = agents.data?.filter((a) => a.status !== 'terminated') ?? [];

  return (
    <div className='space-y-6 p-6'>
      <PageHeader
        title={t('nouns.agents')}
        description={t('agents.intro')}
        actions={
          can('agents.manage') ? (
            <Button onClick={() => setCreating(true)}>
              <Icons.add />
              {t('agents.hire')}
            </Button>
          ) : null
        }
      />
      <Tabs defaultValue='list'>
        <TabsList>
          <TabsTrigger value='list'>{t('nouns.members')}</TabsTrigger>
          <TabsTrigger value='org'>{t('agents.orgChart')}</TabsTrigger>
        </TabsList>
        <TabsContent value='list' className='mt-4'>
          {agents.isPending ? (
            <Skeleton className='h-32 w-full' />
          ) : agents.isError && !agents.data ? (
            <ErrorState query={agents} />
          ) : active.length === 0 ? (
            <EmptyState title={t('agents.empty')} description={t('agents.emptyHint')} />
          ) : (
            <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>
              {active.map((agent) => (
                <Link key={agent.id} href={`/agents/view?id=${agent.id}`}>
                  <Card className='hover:border-foreground/30 h-full transition-colors'>
                    <CardHeader>
                      <div className='flex items-start justify-between gap-2'>
                        <div>
                          <CardTitle>{agent.name}</CardTitle>
                          <CardDescription>{agent.title}</CardDescription>
                        </div>
                        <StatusBadge meta={agentStatus[agent.status]} />
                      </div>
                    </CardHeader>
                    <CardContent className='text-muted-foreground space-y-1 text-sm'>
                      <p className='line-clamp-2'>{agent.instructions || t('agents.noInstructionsInList')}</p>
                      <p>
                        {agent.monthlyBudgetUsd > 0
                          ? t('agents.modelAndBudget', { model: agent.model, spent: formatUsd(agent.spentThisMonthUsd), budget: formatUsd(agent.monthlyBudgetUsd) })
                          : t('agents.modelAndSpend', { model: agent.model, spent: formatUsd(agent.spentThisMonthUsd) })}
                      </p>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </TabsContent>
        <TabsContent value='org' className='mt-4'>
          {orgChart.data ? (
            <OrgChart nodes={orgChart.data} />
          ) : orgChart.isError ? (
            <ErrorState query={orgChart} />
          ) : (
            <Skeleton className='h-32 w-full' />
          )}
        </TabsContent>
      </Tabs>
      <AgentFormDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}
