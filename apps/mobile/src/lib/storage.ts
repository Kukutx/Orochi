import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/** 原生端用系统安全存储；Web 预览没有 Keychain，退回 localStorage。 */
export const storage =
  Platform.OS === 'web'
    ? {
        getItemAsync: async (key: string) => globalThis.localStorage?.getItem(key) ?? null,
        setItemAsync: async (key: string, value: string) => globalThis.localStorage?.setItem(key, value),
        deleteItemAsync: async (key: string) => globalThis.localStorage?.removeItem(key),
      }
    : SecureStore;
