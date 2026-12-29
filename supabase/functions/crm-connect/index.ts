import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { adminKey } from '../_shared/keys.ts';
import { corsHeaders, json, requireAdmin } from '../_shared/security.ts';
import { api, call, CANVA, challenge, env, getToken, GRAPH, LI, OAUTH, ownFile, random, saveToken, secretStatus, siteUrl, tokenCall, X } from '../_shared/crm.ts';

/**
 * Connects the social accounts and Canva. The admin signs in on the network's own page; NetReward never sees a password.
 * Each network needs this address as its redirect address: https://<project>.supabase.co/functions/v1/crm-connect
 */
const back = () => env('CRM_CONNECT_URL') || `${env('SUPABASE_URL')}/functions/v1/crm-connect`;
const go = (q: Record<string, string>) => new Response(null, { status: 302, headers: { Location: `${siteUrl()}/admin/crm?tab=connections&${new URLSearchParams(q)}` } });
const until = (s?: number) => (s ? new Date(Date.now() + s * 1000).toISOString() : null);
const wait = (ms: number) => new Promise((r) => setTimeout(r, env('CRM_MOCK_URL') ? 5 : ms));

async function finish(db: any, p: string, code: string, verifier: string | null) {
  const t = await tokenCall(p, { grant_type: 'authorization_code', code, redirect_uri: back(), ...(verifier ? { code_verifier: verifier } : {}), ...(p === 'x' ? { client_id: env('X_CLIENT_ID') } : {}) });
  const base = { access: t.access_token, refresh: t.refresh_token, expires: until(t.expires_in) }, H = { headers: { Authorization: `Bearer ${t.access_token}` } };
  if (p === 'meta') {
    const long = await api('Facebook', `${GRAPH}/oauth/access_token?${new URLSearchParams({ grant_type: 'fb_exchange_token', client_id: env('META_APP_ID'), client_secret: env('META_APP_SECRET'), fb_exchange_token: t.access_token })}`);
    const pages = (await api('Facebook', `${GRAPH}/me/accounts?fields=id,name,access_token,followers_count,link,instagram_business_account{id,username,followers_count}&limit=50`, { headers: { Authorization: `Bearer ${long.access_token}` } })).data ?? [];
    if (!pages.length) throw new Error('No Facebook page was found. Make a page first, then connect again.');
    await usePage(db, pages.find((x: any) => /netreward/i.test(x.name)) ?? pages[0], pages);
  } else if (p === 'linkedin') {
    const L = { headers: { ...H.headers, 'Linkedin-Version': '202611', 'X-Restli-Protocol-Version': '2.0.0' } }, org = (await api('LinkedIn', `${LI}/organizationAcls?q=roleAssignee&role=ADMINISTRATOR&state=APPROVED`, L)).elements?.[0], urn = org?.organization ?? org?.organizationTarget;
    if (!urn) throw new Error('You are not an admin of a LinkedIn page.');
    const o = await api('LinkedIn', `${LI}/organizations/${urn.split(':').pop()}`, L); await saveToken(db, 'linkedin', { ...base, org: urn }, { handle: o.localizedName ?? 'LinkedIn page', url: o.vanityName ? `https://www.linkedin.com/company/${o.vanityName}` : null, external_id: urn, expires_at: base.refresh ? null : base.expires });
  } else if (p === 'x') { const u = (await api('X', `${X}/users/me?user.fields=public_metrics`, H)).data; await saveToken(db, 'x', base, { handle: `@${u.username}`, url: `https://x.com/${u.username}`, external_id: u.id, followers: u.public_metrics?.followers_count ?? null }); }
  else { const u = await api('Canva', `${CANVA}/users/me/profile`, H).catch(() => null); await saveToken(db, 'canva', base, { handle: u?.profile?.display_name ?? 'Canva' }); }
}
async function usePage(db: any, p: any, all: any[]) {
  const list = all.map((x) => ({ id: x.id, name: x.name, ig: x.instagram_business_account?.username ?? null }));
  await saveToken(db, 'facebook', { access: p.access_token, page: p.id, pages: all.map((x) => ({ ...x })) }, { handle: p.name, url: p.link ?? `https://www.facebook.com/${p.id}`, external_id: p.id, followers: p.followers_count ?? null, expires_at: null });
  const ig = p.instagram_business_account; if (ig) await saveToken(db, 'instagram', { access: p.access_token, ig: ig.id }, { handle: `@${ig.username}`, url: `https://www.instagram.com/${ig.username}`, external_id: ig.id, followers: ig.followers_count ?? null, expires_at: null });
  else await db.from('crm_accounts').delete().eq('platform', 'instagram');
  return list;
}
async function job(db: any, path: string, id: string) { for (let i = 0; i < 30; i++) { const t = await getToken(db, 'canva'), j = (await api('Canva', `${CANVA}/${path}/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${t.access}` } })).job; if (j.status === 'success') return j; if (j.status === 'failed') throw new Error(`Canva: ${j.error?.message ?? 'this did not work.'}`); await wait(1500); } throw new Error('Canva is taking too long. Try again.'); }

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, adminKey());
  if (req.method === 'GET') { // The network sends the admin's browser back here. The state is used once and proves who started it.
    const q = new URL(req.url).searchParams, { data: s } = await db.from('crm_oauth_states').delete().eq('state', q.get('state') ?? '').gt('created_at', new Date(Date.now() - 9e5).toISOString()).select().maybeSingle();
    if (!s) return go({ problem: 'This sign-in is too old. Start again.' }); if (q.get('error') || !q.get('code')) return go({ problem: 'The sign-in was stopped.' });
    try { await finish(db, s.platform, q.get('code')!, s.verifier); return go({ connected: s.platform }); } catch (e) { return go({ problem: (e as Error).message.slice(0, 200) }); }
  }
  try {
    const user = await requireAdmin(req, db, 'crm'), b = await req.json();
    switch (b.action) {
      case 'status': { const { data: a } = await db.from('crm_accounts').select('platform, handle, url, connected_at, expires_at, followers, last_error'), { data: f } = await db.from('crm_account_tokens').select('token').eq('platform', 'facebook').maybeSingle(); return json({ keys: secretStatus(), accounts: a ?? [], redirect: back(), pages: (f?.token?.pages ?? []).map((x: any) => ({ id: x.id, name: x.name })), page: f?.token?.page ?? null }); }
      case 'start': {
        const c = OAUTH[b.platform]; if (!c) throw new Error('Unknown network.'); if (!env(c.id) || !env(c.secret)) throw new Error(`Add the secrets ${c.id} and ${c.secret} first.`);
        const state = random(32), verifier = c.pkce ? random(64) : null; const { error } = await db.from('crm_oauth_states').insert({ state, platform: b.platform, verifier, admin_id: user.id }); if (error) throw new Error('The sign-in could not be started.');
        return json({ url: `${c.authorize}?${new URLSearchParams({ response_type: 'code', client_id: env(c.id), redirect_uri: back(), scope: c.scope, state, ...(verifier ? { code_challenge: await challenge(verifier), code_challenge_method: 'S256' } : {}) })}` });
      }
      case 'page': { const { data: f } = await db.from('crm_account_tokens').select('token').eq('platform', 'facebook').maybeSingle(), p = f?.token?.pages?.find((x: any) => x.id === b.id); if (!p) throw new Error('Page not found.'); await usePage(db, p, f.token.pages); return json({ ok: true }); }
      case 'telegram': { const t = await getToken(db, 'telegram'), g = (await api('Telegram', `https://api.telegram.org/bot${t.access}/getChat?chat_id=${encodeURIComponent(t.chat)}`)).result, n = (await api('Telegram', `https://api.telegram.org/bot${t.access}/getChatMemberCount?chat_id=${encodeURIComponent(t.chat)}`)).result; const { error } = await db.from('crm_accounts').upsert({ platform: 'telegram', handle: g.username ? `@${g.username}` : g.title, url: g.username ? `https://t.me/${g.username}` : null, external_id: String(g.id), followers: n, connected_at: new Date().toISOString(), last_error: null }); if (error) throw new Error('The channel could not be saved.'); return json({ ok: true }); }
      case 'disconnect': { await db.from('crm_account_tokens').delete().eq('platform', b.platform); await db.from('crm_accounts').update({ connected_at: null, expires_at: null, last_error: null }).eq('platform', b.platform); return json({ ok: true }); }
      case 'canva_open': { // One picture goes to Canva as a new design.
        const { data: p } = await db.from('crm_posts').select('id, title, status').eq('id', b.post_id).maybeSingle(); if (!p) throw new Error('Post not found.'); const w = Math.round(Number(b.w)), h = Math.round(Number(b.h)); if (!(w >= 40 && w <= 8000 && h >= 40 && h <= 8000)) throw new Error('The size is not right.');
        const f = await fetch(ownFile(String(b.image))); if (!f.ok) throw new Error('The picture could not be read.'); const t = await getToken(db, 'canva');
        const up = await api('Canva', `${CANVA}/asset-uploads`, { method: 'POST', headers: { Authorization: `Bearer ${t.access}`, 'Content-Type': 'application/octet-stream', 'Asset-Upload-Metadata': JSON.stringify({ name_base64: btoa(unescape(encodeURIComponent(p.title.slice(0, 24)))) }) }, body: await f.arrayBuffer() }), j = up.job.status === 'success' ? up.job : await job(db, 'asset-uploads', up.job.id);
        const d = (await api('Canva', `${CANVA}/designs`, { method: 'POST', headers: { Authorization: `Bearer ${t.access}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'type_and_asset', design_type: { type: 'custom', width: w, height: h }, asset_id: j.asset.id, title: p.title.slice(0, 200) }) })).design;
        await db.from('crm_posts').update({ canva_id: d.id, canva_url: d.urls.edit_url }).eq('id', p.id); return json({ url: d.urls.edit_url });
      }
      case 'canva_back': { // Brings the finished design back as files in our own folder.
        const { data: p } = await db.from('crm_posts').select('id, canva_id, media_kind').eq('id', b.post_id).maybeSingle(); if (!p?.canva_id) throw new Error('This post was not opened in Canva yet.'); const t = await getToken(db, 'canva'), video = p.media_kind === 'video';
        const e = await api('Canva', `${CANVA}/exports`, { method: 'POST', headers: { Authorization: `Bearer ${t.access}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ design_id: p.canva_id, format: video ? { type: 'mp4', quality: b.tall ? 'vertical_1080p' : 'horizontal_1080p' } : { type: 'png' } }) }), j = e.job.status === 'success' ? e.job : await job(db, 'exports', e.job.id), files: string[] = [];
        for (const [i, u] of (j.urls as string[]).slice(0, 10).entries()) { if (new URL(u).protocol !== 'https:') throw new Error('Canva sent an unsafe address.'); const r = await call(u, {}, 90000); if (!r.ok) throw new Error('The file from Canva could not be read.'); const path = `${p.id}/canva-${Date.now()}-${i}.${video ? 'mp4' : 'png'}`, { error } = await db.storage.from('social-media').upload(path, await r.arrayBuffer(), { contentType: video ? 'video/mp4' : 'image/png' }); if (error) throw new Error('The file could not be saved.'); files.push(path); }
        return json({ files });
      }
      default: throw new Error('Unknown action.');
    }
  } catch (e) { const m = (e as Error).message; return json({ error: m }, /admin role|nauthorized|authorization/.test(m) ? 403 : 400); }
});
