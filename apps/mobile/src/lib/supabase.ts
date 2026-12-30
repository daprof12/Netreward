import { AppState } from 'react-native';
import 'react-native-url-polyfill/auto';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';
import { errors, signInFrom } from './errors';

const ExpoSecureStoreAdapter = {
  getItem: (key: string) => {
    return SecureStore.getItemAsync(key);
  },
  setItem: (key: string, value: string) => {
    return SecureStore.setItemAsync(key, value);
  },
  removeItem: (key: string) => {
    return SecureStore.deleteItemAsync(key);
  },
};

export const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
// The old anon key is used only while the new one is not filled in.
export const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'placeholder_key';

// Same name that supabase-js picks by default, so nobody is signed out by this.
const sessionKey = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage: ExpoSecureStoreAdapter as any,
    storageKey: sessionKey,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  global: {
    fetch: async (input: any, init?: any) => {
      const r = await fetch(input, init);
      void errors.answer(typeof input === 'string' ? input : input.url ?? String(input), init?.method ?? 'GET', r);
      return r;
    },
  },
});
signInFrom(async () => (await supabase.auth.getSession()).data.session?.access_token);

/**
 * Signs out, also without internet. supabase-js keeps the session on the phone when it can't reach the server,
 * so the account would be open again on the next start.
 */
export async function endSession() {
  const { error } = await supabase.auth.signOut().catch((e) => ({ error: e }));
  if (error) await SecureStore.deleteItemAsync(sessionKey);
}

AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});
