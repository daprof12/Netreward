import { supabase } from '@/lib/supabase';

const KEY = 'nrt_ref';

/** An invite link is /join?ref=CODE. Keep the code until the visitor has an account. */
export function rememberReferral() {
  const code = new URLSearchParams(window.location.search).get('ref');
  if (window.location.pathname === '/join' && code && /^[\w-]{4,40}$/.test(code)) localStorage.setItem(KEY, code);
}

/** Called once someone is signed in. Returns a message to show, or null. */
export async function sendRememberedReferral(): Promise<string | null> {
  const code = localStorage.getItem(KEY);
  if (!code) return null;
  const { data, error } = await supabase.rpc('use_referral_code', { p_code: code });
  if (error) return null; // try again next time
  localStorage.removeItem(KEY);
  return data?.success ? data.message : null;
}
