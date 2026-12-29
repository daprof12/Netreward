import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

/** What someone filled in on the sign-up form before leaving for Google or Apple. */
export const signupChoices: { country?: string; displayName?: string } = {};
export const forgetSignupChoices = () => { delete signupChoices.country; delete signupChoices.displayName; };

/** True for an account that was made with Google or Apple. The server decides whether it still has to answer the sign-up questions. */
export const madeWithSocial = (user: User | null) => !!user && !['email', 'phone'].includes(user.app_metadata?.provider ?? 'email');

/** Signs in with Google or Apple in the phone's own browser window. Returns false when the person closed it. */
export async function signInWith(provider: 'google' | 'apple'): Promise<boolean> {
  const redirectTo = Linking.createURL('auth'); // netreward://auth – must be on the redirect list in Supabase
  const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return false;

  const url = new URL(result.url);
  const answer = new URLSearchParams(url.hash.slice(1));
  url.searchParams.forEach((value, key) => answer.set(key, value));
  const problem = answer.get('error_description');
  if (problem) throw new Error(problem);

  const code = answer.get('code'), access_token = answer.get('access_token'), refresh_token = answer.get('refresh_token');
  const { error: failed } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : access_token && refresh_token ? await supabase.auth.setSession({ access_token, refresh_token }) : { error: new Error('The sign-in was not completed.') };
  if (failed) throw failed;
  return true;
}
