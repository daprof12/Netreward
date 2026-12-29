// Shared by the CRM functions: secrets, social sign-ins, sending and publishing.
// All keys are function secrets, typed in by the owner. The browser only learns whether a key exists, never its value.

export const env = (k: string) => Deno.env.get(k)?.trim() ?? '';
export const siteUrl = () => (env('CRM_SITE_URL') || 'https://app.netreward.online').replace(/\/+$/, '');
export const SECRETS = ['ANTHROPIC_API_KEY', 'RESEND_API_KEY', 'CRM_FROM_EMAIL', 'TERMII_API_KEY', 'TERMII_SENDER', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM', 'META_APP_ID', 'META_APP_SECRET', 'LINKEDIN_CLIENT_ID', 'LINKEDIN_CLIENT_SECRET', 'X_CLIENT_ID', 'X_CLIENT_SECRET', 'CANVA_CLIENT_ID', 'CANVA_CLIENT_SECRET', 'TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHANNEL', 'CRM_CRON_SECRET', 'CRM_SITE_URL'];
export const secretStatus = () => Object.fromEntries(SECRETS.map((k) => [k, !!env(k)]));
export const emailReady = () => !!(env('RESEND_API_KEY') && env('CRM_FROM_EMAIL'));
export const smsReady = () => !!((env('TERMII_API_KEY') && env('TERMII_SENDER')) || (env('TWILIO_ACCOUNT_SID') && env('TWILIO_AUTH_TOKEN') && env('TWILIO_FROM')));

/** fetch with a time limit. CRM_MOCK_URL sends every call to a test server on this computer instead; leave it empty online. */
export function call(url: string, init: RequestInit = {}, ms = 45000) {
  const mock = env('CRM_MOCK_URL'), u = new URL(url);
  return fetch(mock ? `${mock}/${u.host}${u.pathname}${u.search}` : url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(ms) });
}
/** Reads JSON, or throws the provider's own message. Addresses are left out, because some hold a token. */
export async function api(who: string, url: string, init: RequestInit = {}): Promise<any> {
  const r = await call(url, init), t = await r.text(); let d: any = {}; try { d = t ? JSON.parse(t) : {}; } catch { /* not JSON */ }
  if (!r.ok || d?.ok === false) throw new Error(`${who}: ${String(d?.error?.message ?? d?.error_description ?? d?.detail ?? d?.message ?? d?.description ?? d?.title ?? d?.error ?? `error ${r.status}`).slice(0, 220)}`);
  return new Proxy(d, { get: (o, k) => (k === '_headers' ? r.headers : o[k as string]) });
}
const form = (o: Record<string, string>) => new URLSearchParams(o);
const jsonInit = (token: string, body: unknown, extra: Record<string, string> = {}): RequestInit => ({ method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...extra }, body: JSON.stringify(body) });

// ── Signing in to the networks ──────────────────────────────────────────────
export const GRAPH = 'https://graph.facebook.com/v27.0', LI = 'https://api.linkedin.com/rest', X = 'https://api.x.com/2', CANVA = 'https://api.canva.com/rest/v1';
const LIH = { 'Linkedin-Version': '202611', 'X-Restli-Protocol-Version': '2.0.0' };
interface Oauth { authorize: string; token: string; id: string; secret: string; scope: string; pkce: boolean; basic: boolean; covers: string[] }
export const OAUTH: Record<string, Oauth> = {
  meta: { authorize: 'https://www.facebook.com/v27.0/dialog/oauth', token: `${GRAPH}/oauth/access_token`, id: 'META_APP_ID', secret: 'META_APP_SECRET', scope: 'pages_show_list,pages_read_engagement,pages_manage_posts,read_insights,instagram_basic,instagram_content_publish,instagram_manage_insights,business_management', pkce: false, basic: false, covers: ['facebook', 'instagram'] },
  linkedin: { authorize: 'https://www.linkedin.com/oauth/v2/authorization', token: 'https://www.linkedin.com/oauth/v2/accessToken', id: 'LINKEDIN_CLIENT_ID', secret: 'LINKEDIN_CLIENT_SECRET', scope: 'w_organization_social r_organization_social rw_organization_admin', pkce: false, basic: false, covers: ['linkedin'] },
  x: { authorize: 'https://x.com/i/oauth2/authorize', token: 'https://api.x.com/2/oauth2/token', id: 'X_CLIENT_ID', secret: 'X_CLIENT_SECRET', scope: 'tweet.read tweet.write users.read media.write offline.access', pkce: true, basic: true, covers: ['x'] },
  canva: { authorize: 'https://www.canva.com/api/oauth/authorize', token: 'https://api.canva.com/rest/v1/oauth/token', id: 'CANVA_CLIENT_ID', secret: 'CANVA_CLIENT_SECRET', scope: 'asset:read asset:write design:content:read design:content:write design:meta:read profile:read', pkce: true, basic: true, covers: ['canva'] },
};
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const random = (n = 48) => b64url(crypto.getRandomValues(new Uint8Array(n)));
export const challenge = async (v: string) => b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));

