import { createReporter } from './errorReport';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined, desktop = navigator.userAgent.toLowerCase().includes('electron');
const browser = /(Edg|OPR|Firefox|Chrome|Version)\/(\d+)/.exec(navigator.userAgent), system = /Android|iPhone|iPad|Windows|Mac OS|Linux/.exec(navigator.userAgent)?.[0];

function token() {
  try {
    const s = JSON.parse(localStorage.getItem(`sb-${new URL(url!).hostname.split('.')[0]}-auth-token`) ?? 'null');
    return s?.expires_at * 1000 > Date.now() ? (s.access_token as string) : null;
  } catch { return null; }
}

/** Tells the admins about errors (Security & System, Errors). Nothing is sent while developing. */
export const errors = createReporter({
  url: url ?? '', key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || '', source: desktop ? 'desktop' : 'web',
  build: __BUILD__, version: new Date(__BUILD__ * 1000).toISOString().slice(0, 16).replace('T', ' '), device: [browser && `${browser[1].replace('Edg', 'Edge').replace('OPR', 'Opera').replace('Version', 'Safari')} ${browser[2]}`, system, `${innerWidth}x${innerHeight}`].filter(Boolean).join(', '),
  place: () => (desktop || location.protocol === 'file:' ? location.hash.slice(1) || '/' : location.pathname), token,
  off: import.meta.env.DEV || !url,
});

addEventListener('error', (e) => { if (e instanceof ErrorEvent) errors.report(e.error ?? e.message, 'script', e.error ? undefined : `${e.filename}:${e.lineno}`); });
addEventListener('unhandledrejection', (e) => errors.report(e.reason));
// The last moment to send something when a page is closed or put away.
addEventListener('pagehide', () => void errors.flush());
document.addEventListener('visibilitychange', () => { if (document.hidden) void errors.flush(); });
// The desktop program itself, outside the page.
window.electronAPI?.onAppError?.((e) => errors.add('app', e.message, { stack: e.stack, place: 'desktop program' }));
