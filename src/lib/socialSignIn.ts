import { createClient, type User } from '@supabase/supabase-js';
import { APP_ADDRESS, isDesktopApp } from '@/lib/appAddress';
import { supabase } from '@/lib/supabase';

export type SocialProvider = 'google' | 'apple';
export interface SignupChoices { role?: string; country?: string; displayName?: string }

const CHOICES = 'nrt_signup';
const WAIT_MS = 10 * 60_000;

// Google and Apple send people back with the problem in the address. Read it before the router changes the address.
let problem = new URLSearchParams(window.location.hash.replace(/^#\/?/, '')).get('error_description')
  ?? new URLSearchParams(window.location.search).get('error_description');
export function takeSignInProblem() {
  const text = problem;
  problem = null;
  return text;
}

/** What someone filled in on the sign-up form before leaving for Google or Apple. */
export function signupChoices(): SignupChoices {
  try { return JSON.parse(localStorage.getItem(CHOICES) || '{}'); } catch { return {}; }
}
export const forgetSignupChoices = () => localStorage.removeItem(CHOICES);

/** True for an account that was made with Google or Apple. The server decides whether it still has to answer the sign-up questions. */
export const madeWithSocial = (user: User | null) => !!user && !['email', 'phone'].includes(user.app_metadata?.provider ?? 'email');

let stopWaiting: (() => void) | undefined;

/** Starts signing in. On the web the page goes to Google or Apple; the desktop app opens the person's browser and waits for the answer. */
export async function signInWithSocial(provider: SocialProvider, choices?: SignupChoices): Promise<void> {
  if (choices) localStorage.setItem(CHOICES, JSON.stringify(choices));
  else forgetSignupChoices();

  if (!isDesktopApp) {
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: APP_ADDRESS } });
    if (error) throw error;
    return;
  }

  const app = window.electronAPI;
  if (!app?.onSocialSignIn) throw new Error('Update the NetReward app first.');
  stopWaiting?.();
  // Any program can receive a netreward:// link. With PKCE the code in it is worthless without the secret that stays in this window.
  const helper = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY, {
    auth: { flowType: 'pkce', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'nrt-social' },
  });
  const { data, error } = await helper.auth.signInWithOAuth({ provider, options: { redirectTo: 'netreward://auth', skipBrowserRedirect: true } });
  if (error) throw error;

  await new Promise<void>((resolve, reject) => {
    const end = (failed?: Error) => { stop(); clearTimeout(timer); stopWaiting = undefined; if (failed) reject(failed); else resolve(); };
    const timer = setTimeout(() => end(new Error('The sign-in took too long. Try again.')), WAIT_MS);
    const stop = app.onSocialSignIn(async (link) => {
      try {
        const answer = new URL(link).searchParams;
        const code = answer.get('code');
        if (!code) throw new Error(answer.get('error_description') || 'The sign-in was not completed.');
        const { data: signedIn, error: failed } = await helper.auth.exchangeCodeForSession(code);
        if (failed) throw failed;
        const { error: notKept } = await supabase.auth.setSession(signedIn.session);
        if (notKept) throw notKept;
        end();
      } catch (e) {
        end(e as Error);
      }
    });
    stopWaiting = () => end();
    window.open(data.url, '_blank', 'noopener');
  });
}