export async function tokenCall(p: string, o: Record<string, string>) {
  const c = OAUTH[p], headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };
  if (c.basic) headers.Authorization = `Basic ${btoa(`${env(c.id)}:${env(c.secret)}`)}`; else { o.client_id = env(c.id); o.client_secret = env(c.secret); }
  return await api(p, c.token, { method: 'POST', headers, body: form(o) });
}
export async function saveToken(db: any, platform: string, token: Record<string, unknown>, account: Record<string, unknown>) {
  const a = await db.from('crm_accounts').upsert({ platform, connected_at: new Date().toISOString(), last_error: null, ...account }); if (a.error) throw new Error('The account could not be saved.');
  const t = await db.from('crm_account_tokens').upsert({ platform, token, updated_at: new Date().toISOString() }); if (t.error) throw new Error('The sign-in could not be saved.');
}
/** A sign-in that still works. X and Canva sign-ins run out after hours and are renewed here; each renewal key works once. */
export async function getToken(db: any, platform: string): Promise<any> {
  if (platform === 'telegram') { if (!env('TELEGRAM_BOT_TOKEN') || !env('TELEGRAM_CHANNEL')) throw new Error('Telegram is not connected.'); return { access: env('TELEGRAM_BOT_TOKEN'), chat: env('TELEGRAM_CHANNEL') }; }
  const { data } = await db.from('crm_account_tokens').select('token, updated_at').eq('platform', platform).maybeSingle();
  if (!data?.token?.access) throw new Error(`${platform} is not connected.`);
  const t = data.token; if (!t.expires || Date.parse(t.expires) > Date.now() + 120000) return t;
  if (!t.refresh) throw new Error(`The sign-in for ${platform} has run out. Connect it again.`);
  try {
    const n = await tokenCall(platform, { grant_type: 'refresh_token', refresh_token: t.refresh, ...(platform === 'x' ? { client_id: env('X_CLIENT_ID') } : {}) });
    const next = { ...t, access: n.access_token, refresh: n.refresh_token ?? t.refresh, expires: new Date(Date.now() + Number(n.expires_in ?? 3600) * 1000).toISOString() };
    const { error } = await db.from('crm_account_tokens').update({ token: next, updated_at: new Date().toISOString() }).eq('platform', platform); if (error) console.error('renewed sign-in not saved', platform);
    return next;
  } catch (e) {
    // Another run may have renewed it a moment ago.
    const { data: again } = await db.from('crm_account_tokens').select('token').eq('platform', platform).maybeSingle();
    if (again?.token?.access && again.token.access !== t.access) return again.token;
    await db.from('crm_accounts').update({ last_error: 'The sign-in has run out. Connect it again.' }).eq('platform', platform); throw e;
  }
}

