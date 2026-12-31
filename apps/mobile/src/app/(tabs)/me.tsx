import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { localeNames, locales, matchLocale, t } from '@ainative/i18n';
import { Button, Card, Chip, Muted } from '@/components/ui';
import { getApi } from '@/lib/api';
import { auth, useAuth } from '@/lib/auth';
import { useCan, useSession, useSetLanguage } from '@/lib/session';
import { usePalette } from '@/lib/theme';

type Route = '/agents' | '/runs' | '/projects' | '/analytics' | '/erp' | '/workflows';

/** “我的”里的入口：没有权限或模块停用时不显示。 */
const entries: { feature: string; route: Route; icon: keyof typeof Ionicons.glyphMap; title: string; hint: string }[] = [
  { feature: 'agents.view', route: '/agents', icon: 'people-outline', get title() { return t('nouns.agents'); }, get hint() { return t('mobile.agentsHint'); } },
  { feature: 'runs.view', route: '/runs', icon: 'pulse-outline', get title() { return t('nouns.runs'); }, get hint() { return t('mobile.runsHint'); } },
  { feature: 'projects.view', route: '/projects', icon: 'flag-outline', get title() { return t('nouns.projects'); }, get hint() { return t('mobile.projectsHint'); } },
  { feature: 'analytics.view', route: '/analytics', icon: 'bar-chart-outline', get title() { return t('common.analytics'); }, get hint() { return t('mobile.analyticsHint'); } },
  { feature: 'erp.view', route: '/erp', icon: 'cube-outline', get title() { return t('common.ordersAndStock'); }, get hint() { return t('mobile.erpHint'); } },
  { feature: 'workflows.view', route: '/workflows', icon: 'flash-outline', get title() { return t('mobile.workflows'); }, get hint() { return t('mobile.workflowsHint'); } },
];

export default function MeScreen() {
  const p = usePalette();
  const { baseUrl } = useAuth();
  const session = useSession();
  const can = useCan();
  const setLanguage = useSetLanguage();
  const language = useMutation({ mutationFn: setLanguage });
  const switchTenant = useMutation({
    mutationFn: async (tenantId: string) => {
      const { token } = auth.get();
      const response = await getApi().auth.switchTenant({ tenantId });
      // 等待期间已经退出登录时不再换上新令牌。
      if (auth.get().token === token) {
        await auth.setToken(response.accessToken);
      }
    },
  });

  return (
    <ScrollView style={{ backgroundColor: p.background }} contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: t('mobile.me') }} />
      {session.data ? (
        <Card>
          <Text style={{ color: p.text, fontSize: 18, fontWeight: '600' }}>{session.data.user.displayName}</Text>
          <Muted>{session.data.user.email}</Muted>
          <Muted>
            {t('mobile.workspaceLine', { name: session.data.tenant.name, timeZone: session.data.tenant.timeZone })}
          </Muted>
        </Card>
      ) : null}
      {entries
        .filter((entry) => can(entry.feature))
        .map((entry) => (
          <Pressable key={entry.route} onPress={() => router.push(entry.route)} accessibilityRole='button'>
            <Card>
              <View style={styles.entry}>
                <Ionicons name={entry.icon} size={20} color={p.text} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: p.text, fontWeight: '600' }}>{entry.title}</Text>
                  <Muted>{entry.hint}</Muted>
                </View>
                <Ionicons name='chevron-forward' size={18} color={p.muted} />
              </View>
            </Card>
          </Pressable>
        ))}
      {session.data && session.data.tenants.length > 1 ? (
        <Card>
          <Text style={{ color: p.text, fontWeight: '600' }}>{t('app.switchWorkspace')}</Text>
          {session.data.tenants.map((t) => (
            <Chip key={t.id} label={t.name} active={t.id === session.data.tenant.id} onPress={() => switchTenant.mutate(t.id)} />
          ))}
        </Card>
      ) : null}
      {session.data ? (
        <Card>
          <Text style={{ color: p.text, fontWeight: '600' }}>{t('app.language')}</Text>
          <Chip
            label={t('app.languageOfWorkspace', { language: localeNames[matchLocale([session.data.tenant.language]) ?? 'en'] })}
            active={!session.data.user.language}
            onPress={() => language.mutate(null)}
          />
          {locales.map((locale) => (
            <Chip key={locale} label={localeNames[locale]} active={session.data.user.language === locale} onPress={() => language.mutate(locale)} />
          ))}
        </Card>
      ) : null}
      <Card>
        <Text style={{ color: p.text, fontWeight: '600' }}>{t('mobile.server')}</Text>
        <Muted>{baseUrl}</Muted>
      </Card>
      <Button title={t('app.signOut')} variant='danger' onPress={() => void auth.setToken(null)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
