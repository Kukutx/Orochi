'use client';

import Link from 'next/link';
import { getLocale, t } from '@ainative/i18n';
import { AuthForm } from '@/components/app/auth-form';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuthOptions } from '@/features/auth/use-auth-options';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { api } from '@/lib/api';
import { localTimeZone } from '@/lib/dates';

export default function RegisterPage() {
  const options = useAuthOptions();
  useDocumentTitle(t('auth.register'));
  if (options.data?.allowRegistration === false) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className='text-xl'>{t('auth.registrationClosed')}</CardTitle>
          <CardDescription>{t('auth.registrationClosedHint')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className='w-full'>
            <Link href='/login'>{t('auth.goToLogin')}</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <AuthForm
      title={t('auth.createWorkspace')}
      description={t('auth.createWorkspaceHint')}
      submitLabel={t('auth.registerSubmit')}
      fields={[
        { name: 'displayName', label: t('auth.yourName'), placeholder: t('auth.namePlaceholder'), autoComplete: 'name' },
        { name: 'tenantName', label: t('common.workspaceName'), placeholder: t('auth.workspacePlaceholder') },
        { name: 'email', label: t('common.email'), type: 'email', placeholder: 'you@example.com', autoComplete: 'email' },
        { name: 'password', label: t('auth.newPassword'), type: 'password', autoComplete: 'new-password' },
      ]}
      submit={(v) =>
        api.auth.register({ displayName: v.displayName, tenantName: v.tenantName, email: v.email, password: v.password, timeZone: localTimeZone(), language: getLocale() ?? undefined })
      }
      footer={{ text: t('auth.haveAccount'), href: '/login', link: t('auth.login') }}
    />
  );
}
