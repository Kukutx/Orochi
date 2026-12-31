import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { t } from '@ainative/i18n';
import { Button, Field, Muted } from '@/components/ui';
import { getApi } from '@/lib/api';
import { auth, useAuth } from '@/lib/auth';
import { localTimeZone } from '@/lib/labels';
import { usePalette } from '@/lib/theme';

/** 安卓的 release 构建默认禁止明文 HTTP（开发构建和 Expo Go 不受限制）。 */
const cleartextBlocked = Platform.OS === 'android' && !__DEV__;

export default function LoginScreen() {
  const p = usePalette();
  const { baseUrl } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [server, setServer] = useState(baseUrl);
  const [form, setForm] = useState({ email: '', password: '', displayName: '', tenantName: '' });
  const submit = useMutation({
    mutationFn: async () => {
      await auth.setBaseUrl(server);
      const api = getApi();
      return mode === 'login'
        ? api.auth.login({ email: form.email.trim(), password: form.password })
        : api.auth.register({
            email: form.email.trim(),
            password: form.password,
            displayName: form.displayName.trim(),
            tenantName: form.tenantName.trim() || t('auth.defaultWorkspaceName', { name: form.displayName.trim() }),
            timeZone: localTimeZone(),
          });
    },
    onSuccess: (response) => auth.setToken(response.accessToken),
  });

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: p.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps='handled'>
          <Text style={[styles.brand, { color: p.text }]}>✦ {Constants.expoConfig?.name}</Text>
          <Text style={[styles.title, { color: p.text }]}>{mode === 'login' ? t('auth.welcomeBack') : t('auth.createWorkspace')}</Text>
          <Muted>{mode === 'login' ? t('auth.loginHint') : t('auth.createWorkspaceHint')}</Muted>
          <View style={styles.form}>
            {mode === 'register' ? (
              <>
                <Field label={t('auth.yourName')} value={form.displayName} onChangeText={(displayName) => setForm({ ...form, displayName })} placeholder={t('auth.namePlaceholder')} />
                <Field label={t('common.workspaceName')} value={form.tenantName} onChangeText={(tenantName) => setForm({ ...form, tenantName })} placeholder={t('auth.workspacePlaceholder')} />
              </>
            ) : null}
            <Field
              label={t('common.email')}
              value={form.email}
              onChangeText={(email) => setForm({ ...form, email })}
              keyboardType='email-address'
              autoComplete='email'
              placeholder='you@example.com'
            />
            <Field
              label={mode === 'login' ? t('auth.password') : t('auth.newPassword')}
              value={form.password}
              onChangeText={(password) => setForm({ ...form, password })}
              secureTextEntry
              autoComplete='password'
            />
            <Field label={t('mobile.serverAddress')} value={server} onChangeText={setServer} keyboardType='url' placeholder='http://192.168.1.10:5080' />
            {cleartextBlocked && /^http:\/\//i.test(server.trim()) ? (
              <Text style={{ color: p.warning, fontSize: 13, lineHeight: 19 }}>{t('mobile.httpsOnly')}</Text>
            ) : null}
            <Button
              title={mode === 'login' ? t('auth.login') : t('auth.registerSubmit')}
              onPress={() => submit.mutate()}
              loading={submit.isPending}
              disabled={!form.email || !form.password || (mode === 'register' && !form.displayName)}
            />
          </View>
          <Pressable onPress={() => setMode(mode === 'login' ? 'register' : 'login')} style={styles.switch}>
            <Muted>
              {mode === 'login' ? t('auth.noAccount') : t('auth.haveAccount')}{' '}
              <Text style={{ color: p.text, textDecorationLine: 'underline' }}>{mode === 'login' ? t('auth.register') : t('auth.login')}</Text>
            </Muted>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 24, paddingTop: 48, gap: 8 },
  brand: { fontSize: 16, fontWeight: '600', marginBottom: 24 },
  title: { fontSize: 26, fontWeight: '700' },
  form: { gap: 14, marginTop: 20 },
  switch: { alignItems: 'center', marginTop: 20 },
});
