// The project's own Supabase keys. Supabase passes the new keys as a list, for example {"default":"sb_secret_..."}.
// The old names are only a fallback until the old keys are switched off (security-fixes/GO-LIVE.md, step E2).

function pick(list: string, old: string): string {
  let keys: Record<string, string> = {};
  try {
    keys = JSON.parse(Deno.env.get(list) || '{}') ?? {};
  } catch {
    console.error(`${list} could not be read`);
  }
  // A replaced key can have any name, so use the only one there is when "default" was deleted.
  const key = keys.default || Object.values(keys)[0] || Deno.env.get(old);
  if (!key) throw new Error(`No Supabase key: ${list} is empty`);
  return key;
}

/** Full access to the database. Never send it to a browser or write it to a log. */
export const adminKey = () => pick('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');

/** The public key that the apps use. */
export const projectPublicKey = () => pick('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