// ── Publishing ──────────────────────────────────────────────────────────────
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Only files from our own public folder are ever fetched or passed on. */
export function ownFile(url: string) {
  const m = /^https?:\/\/[^/]+(\/storage\/v1\/object\/public\/social-media\/[\w./-]+)$/.exec(url); if (!m || m[1].includes('..')) throw new Error('This file is not in the social media folder.');
  return `${env('SUPABASE_URL')}${m[1]}`;
}
async function file(url: string) { const r = await fetch(ownFile(url), { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error('The picture or video could not be read.'); return { bytes: new Uint8Array(await r.arrayBuffer()), type: r.headers.get('content-type') ?? 'image/jpeg' }; }
async function until(who: string, look: () => Promise<string>, good: string[], bad: string[], tries = 40, ms = 3000) { for (let i = 0; i < tries; i++) { const s = await look(); if (good.includes(s)) return; if (bad.includes(s)) throw new Error(`${who} could not use this file.`); await wait(env('CRM_MOCK_URL') ? 5 : ms); } throw new Error(`${who} is still working on the file. Look on the network before you try again.`); }
export interface PostOut { id: string; url?: string }
/** Puts one post on one network. Throws when it did not work. */
export async function publish(db: any, post: any, platform: string, link: string): Promise<PostOut> {
  const video = post.media_kind === 'video', media: string[] = post.media ?? []; if (!media.length) throw new Error('The picture or video is missing.');
  const t = await getToken(db, platform), text = (post.caption.includes('{{link}}') ? post.caption.replaceAll('{{link}}', link) : `${post.caption}\n\n${link}`).trim();
  if (platform === 'telegram') {
    const u = `https://api.telegram.org/bot${t.access}`, cap = text.slice(0, 1024), send = (m: string, b: unknown) => api('Telegram', `${u}/${m}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
    const r = media.length > 1 ? await send('sendMediaGroup', { chat_id: t.chat, media: media.slice(0, 10).map((m, i) => ({ type: 'photo', media: m, ...(i ? {} : { caption: cap }) })) }) : await send(video ? 'sendVideo' : 'sendPhoto', { chat_id: t.chat, [video ? 'video' : 'photo']: media[0], caption: cap });
    const m = Array.isArray(r.result) ? r.result[0] : r.result; return { id: String(m.message_id), url: m.chat?.username ? `https://t.me/${m.chat.username}/${m.message_id}` : undefined };
  }
  if (platform === 'facebook') {
    const p = (path: string, o: Record<string, string>) => api('Facebook', `${GRAPH}/${path}`, { method: 'POST', body: form({ ...o, access_token: t.access }) });
    if (video) { const r = await p(`${t.page}/videos`, { file_url: media[0], description: text }); return { id: r.id, url: `https://www.facebook.com/${r.id}` }; }
    if (media.length === 1) { const r = await p(`${t.page}/photos`, { url: media[0], message: text }); return { id: r.post_id ?? r.id, url: `https://www.facebook.com/${r.post_id ?? r.id}` }; }
    const ids: string[] = []; for (const m of media.slice(0, 10)) ids.push((await p(`${t.page}/photos`, { url: m, published: 'false' })).id);
    const r = await p(`${t.page}/feed`, { message: text, ...Object.fromEntries(ids.map((id, i) => [`attached_media[${i}]`, JSON.stringify({ media_fbid: id })])) }); return { id: r.id, url: `https://www.facebook.com/${r.id}` };
  }
  if (platform === 'instagram') {
    const p = (path: string, o: Record<string, string>) => api('Instagram', `${GRAPH}/${path}`, { method: 'POST', body: form({ ...o, access_token: t.access }) }), g = (path: string) => api('Instagram', `${GRAPH}/${path}`, { headers: { Authorization: `Bearer ${t.access}` } });
    const ready = (id: string) => until('Instagram', async () => (await g(`${id}?fields=status_code`)).status_code, ['FINISHED'], ['ERROR', 'EXPIRED']), story = post.type === 'story'; let box: string;
    if (media.length > 1) { const kids: string[] = []; for (const m of media.slice(0, 10)) { const k = (await p(`${t.ig}/media`, { image_url: m, is_carousel_item: 'true' })).id; await ready(k); kids.push(k); } box = (await p(`${t.ig}/media`, { media_type: 'CAROUSEL', children: kids.join(), caption: text })).id; }
    else box = (await p(`${t.ig}/media`, { ...(video ? { video_url: media[0], media_type: story ? 'STORIES' : 'REELS' } : { image_url: media[0], ...(story ? { media_type: 'STORIES' } : {}) }), ...(story ? {} : { caption: text }) })).id;
    await ready(box); const id = (await p(`${t.ig}/media_publish`, { creation_id: box })).id; const l = await g(`${id}?fields=permalink`).catch(() => null); return { id, url: l?.permalink };
  }
  if (platform === 'linkedin') {
    const H = { Authorization: `Bearer ${t.access}`, ...LIH }, urns: string[] = [];
    for (const m of video ? media.slice(0, 1) : media.slice(0, 20)) {
      const f = await file(m);
      if (video) {
        const v = (await api('LinkedIn', `${LI}/videos?action=initializeUpload`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ initializeUploadRequest: { owner: t.org, fileSizeBytes: f.bytes.length, uploadCaptions: false, uploadThumbnail: false } }) })).value, parts: string[] = [];
        for (const s of v.uploadInstructions) { const r = await call(s.uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: f.bytes.slice(s.firstByte, s.lastByte + 1) }, 90000); if (!r.ok) throw new Error('LinkedIn: the video could not be uploaded.'); parts.push((r.headers.get('etag') ?? '').replaceAll('"', '')); }
        await api('LinkedIn', `${LI}/videos?action=finalizeUpload`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ finalizeUploadRequest: { video: v.video, uploadToken: v.uploadToken ?? '', uploadedPartIds: parts } }) });
        await until('LinkedIn', async () => (await api('LinkedIn', `${LI}/videos/${encodeURIComponent(v.video)}`, { headers: H })).status, ['AVAILABLE'], ['PROCESSING_FAILED']); urns.push(v.video);
      } else { const v = (await api('LinkedIn', `${LI}/images?action=initializeUpload`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ initializeUploadRequest: { owner: t.org } }) })).value; const r = await call(v.uploadUrl, { method: 'PUT', headers: { Authorization: H.Authorization, 'Content-Type': f.type }, body: f.bytes }); if (!r.ok) throw new Error('LinkedIn: the picture could not be uploaded.'); urns.push(v.image); }
    }
    // LinkedIn reads these signs as markup, so they are escaped.
    const r = await api('LinkedIn', `${LI}/posts`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ author: t.org, commentary: text.replace(/[\\|{}@[\]()<>*_~]/g, '\\$&'), visibility: 'PUBLIC', distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] }, content: urns.length > 1 ? { multiImage: { images: urns.map((id) => ({ id, altText: post.title })) } } : { media: { id: urns[0], ...(video ? { title: post.title } : { altText: post.title }) } }, lifecycleState: 'PUBLISHED', isReshareDisabledByAuthor: false }) });
    const id = r._headers.get('x-restli-id') ?? ''; return { id, url: id ? `https://www.linkedin.com/feed/update/${id}` : undefined };
  }
  if (platform === 'x') {
    const ids: string[] = [];
    for (const m of video ? media.slice(0, 1) : media.slice(0, 4)) {
      const f = await file(m), id = (await api('X', `${X}/media/upload/initialize`, jsonInit(t.access, { media_type: f.type, total_bytes: f.bytes.length, media_category: video ? 'tweet_video' : 'tweet_image' }))).data.id;
      for (let i = 0, s = 0; i < f.bytes.length; i += 4e6, s++) { const b = new FormData(); b.append('segment_index', String(s)); b.append('media', new Blob([f.bytes.slice(i, i + 4e6)])); await api('X', `${X}/media/upload/${id}/append`, { method: 'POST', headers: { Authorization: `Bearer ${t.access}` }, body: b }); }
      const e = await api('X', `${X}/media/upload/${id}/finalize`, { method: 'POST', headers: { Authorization: `Bearer ${t.access}` } });
      if (e.data?.processing_info) await until('X', async () => (await api('X', `${X}/media/upload?command=STATUS&media_id=${id}`, { headers: { Authorization: `Bearer ${t.access}` } })).data?.processing_info?.state ?? 'succeeded', ['succeeded'], ['failed']); ids.push(id);
    }
    // X counts every link as 23 letters.
    const room = 280 - (text.includes(link) ? 23 - link.length : 0); if (text.length > room) throw new Error('X: the text is too long. X allows 280 letters.');
    const r = await api('X', `${X}/tweets`, jsonInit(t.access, { text, media: { media_ids: ids } })); return { id: r.data.id, url: `https://x.com/i/status/${r.data.id}` };
  }
  throw new Error('This network has no automatic posting. Download the file and post it yourself.');
}
/** Likes, views and so on of a published post. Networks without figures give null. */
export async function numbers(db: any, platform: string, id: string): Promise<{ views: number; likes: number; comments: number; shares: number } | null> {
  if (!['facebook', 'instagram', 'x', 'linkedin'].includes(platform) || !id) return null;
  const t = await getToken(db, platform), H = { headers: { Authorization: `Bearer ${t.access}` } }, n = (v: unknown) => Math.max(0, Math.round(Number(v) || 0));
  if (platform === 'instagram') { const m = await api('Instagram', `${GRAPH}/${id}/insights?metric=views,likes,comments,shares`, H), v = (k: string) => n(m.data?.find((x: any) => x.name === k)?.values?.[0]?.value); return { views: v('views'), likes: v('likes'), comments: v('comments'), shares: v('shares') }; }
  if (platform === 'facebook') { const m = await api('Facebook', `${GRAPH}/${id}?fields=shares,reactions.summary(true).limit(0),comments.summary(true).limit(0)`, H); return { views: 0, likes: n(m.reactions?.summary?.total_count), comments: n(m.comments?.summary?.total_count), shares: n(m.shares?.count) }; }
  if (platform === 'x') { const m = (await api('X', `${X}/tweets/${id}?tweet.fields=public_metrics`, H)).data?.public_metrics ?? {}; return { views: n(m.impression_count), likes: n(m.like_count), comments: n(m.reply_count), shares: n(m.retweet_count) + n(m.quote_count) }; }
  const k = id.includes('ugcPost') ? 'ugcPosts' : 'shares', m = (await api('LinkedIn', `${LI}/organizationalEntityShareStatistics?q=organizationalEntity&organizationalEntity=${encodeURIComponent(t.org)}&${k}=List(${encodeURIComponent(id)})`, { headers: { ...H.headers, ...LIH } })).elements?.[0]?.totalShareStatistics ?? {};
  return { views: n(m.impressionCount), likes: n(m.likeCount), comments: n(m.commentCount), shares: n(m.shareCount) };
}

