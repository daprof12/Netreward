import { createReporter, versionNumber } from './errorReport';

const url = import.meta.env.VITE_SUPABASE_URL as string, version = globalThis.chrome?.runtime?.getManifest?.().version ?? '0', page = typeof document !== 'undefined';
/** Tells the admins about errors (Security & System, Errors). Nothing is sent while developing. */
export const errors = createReporter({
  url, key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY, source: 'extension', version, build: versionNumber(version),
  device: /Edg\//.test(navigator.userAgent) ? 'Edge' : 'Chrome', place: () => (page ? 'window' : 'background'), off: import.meta.env.DEV,
});
self.addEventListener('error', (e) => { if (e instanceof ErrorEvent) errors.report(e.error ?? e.message); });
self.addEventListener('unhandledrejection', (e) => errors.report((e as PromiseRejectionEvent).reason));
if (page) addEventListener('pagehide', () => void errors.flush());
