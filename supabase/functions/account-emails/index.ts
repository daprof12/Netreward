import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { adminKey } from '../_shared/keys.ts';
import { reportFault, serve } from '../_shared/monitor.ts';
import { corsHeaders, json, requireAdmin } from '../_shared/security.ts';
import { call, env } from '../_shared/crm.ts';
import { EMAILS, render } from '../_shared/accountEmails.ts';

/**
 * Sends the emails about security and money that wait in account_emails (security-fixes/53_account_emails.sql).
 * Without an action anyone can call this address, so the request is ignored: the database decides what is due, and reserves it for one sender.
 * Admins with the System area can also ask for the status, look at an email, or send one to themselves.
 *
 * Secrets: RESEND_API_KEY, ACCOUNT_FROM_EMAIL (or CRM_FROM_EMAIL) and APP_URL; SUPPORT_EMAIL is optional. There is no fallback for the address of the app:
 * a link in a security email must never lead to a domain that is not ours.
 */
const from = () => env('ACCOUNT_FROM_EMAIL') || env('CRM_FROM_EMAIL');
const site = () => env('APP_URL').replace(/\/+$/, '');
/** Where answers go, and what somebody who is locked out can write to. Not needed, but better to have. */
const support = () => env('SUPPORT_EMAIL');
const missing = () => [!env('RESEND_API_KEY') && 'RESEND_API_KEY', !from() && 'ACCOUNT_FROM_EMAIL', !/^https:\/\/[^/]+$/.test(site()) && 'APP_URL'].filter(Boolean) as string[];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 'later' is for lost connections and limits, 'refused' for an email that can never be sent, 'setup' when the key or our domain is the problem. */
async function send(id: string, to: string, kind: string, data: Record<string, unknown>, name?: string | null): Promise<[result: 'sent' | 'later' | 'refused' | 'setup', info: string]> {
  let mail; try { mail = render(kind, data, name, site(), support()); } catch (e) { return ['refused', (e as Error).message]; }
  try {
    // The same id is never sent twice within a day, also when our own answer got lost.
    const r = await call('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': id }, body: JSON.stringify({ from: from(), to: [to], ...(support() && { reply_to: support() }), ...mail }) }, 15000);
    const d = await r.json().catch(() => ({}));
    if (r.ok) return ['sent', String(d.id ?? '')];
    const why = `${r.status}: ${String(d.message ?? 'no reason given').slice(0, 200)}`;
    return [r.status === 401 || r.status === 403 ? 'setup' : r.status === 400 || r.status === 422 ? 'refused' : 'later', why];
  } catch { return ['later', 'The email service did not answer']; }
}

async function sendWaiting(db: any) {
  const stopAt = Date.now() + 40_000; let sent = 0;
  while (Date.now() < stopAt) {
    const { data: due, error } = await db.rpc('claim_account_emails', { p_limit: 10 });
    if (error) throw new Error(`Waiting emails could not be read: ${error.message}`);
    if (!due?.length) break;
    for (const [i, m] of due.entries()) {
      const [result, info] = await send(m.id, m.to_email, m.kind, m.data, m.name);
      const { error: e } = await db.rpc('finish_account_email', { p_id: m.id, p_result: result === 'setup' ? 'later' : result, p_info: info });
      if (e) throw new Error(`An email was not recorded: ${e.message}`);
      if (result === 'sent') sent++;
      if (result === 'setup') {
        // The next one would fail the same way. Give the rest back, so they do not lose a try's worth of time.
        reportFault('account-emails', `The email service refuses us: ${info}`);
        for (const rest of due.slice(i + 1)) await db.rpc('finish_account_email', { p_id: rest.id, p_result: 'later', p_info: 'Waiting for the email service' });
        return sent;
      }
      await wait(550); // Resend allows two a second
    }
  }
  return sent;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, adminKey()), body = await req.json().catch(() => null), action = body?.action;
  if (!action) { if (!missing().length) await sendWaiting(db); return json({ ok: true }); }

  let user; try { user = await requireAdmin(req, db, 'system'); } catch (e) { return json({ error: (e as Error).message }, 403); }
  if (action === 'status') return json({ missing: missing(), from: from(), site: site(), support: support(), kinds: Object.entries(EMAILS).map(([id, k]) => ({ id, name: k.name })) });
  const kind = String(body.kind ?? ''); if (!Object.hasOwn(EMAILS, kind)) return json({ error: 'Choose an email.' }, 400);
  const { data: me } = await db.from('users').select('display_name').eq('id', user.id).maybeSingle();
  if (action === 'preview') return json(render(kind, EMAILS[kind].sample, me?.display_name, site() || 'https://example.com', support()));
  if (action === 'test') {
    if (missing().length) return json({ error: `Not set yet: ${missing().join(', ')}` }, 400);
    if (!user.email) return json({ error: 'Your account has no email address.' }, 400);
    const [result, info] = await send(crypto.randomUUID(), user.email, kind, EMAILS[kind].sample, me?.display_name);
    return result === 'sent' ? json({ sent: true }) : json({ error: `Not sent. ${info}` }, 400);
  }
  return json({ error: 'Unknown action.' }, 400);
});