// ── Messages ────────────────────────────────────────────────────────────────
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function emailHtml(o: { subject: string; body: string; image?: string; stop: string; postal: string }) {
  const text = esc(o.body).replace(/https?:\/\/[^\s&<]+/g, (u) => `<a href="${u}" style="color:#0a6b04;font-weight:600">${u}</a>`).split(/\n{2,}/).map((p) => `<p style="margin:0 0 16px">${p.replace(/\n/g, '<br>')}</p>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(o.subject)}</title></head><body style="margin:0;background:#f3f8ef;font-family:Inter,Arial,sans-serif;color:#06170a"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:16px;overflow:hidden"><tr><td style="background:#74d81f;padding:18px 28px;font-weight:800;font-size:20px">NetReward</td></tr>${o.image ? `<tr><td><img src="${esc(o.image)}" alt="" width="600" style="display:block;width:100%;height:auto"></td></tr>` : ''}<tr><td style="padding:28px;font-size:16px;line-height:1.55">${text}</td></tr><tr><td style="padding:18px 28px;font-size:12px;line-height:1.5;color:#4d5b50;border-top:1px solid #e4ecdf">${o.postal ? `${esc(o.postal)}<br>` : ''}You get this because you agreed to hear from NetReward. <a href="${o.stop}" style="color:#4d5b50">Stop these emails</a></td></tr></table></td></tr></table></body></html>`;
}
/** Sends one message and gives back the provider's own number for it. */
export async function sendMessage(m: any, token: string, postal: string): Promise<string> {
  const site = siteUrl(), body = String(m.body).replaceAll('{{site}}', site);
  if (m.channel === 'email') {
    const stop = `${site}/unsubscribe/${token}`, image = m.media_url && /\/social-media\//.test(m.media_url) ? m.media_url : undefined;
    const r = await api('Resend', 'https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': m.id }, body: JSON.stringify({ from: env('CRM_FROM_EMAIL'), to: [m.recipient], subject: m.subject || 'NetReward', html: emailHtml({ subject: m.subject ?? '', body, image, stop, postal }), text: `${body}\n\n${postal ? `${postal}\n` : ''}Stop these emails: ${stop}`, headers: { 'List-Unsubscribe': `<${env('SUPABASE_URL')}/functions/v1/crm-worker?stop=${token}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }) });
    return r.id;
  }
  const to = String(m.recipient).replace(/[^\d+]/g, '').replace(/^00/, '+').replace(/^0(\d{10})$/, '+234$1');
  if (!/^\+?\d{8,15}$/.test(to)) throw new Error('The phone number needs a country code, such as +234.');
  if (env('TERMII_API_KEY') && env('TERMII_SENDER')) { const r = await api('Termii', `${env('TERMII_BASE_URL') || 'https://api.ng.termii.com'}/api/sms/send`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to: to.replace('+', ''), from: env('TERMII_SENDER'), sms: body, type: 'plain', channel: 'generic', api_key: env('TERMII_API_KEY') }) }); return String(r.message_id ?? ''); }
  const r = await api('Twilio', `https://api.twilio.com/2010-04-01/Accounts/${env('TWILIO_ACCOUNT_SID')}/Messages.json`, { method: 'POST', headers: { Authorization: `Basic ${btoa(`${env('TWILIO_ACCOUNT_SID')}:${env('TWILIO_AUTH_TOKEN')}`)}` }, body: form({ To: to.startsWith('+') ? to : `+${to}`, From: env('TWILIO_FROM'), Body: body }) }); return r.sid;
}
