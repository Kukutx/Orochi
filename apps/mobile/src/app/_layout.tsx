import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Platform, useColorScheme } from 'react-native';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { focusManager, MutationCache, onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Network from 'expo-network';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { toProblem } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { auth, useAuth } from '@/lib/auth';
import { openInLocale, useLocale } from '@/lib/locale';
import { useRealtimeSync } from '@/lib/realtime';

/**
 * 只有明确没有网络（NONE）时才算离线。不看能否访问互联网：内网部署的服务器在没有外网的 Wi-Fi 下也要能用；
 * 也不用 isConnected：安卓上识别不了的连接方式（USB 共享等）会报 UNKNOWN，isConnected 为 false，但其实连着网。
 */
function isOnline(state: Network.NetworkState) {
  return state.type !== Network.NetworkStateType.NONE;
}

// 断网时暂停查询和变更，恢复连接后自动继续，而不是一路报错（Web 预览沿用浏览器的 online/offline 事件）。
if (Platform.OS !== 'web') {
  onlineManager.setEventListener((setOnline) => {
    let changed = false;
    const subscription = Network.addNetworkStateListener((state) => {
      changed = true;
      setOnline(isOnline(state));
    });
    Network.getNetworkStateAsync()
      .then((state) => {
        if (!changed) {
          setOnline(isOnline(state));
        }
      })
      .catch(() => {
        // 取不到网络状态时按在线处理。
      });
    return () => subscription.remove();
  });
}

/** 网络错误（status 0）和服务端错误（≥500）重试两次；4xx 是确定的结果，不重试。 */
function shouldRetry(failureCount: number, error: unknown) {
  const { status } = toProblem(error);
  return (status === 0 || status >= 500) && failureCount < 2;
}

// 回到前台时让查询重新获取，相当于 Web 端的窗口聚焦刷新。
function useAppStateFocus() {
  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }

    const subscription = AppState.addEventListener('change', (status) => focusManager.setFocused(status === 'active'));
    return () => subscription.remove();
  }, []);
}

function RealtimeSync() {
  useRealtimeSync();
  return null;
}

export default function RootLayout() {
  const scheme = useColorScheme();
  const { ready, token } = useAuth();
  const locale = useLocale();
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 15_000, retry: shouldRetry } },
        mutationCache: new MutationCache({ onError: (error) => Alert.alert(t('mobile.actionFailed'), toProblem(error).title) }),
      }),
  );

  useAppStateFocus();
  useEffect(() => {
    void auth.hydrate();
  }, []);

  // Signed out, the app speaks the language of the device; signed in, that of the member (see useSession).
  const signedIn = !!token;
  useEffect(() => {
    if (ready) {
      void openInLocale(signedIn);
    }
  }, [ready, signedIn]);

  // 身份变化（退出、切换空间）时丢掉上一个身份的数据；切换空间后，还打开着的页面按新的空间重新获取。
  const identity = useRef(token);
  useEffect(() => {
    if (!token) {
      queryClient.clear();
    } else if (identity.current && identity.current !== token) {
      queryClient.getMutationCache().clear();
      void queryClient.resetQueries();
    }

    identity.current = token;
  }, [token, queryClient]);

  if (!ready || !locale) {
    return null;
  }

  return (
    <SafeAreaProvider>
      {/* Texts are read while drawing, so another language draws everything anew. */}
      <QueryClientProvider key={locale} client={queryClient}>
        <RealtimeSync />
        <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
          <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
            <Stack.Protected guard={!!token}>
              <Stack.Screen name='(tabs)' options={{ headerShown: false }} />
              <Stack.Screen name='chat/[id]' options={{ title: t('nouns.chat') }} />
              <Stack.Screen name='tasks/[id]' options={{ title: t('nouns.task') }} />
              <Stack.Screen name='tasks/new' options={{ title: t('common.newTask'), presentation: 'modal' }} />
              <Stack.Screen name='knowledge/[id]' options={{ title: t('nouns.document') }} />
              <Stack.Screen name='workflows/index' options={{ title: t('common.automation') }} />
              <Stack.Screen name='workflows/[id]' options={{ title: t('nouns.workflow') }} />
              <Stack.Screen name='workflows/runs/[id]' options={{ title: t('workflows.runDetails') }} />
              <Stack.Screen name='crm/deals/[id]' options={{ title: t('nouns.deal') }} />
              <Stack.Screen name='crm/companies/[id]' options={{ title: t('nouns.customer') }} />
              <Stack.Screen name='crm/contacts/[id]' options={{ title: t('nouns.contact') }} />
              <Stack.Screen name='crm/new' options={{ title: t('common.new'), presentation: 'modal' }} />
              <Stack.Screen name='erp/index' options={{ title: t('common.ordersAndStock') }} />
              <Stack.Screen name='erp/sales-orders/[id]' options={{ title: t('nouns.salesOrder') }} />
              <Stack.Screen name='erp/purchase-orders/[id]' options={{ title: t('nouns.purchaseOrder') }} />
              <Stack.Screen name='erp/products/[id]' options={{ title: t('nouns.product') }} />
              <Stack.Screen name='projects/index' options={{ title: t('nouns.projects') }} />
              <Stack.Screen name='projects/[id]' options={{ title: t('nouns.project') }} />
              <Stack.Screen name='analytics/index' options={{ title: t('common.analytics') }} />
              <Stack.Screen name='agents/index' options={{ title: t('nouns.agents') }} />
              <Stack.Screen name='agents/[id]' options={{ title: t('nouns.agent') }} />
              <Stack.Screen name='runs/index' options={{ title: t('nouns.runs') }} />
              <Stack.Screen name='runs/[id]' options={{ title: t('runs.details') }} />
            </Stack.Protected>
            <Stack.Protected guard={!token}>
              <Stack.Screen name='login' options={{ headerShown: false }} />
            </Stack.Protected>
          </Stack>
          <StatusBar style='auto' />
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
