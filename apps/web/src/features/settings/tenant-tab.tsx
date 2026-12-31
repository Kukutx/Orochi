'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { TenantSummaryDto } from '@ainative/api-client';
import { formatDateTime, localeNames, locales, t } from '@ainative/i18n';
import { CurrencySelect } from '@/components/app/currency-select';
import { useSession } from '@/components/app/session-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api } from '@/lib/api';
import { localTimeZone } from '@/lib/dates';
import { queryKeys } from '@/lib/query-keys';

export function TenantTab() {
  const { session } = useSession();
  if (!session) {
    return null;
  }

  // 空间信息被别人改过（实时通道刷新了会话）时，表单跟着重置。
  return <TenantForm key={`${session.tenant.id}:${session.tenant.name}:${session.tenant.timeZone}:${session.tenant.defaultCurrency}:${session.tenant.language}`} tenant={session.tenant} />;
}

function TenantForm({ tenant }: { tenant: TenantSummaryDto }) {
  const { can, session, showLanguage } = useSession();
  const queryClient = useQueryClient();
  const manage = can('platform.settings.manage');
  const [name, setName] = useState(tenant.name);
  const [timeZone, setTimeZone] = useState(tenant.timeZone);
  const [currency, setCurrency] = useState(tenant.defaultCurrency);
  const [language, setLanguage] = useState(tenant.language);
  const zones = useMemo(() => {
    try {
      return Intl.supportedValuesOf('timeZone');
    } catch {
      return [];
    }
  }, []);
  const local = localTimeZone();
  const save = useMutation({
    mutationFn: () => api.tenant.updateSettings({ name: name.trim(), timeZone: timeZone.trim(), defaultCurrency: currency, language }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.session });
      await queryClient.invalidateQueries({ queryKey: ['analytics'] });
      if (session?.user.language == null) {
        // Whoever changes the language of the workspace and follows it sees the change at once; others when they open the workbench again.
        await showLanguage(language);
      }

      toast.success(t('settings.workspaceSaved'));
    },
  });
  const changed = name.trim() !== tenant.name || timeZone.trim() !== tenant.timeZone || currency !== tenant.defaultCurrency || language !== tenant.language;

  return (
    <Card className='max-w-2xl'>
      <CardHeader>
        <CardTitle>{t('settings.workspace')}</CardTitle>
        <CardDescription>{t('settings.workspaceHint')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className='grid gap-4'
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <div className='grid gap-2'>
            <Label htmlFor='tenant-name'>{t('common.workspaceName')}</Label>
            <Input id='tenant-name' value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} disabled={!manage} />
            <p className='text-muted-foreground text-xs'>{t('settings.slug', { slug: tenant.slug })}</p>
          </div>
          <div className='grid gap-2'>
            <Label htmlFor='tenant-language'>{t('settings.language')}</Label>
            <Select value={language} onValueChange={setLanguage} disabled={!manage}>
              <SelectTrigger id='tenant-language' className='w-48'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {locales.map((locale) => (
                  <SelectItem key={locale} value={locale}>
                    {localeNames[locale]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className='text-muted-foreground text-xs'>{t('settings.languageHint')}</p>
          </div>
          <div className='grid gap-2'>
            <Label htmlFor='tenant-time-zone'>{t('settings.timeZone')}</Label>
            <div className='flex flex-wrap gap-2'>
              <Input
                id='tenant-time-zone'
                className='min-w-56 flex-1'
                list='tenant-time-zones'
                value={timeZone}
                onChange={(e) => setTimeZone(e.target.value)}
                required
                maxLength={64}
                disabled={!manage}
                placeholder={t('settings.timeZonePlaceholder')}
              />
              {manage && local && local !== timeZone ? (
                <Button type='button' variant='outline' onClick={() => setTimeZone(local)}>
                  {t('settings.useLocalTimeZone', { local })}
                </Button>
              ) : null}
            </div>
            <datalist id='tenant-time-zones'>
              {zones.map((zone) => (
                <option key={zone} value={zone} />
              ))}
            </datalist>
            <LocalTime timeZone={timeZone} />
          </div>
          <div className='grid gap-2'>
            <Label htmlFor='tenant-currency'>{t('settings.defaultCurrency')}</Label>
            <CurrencySelect id='tenant-currency' value={currency} onChange={setCurrency} disabled={!manage} />
            <p className='text-muted-foreground text-xs'>{t('settings.defaultCurrencyHint')}</p>
          </div>
          {manage ? (
            <div>
              <Button type='submit' disabled={!changed || save.isPending || !name.trim() || !timeZone.trim()}>
                {t('common.save')}
              </Button>
            </div>
          ) : (
            <p className='text-muted-foreground text-xs'>{t('settings.workspaceReadOnly')}</p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

/** 该时区的当前时间，帮助确认选对了。 */
function LocalTime({ timeZone }: { timeZone: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  let text: string;
  try {
    text = t('settings.localTimeNow', { time: formatDateTime(now, {
      timeZone,
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }) });
  } catch {
    text = t('settings.timeZoneUnknown');
  }

  return <p className='text-muted-foreground text-xs'>{text}</p>;
}
