import { createClient } from '@supabase/supabase-js';
import { setProbe, watchedFetch } from './serverState';

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://placeholder.supabase.co';
// The old anon key is used only while the new one is not filled in.
export const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || 'placeholder_key';

// Same name that supabase-js picks by default, so nobody is signed out by this.
const sessionKey = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;

export const supabase = createClient(supabaseUrl, supabaseKey, { auth: { storageKey: sessionKey }, global: { fetch: watchedFetch } });
setProbe(() => fetch(`${supabaseUrl}/auth/v1/health`, { headers: { apikey: supabaseKey }, cache: 'no-store', signal: AbortSignal.timeout(8000) }).then((r) => r.status < 500, () => false));

/**
 * Signs out, also without internet. supabase-js keeps the session in the browser when it can't reach the server,
 * so the account would be open again after a reload. Without a connection it can also keep trying for a long time.
 */
export async function endSession() {
  const first = supabase.auth.signOut().then(({ error }) => (error ? 'failed' : 'done'), () => 'failed');
  const result = await Promise.race([first, new Promise<string>((r) => setTimeout(() => r('slow'), 5000))]);
  if (result === 'done') return;
  localStorage.removeItem(sessionKey);
  // With no session left this needs no server. It tells this page and the other open tabs.
  if (result === 'failed') await supabase.auth.signOut().catch(() => {});
}

/** Checks a password without touching the session of this page, which would lose its second sign-in step. */
export async function wrongPassword(email: string, password: string) {
  const own = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'password-check' } });
  const { error } = await own.auth.signInWithPassword({ email, password });
  if (!error) await own.auth.signOut({ scope: 'local' });
  return error;
}
