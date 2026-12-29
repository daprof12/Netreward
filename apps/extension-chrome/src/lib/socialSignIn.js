// Runs in the background program: the popup closes as soon as the Google or Apple window opens.
const URL_ = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;
/** The place where supabase-js, used by the popup, looks for the signed-in person. */
const SESSION = `sb-${new URL(URL_).hostname.split('.')[0]}-auth-token`;

export async function socialSignIn(provider) {
  if (!['google', 'apple'].includes(provider)) throw new Error('Unknown sign-in method');
  const back = chrome.identity.getRedirectURL(); // https://<extension id>.chromiumapp.org/ – must be on the redirect list in Supabase
  const link = await chrome.identity.launchWebAuthFlow({
    url: `${URL_}/auth/v1/authorize?provider=${provider}&redirect_to=${encodeURIComponent(back)}`, interactive: true,
  });
  if (!link?.startsWith(back)) throw new Error('The sign-in was not completed.');
  const url = new URL(link);
  const answer = new URLSearchParams(url.hash.slice(1) || url.search);
  const access_token = answer.get('access_token'), refresh_token = answer.get('refresh_token');
  if (!access_token || !refresh_token) throw new Error(answer.get('error_description') || 'The sign-in was not completed.');

  const res = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${access_token}` } });
  if (!res.ok) throw new Error('The sign-in was not accepted.');
  const expires_in = Number(answer.get('expires_in')) || 3600;
  await chrome.storage.local.set({ [SESSION]: JSON.stringify({
    access_token, refresh_token, token_type: 'bearer', expires_in, expires_at: Math.floor(Date.now() / 1000) + expires_in, user: await res.json(),
  }) });
}
