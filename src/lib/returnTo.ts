// Remembers the page a signed-out person asked for (a payment link, for example) and brings them there after signing in.
const KEY = 'nrt_return_to';
const HOUR = 3_600_000;

export function rememberPage(path: string) {
  if (path === '/' || /^\/(login|join|reset-password)\b/.test(path)) return;
  try { localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() })); } catch { /* storage is blocked */ }
}

export function takeRememberedPage(): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    localStorage.removeItem(KEY);
    // Only our own pages: a path with one slash in front, never another site.
    return saved && Date.now() - saved.at < HOUR && /^\/(?![/\\])/.test(saved.path) ? saved.path : null;
  } catch { return null; }
}
