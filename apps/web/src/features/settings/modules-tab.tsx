'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { t } from '@ainative/i18n';
import { ErrorState } from '@/components/app/query-state';
import { useSession } from '@/components/app/session-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { catalogQueries } from '@/lib/catalogs';
import { queryKeys } from '@/lib/query-keys';

export function ModulesTab() {
  const { can } = useSession();
  const queryClient = useQueryClient();
  const modules = useQuery(catalogQueries.modules());
  const setEnabled = useMutation({
    mutationFn: ({ key, enabled }: { key: string; enabled: boolean }) => api.modules.setEnabled(key, { enabled }),
    onSuccess: async (saved) => {
      toast.success(saved.enabled ? t('settings.moduleEnabled', { name: saved.name }) : t('settings.moduleDisabled', { name: saved.name }));
      await queryClient.invalidateQueries({ queryKey: queryKeys.modules });
      await queryClient.invalidateQueries({ queryKey: queryKeys.session });
    },
  });
  const manage = can('platform.modules.manage');
  const names = new Map(modules.data?.map((m) => [m.key, m.name]));

  if (modules.isPending) {
    return (
      <div className='grid gap-4 md:grid-cols-2'>
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className='h-36' />
        ))}
      </div>
    );
  }

  if (!modules.data) {
    return <ErrorState query={modules} />;
  }

  return (
    <div className='grid gap-4 md:grid-cols-2'>
      {modules.data.map((m) => (
        <Card key={m.key}>
          <CardHeader className='flex flex-row items-start justify-between gap-2'>
            <div>
              <CardTitle className='flex items-center gap-2'>
                {m.name}
                {m.isCore ? <Badge variant='outline'>{t('settings.core')}</Badge> : null}
              </CardTitle>
              <p className='text-muted-foreground font-mono text-xs'>{m.key}</p>
            </div>
            {manage && !m.isCore ? (
              <Button
                size='sm'
                variant={m.enabled ? 'outline' : 'default'}
                disabled={setEnabled.isPending}
                onClick={() => setEnabled.mutate({ key: m.key, enabled: !m.enabled })}
              >
                {m.enabled ? t('common.disable') : t('common.enable')}
              </Button>
            ) : (
              <Badge variant={m.enabled ? 'success' : 'outline'}>{m.enabled ? t('common.enabled') : t('settings.moduleOff')}</Badge>
            )}
          </CardHeader>
          <CardContent className='space-y-2 text-sm'>
            <p className='text-muted-foreground'>{m.description}</p>
            {m.dependsOn.length ? (
              <p className='text-muted-foreground text-xs'>{t('settings.dependsOn', { modules: m.dependsOn.map((key) => names.get(key) ?? key).join(t('common.listSeparator')) })}</p>
            ) : null}
            <p className='text-muted-foreground text-xs'>{t('settings.modulePermissions', { count: m.features.length })}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
