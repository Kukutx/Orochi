'use client';

import { t } from '@ainative/i18n';
import { AuthForm } from '@/components/app/auth-form';
import { useAuthOptions } from '@/features/auth/use-auth-options';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { api } from '@/lib/api';

export default function LoginPage() {
  const options = useAuthOptions();
  useDocumentTitle(t('auth.login'));
  return (
    <AuthForm
      title={t('auth.welcomeBack')}
      description={t('auth.loginHint')}
      submitLabel={t('auth.login')}
      fields={[
        { name: 'email', label: t('common.email'), type: 'email', placeholder: 'you@example.com', autoComplete: 'email' },
        { name: 'password', label: t('auth.password'), type: 'password', autoComplete: 'current-password' },
      ]}
      submit={(v) => api.auth.login({ email: v.email, password: v.password })}
      // 站点关闭注册时不显示注册入口；设置还没读到时也先不显示，避免闪一下又消失。
      footer={options.data?.allowRegistration ? { text: t('auth.noAccount'), href: '/register', link: t('auth.register') } : undefined}
    />
  );
}
