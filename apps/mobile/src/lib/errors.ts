import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import { createReporter, versionNumber } from './errorReport';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '', version = Constants.expoConfig?.version ?? '0';
let screen = '/', token: () => Promise<string | null | undefined> = async () => null;
/** The layout tells which screen is open. */
export const atScreen = (path: string) => { screen = path; };
/** supabase.ts tells how to get the sign-in. This file cannot import it, because that one imports this. */
export const signInFrom = (f: typeof token) => { token = f; };

/** Tells the admins about errors (Security & System, Errors). Nothing is sent while developing. */
export const errors = createReporter({
  url, key: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '', source: 'phone',
  version, build: versionNumber(version), device: `${Platform.OS} ${Platform.Version}`, place: () => screen, token: () => token(), off: __DEV__ || !url,
});

if (!__DEV__) {
  const g = globalThis as any, before = g.ErrorUtils?.getGlobalHandler?.();
  g.ErrorUtils?.setGlobalHandler?.((error: unknown, fatal?: boolean) => {
    errors.report(error, fatal ? 'crash' : 'script');
    // A serious error closes the app. Give the report a moment to leave first.
    if (fatal) { void errors.flush(); setTimeout(() => before?.(error, fatal), 1500); } else before?.(error, fatal);
  });
  g.HermesInternal?.enablePromiseRejectionTracker?.({ allRejections: true, onUnhandled: (_id: number, error: unknown) => errors.report(error) });
  AppState.addEventListener('change', (state) => { if (state !== 'active') void errors.flush(); });
}
