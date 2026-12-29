import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { adminKey } from '../_shared/keys.ts';
import { corsHeaders, json, requireAdmin } from '../_shared/security.ts';
import { api, getToken, GRAPH, X } from '../_shared/crm.ts';
import { analyse, recent, rewrite, study, TYPES, writeMessage, writePosts } from '../_shared/crm-ai.ts';

/** Writing help for the CRM. Admins with the CRM area only. Everything is saved as a draft. */
const PLATFORMS = ['instagram', 'facebook', 'linkedin', 'x', 'telegram', 'tiktok', 'youtube'];
const str = (v: unknown, max: number) => String(v ?? '').slice(0, max);
serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, adminKey()), user = await requireAdmin(req, db, 'crm'), b = await req.json(), nets = (Array.isArray(b.platforms) ? b.platforms : []).filter((p: string) => PLATFORMS.includes(p));
    // A limit per hour keeps a mistake or a stolen sign-in from running up the bill.
    const { count } = await db.from('crm_insights').select('id', { count: 'exact', head: true }).eq('kind', 'use').gt('created_at', new Date(Date.now() - 36e5).toISOString());
    if ((count ?? 0) >= 60) throw new Error('60 requests in one hour is the limit. Try again later.');
    await db.from('crm_insights').insert({ kind: 'use', body: { by: user.id, action: str(b.action, 20) } });
    switch (b.action) {
      case 'posts': {
        if (!TYPES.includes(b.type)) throw new Error('Choose a type first.');
        const posts = await writePosts({ type: b.type, description: str(b.description, 3000), count: b.count, goal: str(b.goal, 200), audience: str(b.audience, 200), platforms: nets }, await recent(db));
        const { data, error } = await db.from('crm_posts').insert(posts.map(({ why: _w, ...p }) => ({ ...p, type: b.type, platforms: nets, media_kind: ['reel', 'video'].includes(b.type) ? 'video' : 'image', source: 'ai', created_by: user.id }))).select('id');
        if (error) throw new Error('The posts could not be saved.'); return json({ posts: data.map((d: any, i: number) => ({ id: d.id, why: posts[i].why })) });
      }
      case 'caption': return json(await rewrite(str(b.caption, 5000), str(b.wish, 500), nets));
      case 'message': if (!['email', 'sms', 'call'].includes(b.channel)) throw new Error('Choose email, SMS or call.'); return json(await writeMessage(b.channel, str(b.description, 3000), str(b.kind, 60)));
      case 'analyse': {
        const [{ data: leads }, { data: links }, posts] = await Promise.all([db.from('crm_leads').select('link_id, stage, kind, source').limit(5000), db.from('crm_links').select('id, platform, clicks, post_id, campaign_id').limit(1000), recent(db)]);
        const body = await analyse({ posts, links: (links ?? []).map((l: any) => ({ network: l.platform, clicks: l.clicks, contacts: (leads ?? []).filter((x: any) => x.link_id === l.id).length, won: (leads ?? []).filter((x: any) => x.link_id === l.id && x.stage === 'won').length })), contacts_by_source: (leads ?? []).reduce((o: any, l: any) => ({ ...o, [l.source]: (o[l.source] ?? 0) + 1 }), {}) });
        const { data, error } = await db.from('crm_insights').insert({ kind: 'results', body }).select().single(); if (error) throw new Error('The study could not be saved.'); return json(data);
      }
      case 'study': {
        const { data: c } = await db.from('crm_competitors').select('*').eq('id', b.id).maybeSingle(); if (!c) throw new Error('Competitor not found.');
        const h = c.handles ?? {}, figures: Record<string, unknown> = {}, clean = (s: unknown) => String(s ?? '').replace(/^@/, '').trim(), ok = (s: string) => /^[\w.]{1,60}$/.test(s);
        if (ok(clean(h.instagram))) try { const t = await getToken(db, 'instagram'), r = await api('Instagram', `${GRAPH}/${t.ig}?fields=business_discovery.username(${clean(h.instagram)}){followers_count,media_count,media.limit(12){like_count,comments_count,media_type,timestamp,caption}}`, { headers: { Authorization: `Bearer ${t.access}` } }); figures.instagram = r.business_discovery; } catch (e) { figures.instagram_missing = (e as Error).message; }
        if (ok(clean(h.x))) try { const t = await getToken(db, 'x'), r = await api('X', `${X}/users/by/username/${clean(h.x)}?user.fields=public_metrics,description`, { headers: { Authorization: `Bearer ${t.access}` } }); figures.x = r.data; } catch (e) { figures.x_missing = (e as Error).message; }
        const r = await study({ name: c.name, website: c.website, handles: h }, figures), numbers = { instagram: (figures.instagram as any)?.followers_count, x: (figures.x as any)?.public_metrics?.followers_count, sources: r.sources, ideas: r.ideas };
        const { data, error } = await db.from('crm_competitors').update({ strengths: r.strengths, weaknesses: r.weaknesses, our_answer: r.our_answer, numbers, studied_at: new Date().toISOString() }).eq('id', c.id).select().single(); if (error) throw new Error('The study could not be saved.'); return json(data);
      }
      default: throw new Error('Unknown action.');
    }
  } catch (e) { const m = (e as Error).message; return json({ error: m }, /admin role|nauthorized|authorization/.test(m) ? 403 : 400); }
});
