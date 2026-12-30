import { reportFault, serve } from '../_shared/monitor.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { adminKey } from '../_shared/keys.ts';
import { corsHeaders, json, requireAdmin, safeEqual } from '../_shared/security.ts';
import { api, crmEmail, emailReady, env, numbers, ownPicture, publish, sendMessage, siteUrl, smsReady } from '../_shared/crm.ts';
import { aiReady, recent, TYPES, writePosts } from '../_shared/crm-ai.ts';

/**
 * The CRM's engine. The database wakes it when there is work, with a key that works once (security-fixes/54_automatic_work.sql); an admin can also press "Run now".
 * It moves automations on, sends waiting messages, publishes approved posts that are due, reads likes and views,
 * and writes the daily drafts. Without a provider's keys that part waits and nothing is marked as sent.
 */
const AUTO = ['facebook', 'instagram', 'linkedin', 'x', 'telegram'];
async function work(db: any) {
  const out: Record<string, unknown> = {}, { data: s } = await db.from('crm_settings').select('data').single(), set = s?.data ?? {};
  out.moved = (await db.rpc('crm_tick')).data;
  const channels = [...(emailReady() ? ['email'] : []), ...(smsReady() ? ['sms'] : [])]; let sent = 0, failed = 0;
  if (channels.length) {
    const { data: list, error } = await db.rpc('crm_claim_messages', { p_channels: channels, p_limit: 40 }); if (error) { console.error('claim', error.message); reportFault('crm-worker', `Waiting messages could not be read: ${error.message}`); }
    const { data: tokens } = list?.length ? await db.from('crm_leads').select('id, unsub_token').in('id', list.map((m: any) => m.lead_id)) : { data: [] }, stop = new Map((tokens ?? []).map((t: any) => [t.id, t.unsub_token]));
    for (const m of list ?? []) { let ok = false, id = '', err = ''; try { id = await sendMessage(m, stop.get(m.lead_id) as string, String(set.postal ?? '')); ok = true; sent++; } catch (e) { err = (e as Error).message; failed++; } await db.rpc('crm_message_result', { p_id: m.id, p_ok: ok, p_provider: id, p_error: err || null }); await new Promise((r) => setTimeout(r, env('CRM_MOCK_URL') ? 0 : 550)); }
  }
  out.sent = sent; out.failed = failed; out.channels = channels;

  const { data: posts } = await db.rpc('crm_claim_posts'); let published = 0;
  for (const p of posts ?? []) {
    const { data: rows } = await db.from('crm_post_results').select('platform').eq('post_id', p.id).eq('status', 'waiting'), { data: links } = await db.from('crm_links').select('platform, code').eq('post_id', p.id);
    for (const { platform } of rows ?? []) {
      if (!AUTO.includes(platform)) continue; // TikTok and YouTube wait for a person
      const link = `${siteUrl()}/go/${links?.find((l: any) => l.platform === platform)?.code ?? ''}`; let row: Record<string, unknown>;
      try { const r = await publish(db, p, platform, link); row = { status: 'published', external_id: r.id, url: r.url ?? null, error: null, published_at: new Date().toISOString() }; published++; } catch (e) { row = { status: 'failed', error: (e as Error).message.slice(0, 300) }; }
      await db.from('crm_post_results').update(row).eq('post_id', p.id).eq('platform', platform);
    }
    await db.rpc('crm_post_finish', { p_id: p.id });
  }
  out.published = published;

  // Likes and views: every 3 hours, for posts of the last 30 days.
  const { data: old } = await db.from('crm_post_results').select('post_id, platform, external_id').eq('status', 'published').gt('published_at', new Date(Date.now() - 30 * 864e5).toISOString()).or(`measured_at.is.null,measured_at.lt.${new Date(Date.now() - 108e5).toISOString()}`).limit(15);
  for (const r of old ?? []) { let n = null; try { n = await numbers(db, r.platform, r.external_id); } catch (e) { console.warn('figures', r.platform, (e as Error).message); } await db.from('crm_post_results').update({ ...(n ?? {}), measured_at: new Date().toISOString() }).eq('post_id', r.post_id).eq('platform', r.platform); }

  // Daily drafts. The row for the day is written first, so a day is never done twice.
  const d = set.daily ?? {};
  if (d.on && aiReady()) {
    const now = new Date(), parts = new Intl.DateTimeFormat('en-CA', { timeZone: set.timezone || 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now), v = (k: string) => parts.find((p) => p.type === k)?.value ?? '', day = `${v('year')}-${v('month')}-${v('day')}`;
    const { data: done } = await db.from('crm_insights').select('id').eq('kind', 'daily').eq('body->>day', day).limit(1);
    if (Number(v('hour')) >= Number(d.hour ?? 7) && !done?.length) {
      const { data: mark } = await db.from('crm_insights').insert({ kind: 'daily', body: { day } }).select('id').single(), types = (d.types ?? []).filter((t: string) => TYPES.includes(t)), n = Math.min(6, Math.max(1, Number(d.count) || 1)); let made = 0, err = '';
      for (let i = 0; i < n && types.length; i++) try { const type = types[(i + Math.floor(Date.now() / 864e5)) % types.length], nets = (d.platforms ?? ['instagram', 'facebook']) as string[], [p] = await writePosts({ type, description: `${d.brief || 'Useful posts for people, services and creators.'} Today is ${day}.`, count: 1, platforms: nets }, await recent(db)); if (!p) continue; const { why: _w, ...post } = p; const { error } = await db.from('crm_posts').insert({ ...post, type, platforms: nets, media_kind: ['reel', 'video'].includes(type) ? 'video' : 'image', source: 'daily' }); if (error) throw new Error('not saved'); made++; } catch (e) { err = (e as Error).message; break; }
      await db.from('crm_insights').update({ body: { day, made, ...(err ? { error: err } : {}) } }).eq('id', mark?.id); out.drafts = made;
    }
  }
  return out;
}

/** How an email will look, filled in for an example contact. */
async function sample(db: any, b: any, site: string) {
  const text = (v: unknown, max: number) => String(v ?? '').slice(0, max), word: Record<string, string> = { name: 'Ada', full_name: 'Ada Obi', company: 'Example Ltd', country: 'Nigeria', link: `${site}/talk-to-us` };
  const fill = (t: string) => t.replaceAll('{{site}}', site).replace(/\{\{(\w+)\}\}/g, (all, k) => word[k] ?? all), { data: s } = await db.from('crm_settings').select('data').single();
  const { data: post } = /^[0-9a-f-]{36}$/.test(String(b.post_id ?? '')) ? await db.from('crm_posts').select('media').eq('id', b.post_id).eq('media_kind', 'image').maybeSingle() : { data: null };
  return crmEmail({ subject: fill(text(b.subject, 300)).replace(/[\r\n]+/g, ' '), body: fill(text(b.body, 20000)), image: ownPicture(post?.media?.[0]), stop: `${site}/unsubscribe/example`, postal: String(s?.data?.postal ?? ''), account: b.purpose === 'account' });
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, adminKey()), stop = new URL(req.url).searchParams.get('stop');
  // The "unsubscribe" button that mail programs show next to the sender.
  if (stop) { if (req.method === 'POST' && /^[0-9a-f-]{36}$/.test(stop)) await db.rpc('crm_unsubscribe', { p_token: stop }); return json({ ok: true }); }
  try {
    const key = req.headers.get('x-cron-key') ?? '', secret = env('CRM_CRON_SECRET');
    const wake = req.headers.get('x-wake') ?? '';
    if (/^[0-9a-f-]{36}$/.test(wake)) { if ((await db.rpc('crm_use_wake', { p_token: wake })).data !== true) throw new Error('This key was used already.'); return json(await work(db)); }
    if (secret.length >= 24 && safeEqual(key, secret)) return json(await work(db));
    const user = await requireAdmin(req, db, 'crm'), b = await req.json().catch(() => ({}));
    if (b?.action === 'preview') return json(await sample(db, b, siteUrl()));
    if (b?.action === 'test') {
      if (!emailReady()) return json({ error: 'Email is not set up yet. See Connections.' }, 400);
      if (!user.email) return json({ error: 'Your account has no email address.' }, 400);
      const mail = await sample(db, b, siteUrl());
      try { await api('Resend', 'https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() }, body: JSON.stringify({ from: env('CRM_FROM_EMAIL'), to: [user.email], ...mail, subject: `Test: ${mail.subject}` }) }); } catch (e) { return json({ error: (e as Error).message }, 400); }
      return json({ sent: true });
    }
    return json(await work(db));
  } catch (e) { return json({ error: (e as Error).message }, 403); }
});
