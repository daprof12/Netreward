/**
 * NetReward Tracking API — Supabase Edge Function
 *
 * Who may report usage:
 *   1. A partner's server, with its API key and a signature. It reports for members who linked themselves.
 *   2. A partner's web page, with a 15-minute pass that the partner's server asked for. Off unless the partner turns it on.
 *   3. A signed-in NetReward user (the browser extension), for their own devices and the campaigns they joined.
 *
 * Partner requests (POST, JSON):
 *   /tracking/link   { "code": "AB12C-D34EF" }           -> { "member_id": "..." }
 *   /tracking/connect { "code", "account_id", "account_name", "player_id", "gaming_platform" } -> { "members": [{ member_id, service_id, name, category }], "finish_url" }
 *     After the user tapped Authenticate in NetReward. Send the browser on to finish_url; the members work once the user arrives there.
 *     Games: player_id adds the player's ID to their NetReward account, confirmed, so they don't type it. gaming_platform: web, steam, playstation, ...
 *   /tracking/member { "member_id": "..." }              -> { "connected": true, "joined": true }
 *   /tracking/pass   { "member_id": "..." }              -> { "pass": "...", "expires_at": "..." }
 *   /tracking        { "events": [{ member_id, session_id, activity, bytes_up, bytes_down, duration_seconds, ... }] }
 *     activity: session (default) or cloud_play earn; download, upload and sync are recorded and normally don't.
 *     device: { id, type, os, name, ip, virtual } which of the member's devices this was. Each one is listed on its own in NetReward.
 *     player_id: the game's own ID for the player. It must be the one the user added in NetReward.
 * Headers:
 *   x-sp-api-key (service) or x-isp-api-key (network)
 *   x-nrt-timestamp: seconds since 1970, at most 5 minutes off
 *   x-hmac-sig: hex HMAC-SHA256(signing secret, timestamp + "." + raw body)
 * A web page sends x-nrt-pass instead of all three. While it closes, it can't send headers, so then the pass is in the body ("pass").
 */

import { reportFault, serve } from '../_shared/monitor.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { adminKey } from '../_shared/keys.ts';
import { findKeyOwner } from '../_shared/security.ts';

function getCorsHeaders(req: Request) {
  const origin = req.headers.get('Origin') || 'https://netreward.app';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-sp-api-key, x-isp-api-key, x-hmac-sig, x-nrt-timestamp, x-nrt-pass',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Credentials': 'true',
  };
}

const MAX_BATCH_SIZE = 100;
const MAX_CLOCK_SKEW_SECONDS = 300;
const PASS_LIFETIME_SECONDS = 15 * 60;
const GAMING_PLATFORMS = ['steam', 'playstation', 'xbox', 'nintendo_switch', 'oculus_vr', 'android', 'ios', 'web'];
const ACTIVITIES = ['session', 'cloud_play', 'download', 'upload', 'sync'];
const MAX_AGE_DAYS = 7;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A pass holds the service, the member and when it ends, signed with the service's own secret. */
async function makePass(secret: string, serviceId: string, memberId: string, expires: number): Promise<string> {
  const payload = btoa(JSON.stringify({ s: serviceId, m: memberId, e: expires })).replace(/=+$/, '');
  return payload + '.' + await hmacSha256(secret, 'pass.' + payload);
}

function readPass(pass: string): { serviceId: string; memberId: string; expires: number; payload: string; sig: string } | null {
  try {
    const [payload, sig] = pass.split('.');
    const { s, m, e } = JSON.parse(atob(payload));
    return UUID.test(s) && UUID.test(m) && Number.isFinite(e) && sig ? { serviceId: s, memberId: m, expires: e, payload, sig } : null;
  } catch {
    return null;
  }
}

/** A partner's event with every value checked, or the reason it is refused. */
function checkPartnerEvent(e: any): string | null {
  const whole = (v: unknown, max: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;
  if (!e || typeof e !== 'object') return 'Each event must be an object';
  if (typeof e.session_id !== 'string' || !e.session_id || e.session_id.length > 100) return 'session_id must be text of 1 to 100 characters';
  if (!whole(e.bytes_up ?? 0, 1e13) || !whole(e.bytes_down ?? 0, 1e13)) return 'bytes_up and bytes_down must be whole numbers, 0 or more';
  if (!whole(e.duration_seconds, 7 * 86400) || e.duration_seconds < 1) return 'duration_seconds must be a whole number from 1 to 604800';
  for (const k of ['session_start', 'session_end']) {
    if (e[k] != null && !Number.isFinite(Date.parse(e[k]))) return k + ' must be a date and time';
  }
  if (e.session_end != null && Date.parse(e.session_end) > Date.now() + MAX_CLOCK_SKEW_SECONDS * 1000) return 'session_end is in the future';
  if (e.session_end != null && Date.parse(e.session_end) < Date.now() - MAX_AGE_DAYS * 86400000) return `session_end is more than ${MAX_AGE_DAYS} days ago`;
  if (e.activity != null && !ACTIVITIES.includes(e.activity)) return 'activity must be one of ' + ACTIVITIES.join(', ');
  if (e.player_id != null && (typeof e.player_id !== 'string' || !e.player_id || e.player_id.length > 100 || !e.gaming_platform)) return 'player_id must be text, sent together with gaming_platform';
  if (e.category != null && (typeof e.category !== 'string' || e.category.length > 40)) return 'category must be text';
  if (e.campaign_id != null && !UUID.test(e.campaign_id)) return 'campaign_id is not valid';
  if (e.gaming_platform != null && !GAMING_PLATFORMS.includes(e.gaming_platform)) return 'gaming_platform must be one of ' + GAMING_PLATFORMS.join(', ');
  return null;
}

/** Compute HMAC-SHA256 hex digest */
async function hmacSha256(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Constant-time string comparison to prevent timing attacks */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

/** Resolves category for a campaign by querying linked service or network */
async function getCampaignCategory(supabase: any, campaignId: string): Promise<string> {
  try {
    const { data: camp } = await supabase
      .from('campaigns')
      .select(`
        service_id,
        network_id,
        svc:services!service_id (category),
        store_svc:services!store_service_id (category),
        net:networks (category)
      `)
      .eq('id', campaignId)
      .maybeSingle();

    if (camp) {
      if (camp.svc && (camp.svc as any).category) {
        return (camp.svc as any).category.toLowerCase();
      }
      if ((camp as any).store_svc?.category) return (camp as any).store_svc.category.toLowerCase();
      if (camp.net && (camp.net as any).category) {
        return (camp.net as any).category.toLowerCase();
      }
    }
  } catch (err) {
    console.error('Failed to resolve campaign category:', err);
  }
  return 'other';
}

/** One name per kind of service or network. Keep in step with usage_category() in the database. */
function usageCategory(category: string): string {
  const c = category.toLowerCase().trim();
  const same: Record<string, string> = {
    music: 'streaming', saas: 'ai', 'ai service': 'ai', productivity: 'ai', finance: 'ai', game: 'gaming', games: 'gaming',
    shopping: 'ecommerce', 'mobile network': 'mobile_network',
  };
  return same[c] ?? c;
}

/** Flags reports that can't be real, and "sessions" at download speed. What is paid is decided by payable_usage() in the database. */
function validateTelemetry(
  category: string,
  bytesUp: number,
  bytesDown: number,
  durationSec: number,
  limits: Record<string, number>,
  activity: string,
): { isAnomaly: boolean; flagType: string; details: string } {
  if (durationSec <= 0) {
    return { isAnomaly: true, flagType: 'IMPOSSIBLE_SPEED', details: `Duration is zero or negative (${durationSec}s).` };
  }
  // Real transfers can be as fast as the line allows, and they don't earn.
  if (!['session', 'cloud_play'].includes(activity)) return { isAnomaly: false, flagType: 'UNKNOWN', details: '' };

  const speed = (bytesUp + bytesDown) / durationSec / (1024 * 1024);
  const max = limits.default || 100;
  if (speed > max) {
    return { isAnomaly: true, flagType: 'IMPOSSIBLE_SPEED', details: `Sustained rate of ${speed.toFixed(2)} MB/s exceeds hardware speed limits (${max} MB/s).` };
  }
  const kind = usageCategory(category);
  const limit = limits[kind] ?? (kind === 'ecommerce' ? limits.browsing : undefined);
  if (activity === 'session' && limit && speed > limit) {
    return { isAnomaly: true, flagType: 'HIGH_VOLUME', details: `${speed.toFixed(2)} MB/s is more than using this service needs (${limit} MB/s), so it was counted as a download.` };
  }
  return { isAnomaly: false, flagType: 'UNKNOWN', details: '' };
}
const rateLimiter = new Map<string, { count: number; resetAt: number }>();
const MAX_REQUESTS_PER_MINUTE = 60;
// A partner's server speaks for all its members from one address, and many phones can share one too.
const MAX_PARTNER_REQUESTS_PER_MINUTE = 600;

function checkRateLimit(ip: string | null, apiKey: string | null, max: number): boolean {
  const key = `${ip || 'unknown'}-${apiKey || 'unknown'}`;
  const now = Date.now();
  const entry = rateLimiter.get(key);

  if (entry && now < entry.resetAt) {
    if (entry.count >= max) return false;
    entry.count++;
  } else {
    rateLimiter.set(key, { count: 1, resetAt: now + 60000 });
  }

  // Cleanup old entries randomly to prevent memory leak
  if (Math.random() < 0.01) {
    for (const [k, v] of rateLimiter.entries()) {
      if (Date.now() > v.resetAt) rateLimiter.delete(k);
    }
  }

  return true;
}

/** The address the request came from. Cloudflare sets the first one itself, so a visitor can't make it up. */
const addressOf = (req: Request) =>
  req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0].trim() || null;

/** What kind of device a browser runs on. */
function deviceOfBrowser(ua: string) {
  const os = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /CrOS/.test(ua) ? 'ChromeOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  const type = /TV|Tizen|Web0S|WebOS|BRAVIA|AFT[A-Z]/.test(ua) ? 'tv' : /PlayStation|Xbox|Nintendo/.test(ua) ? 'console' : /iPad|Tablet/.test(ua) || (os === 'Android' && !/Mobile/.test(ua)) ? 'tablet'
    : os === 'iOS' || os === 'Android' ? 'phone' : os ? 'laptop' : 'other';
  return { os, type };
}

serve(async (req) => {
  function jsonResponse(body: Record<string, unknown>, status = 200) {
    return new Response(JSON.stringify(body), {
      status,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  }

  // CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  const clientIp = req.headers.get('x-forwarded-for') || req.headers.get('cf-connecting-ip') || null;
  const seenIp = addressOf(req);
  const url = new URL(req.url);
  const tempSpKey = req.headers.get('x-sp-api-key') || url.searchParams.get('sp_key');
  const tempIspKey = req.headers.get('x-isp-api-key') || url.searchParams.get('isp_key');
  const tempApiKey = tempSpKey || tempIspKey || (req.headers.get('x-nrt-pass') ? 'pass' : null);

  if (!checkRateLimit(clientIp, tempApiKey, tempApiKey ? MAX_PARTNER_REQUESTS_PER_MINUTE : MAX_REQUESTS_PER_MINUTE)) {
    return jsonResponse({ error: 'Too many requests' }, 429);
  }

  if (req.method === 'GET') {
    // Dynamic SDK Initialization endpoint
    try {
      const url = new URL(req.url);
      const spApiKey = req.headers.get('x-sp-api-key') || url.searchParams.get('sp_key');
      const ispApiKey = req.headers.get('x-isp-api-key') || url.searchParams.get('isp_key');
      if (!spApiKey && !ispApiKey) {
        return jsonResponse({ error: 'Missing API key' }, 401);
      }
      const supabase = createClient(
        Deno.env.get('SUPABASE_URL') ?? '',
        adminKey()
      );

      let category = 'other';
      
      if (spApiKey) {
        // Always check the services table for category — works for both
        // centralized keys (sp_api_keys) and legacy per-service keys.
        const service = await findKeyOwner(supabase, 'service', spApiKey, 'category');

        if (service && service.category) {
          category = service.category.toLowerCase();
        } else {
          // Centralized key — resolve SP email → sp_profiles → services
          const { data: centralKey } = await supabase
            .from('sp_api_keys')
            .select('sp_email')
            .eq('sdk_key', spApiKey)
            .maybeSingle();

          if (centralKey?.sp_email) {
            const { data: spProfile } = await supabase
              .from('sp_profiles')
              .select('id, users!inner(email)')
              .eq('users.email', centralKey.sp_email)
              .maybeSingle();

            if (spProfile) {
              const { data: svc } = await supabase
                .from('services')
                .select('category')
                .eq('sp_id', spProfile.id)
                .limit(1)
                .maybeSingle();
              if (svc?.category) {
                category = svc.category.toLowerCase();
              }
            }
          }
        }
      } else if (ispApiKey) {
        // ISPs don't have categories.
        category = 'other';
      }

      return jsonResponse({ category });
    } catch (err) {
      console.error('SDK init error:', err);
      return jsonResponse({ error: 'Failed to initialize SDK' }, 500);
    }
  }

  // Only POST allowed for tracking events
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      adminKey()
    );

    // ── 1. Extract API key & JWT ─────────────────────────────────────
    // Support both headers (fetch) and query params (sendBeacon fallback)
    const url = new URL(req.url);
    const spApiKey = req.headers.get('x-sp-api-key') || url.searchParams.get('sp_key');
    const ispApiKey = req.headers.get('x-isp-api-key') || url.searchParams.get('isp_key');
    const storeApiKey = req.headers.get('x-store-api-key') || url.searchParams.get('store_key');
    const hmacSig = req.headers.get('x-hmac-sig');
    
    const authHeader = req.headers.get('authorization');
    let jwtUserId: string | null = null;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      const { data: userObj, error: authErr } = await supabase.auth.getUser(token);
      if (!authErr && userObj?.user) {
        jwtUserId = userObj.user.id;
      }
    }

    let passHeader = req.headers.get('x-nrt-pass');
    // A web page never acts as the person who happens to be signed in to NetReward in the same browser.
    if (passHeader) jwtUserId = null;
    const action = url.pathname.replace(/\/+$/, '').split('/').pop();

    // ── 2. Read and parse body ─────────────────────────────────
    const bodyText = await req.text();
    if (bodyText.length > 1_000_000) return jsonResponse({ error: 'Request is too large' }, 413);
    let payload: any;
    try {
      payload = JSON.parse(bodyText);
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400);
    }

    if (!payload || typeof payload !== 'object') return jsonResponse({ error: 'Invalid JSON payload' }, 400);
    if (!passHeader && !spApiKey && !ispApiKey && !jwtUserId && typeof payload.pass === 'string') passHeader = payload.pass;

    if (!spApiKey && !ispApiKey && !jwtUserId && !passHeader) {
      return jsonResponse({ error: 'Missing authentication. Sign the request with your API key, send a browser pass, or sign in.' }, 401);
    }

    async function signingSecret(column: 'service_id' | 'network_id', id: string): Promise<string | null> {
      const { data, error } = await supabase.from('provider_keys').select('signing_secret').eq(column, id).maybeSingle();
      if (error) throw new Error('Key lookup failed: ' + error.message);
      return data?.signing_secret ?? null;
    }

    let serviceId: string | null = null;
    let networkId: string | null = null;
    let secretKey: string | null = null;
    let providerType: string | null = null;
    // The business behind the key. It may only report usage for its own campaigns.
    let providerSpId: string | null = null;
    let providerIspId: string | null = null;

    let pass: ReturnType<typeof readPass> = null;

    if (passHeader) {
      pass = readPass(passHeader);
      const { data: key } = pass
        ? await supabase.from('provider_keys').select('signing_secret, browser_enabled').eq('service_id', pass.serviceId).maybeSingle()
        : { data: null };
      const valid = pass && key?.signing_secret && timingSafeEqual(pass.sig, await hmacSha256(key.signing_secret, 'pass.' + pass.payload));
      if (!pass || !valid) return jsonResponse({ error: 'This pass is not valid' }, 401);
      if (pass.expires * 1000 < Date.now()) return jsonResponse({ error: 'This pass has expired', code: 'pass_expired' }, 401);
      if (!key.browser_enabled) return jsonResponse({ error: 'Browser reporting is turned off for this service' }, 403);
      const { data: service } = await supabase.from('services').select('status').eq('id', pass.serviceId).maybeSingle();
      if (service?.status !== 'active') return jsonResponse({ error: 'Service is not active' }, 403);
      serviceId = pass.serviceId;
      providerType = 'sp';
    } else if (spApiKey) {
      // 1. Try centralized sp_api_keys table
      const { data: centralKey } = await supabase
        .from('sp_api_keys')
        .select('webhook_secret, status, sp_email, sp_id')
        .eq('sdk_key', spApiKey)
        .maybeSingle();

      if (centralKey) {
        if (centralKey.status !== 'active') {
          return jsonResponse({ error: `SP account is ${centralKey.status}` }, 403);
        }
        secretKey = centralKey.webhook_secret;
        providerSpId = centralKey.sp_id;

        // Resolve serviceId from centralized key → SP email → sp_profiles → services
        // This is required for auto campaign lookup.
        const svc = await findKeyOwner(supabase, 'service', spApiKey, 'id, sp_id, status');

        if (svc) {
          serviceId = svc.id;
          providerSpId ??= svc.sp_id;
        } else if (centralKey.sp_email) {
          // Fallback: resolve via SP email → sp_profiles → services
          const { data: spProfile } = await supabase
            .from('sp_profiles')
            .select('id, users!inner(email)')
            .eq('users.email', centralKey.sp_email)
            .maybeSingle();

          if (spProfile) {
            providerSpId ??= spProfile.id;
            const { data: spSvc } = await supabase
              .from('services')
              .select('id')
              .eq('sp_id', spProfile.id)
              .eq('status', 'active')
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle();
            if (spSvc) serviceId = spSvc.id;
          }
        }
      } else {
        // 2. Fallback to legacy services table
        const service = await findKeyOwner(supabase, 'service', spApiKey, 'id, sp_id, status');

        if (!service) {
          return jsonResponse({ error: 'Invalid SP API key' }, 401);
        }

        if (service.status !== 'active') {
          return jsonResponse({ error: `Service is ${service.status}` }, 403);
        }

        secretKey = await signingSecret('service_id', service.id);
        serviceId = service.id;
        providerSpId = service.sp_id;
      }
      providerType = 'sp';
    } else if (ispApiKey) {
      // 1. Try centralized isp_api_keys table
      const { data: centralKey } = await supabase
        .from('isp_api_keys')
        .select('webhook_secret, status, isp_email, isp_id')
        .eq('sdk_key', ispApiKey)
        .maybeSingle();

      if (centralKey) {
        if (centralKey.status !== 'active') {
          return jsonResponse({ error: `ISP account is ${centralKey.status}` }, 403);
        }
        secretKey = centralKey.webhook_secret;
        providerIspId = centralKey.isp_id;
        if (!providerIspId && centralKey.isp_email) {
          const { data: ispProfile } = await supabase
            .from('isp_profiles')
            .select('id, users!inner(email)')
            .eq('users.email', centralKey.isp_email)
            .maybeSingle();
          providerIspId = ispProfile?.id ?? null;
        }
      } else {
        // 2. Fallback to legacy networks table
        const network = await findKeyOwner(supabase, 'network', ispApiKey, 'id, isp_id, verified');

        if (!network) {
          return jsonResponse({ error: 'Invalid ISP API key' }, 401);
        }

        if (!network.verified) {
          return jsonResponse({ error: 'Network is not verified' }, 403);
        }

        secretKey = await signingSecret('network_id', network.id);
        networkId = network.id;
        providerIspId = network.isp_id;
      }
      providerType = 'isp';
    }

    // A request that uses a key must be signed, even when it also carries a sign-in.
    if (!pass && (spApiKey || ispApiKey)) {
      if (!secretKey) {
        return jsonResponse({ error: 'No signing secret yet. Create one in your dashboard, on the Edit page of this service or network.' }, 403);
      }
      const timestamp = req.headers.get('x-nrt-timestamp') ?? '';
      if (!hmacSig || !/^\d{9,11}$/.test(timestamp)) {
        return jsonResponse({ error: 'Send x-nrt-timestamp (seconds) and x-hmac-sig with every request.' }, 401);
      }
      if (Math.abs(Date.now() / 1000 - Number(timestamp)) > MAX_CLOCK_SKEW_SECONDS) {
        return jsonResponse({ error: 'x-nrt-timestamp is more than 5 minutes off. Check your server clock and sign each request when you send it.' }, 401);
      }
      if (!timingSafeEqual(hmacSig.toLowerCase(), await hmacSha256(secretKey, timestamp + '.' + bodyText))) {
        return jsonResponse({ error: 'Wrong signature. Sign timestamp + "." + the raw request body with your signing secret.' }, 401);
      }
    }

    /** The member this partner may report for, or null. */
    async function findMember(memberId: unknown): Promise<any> {
      if (typeof memberId !== 'string' || !UUID.test(memberId) || (!serviceId && !networkId)) return null;
      const { data, error } = await supabase.from('member_links').select('id, user_id, device_id').eq('id', memberId)
        .eq(serviceId ? 'service_id' : 'network_id', (serviceId ?? networkId)!).is('revoked_at', null).maybeSingle();
      if (error) throw new Error('Member lookup failed: ' + error.message);
      return data;
    }

    /** A partner's event: the linked member's device and the campaign of this service or network that they joined. */
    const joinedCampaigns = new Map<string, Promise<any[]>>();
    function campaignsOf(userId: string) {
      let found = joinedCampaigns.get(userId);
      if (!found) {
        found = (async () => {
          const filter = serviceId ? `service_id.eq.${serviceId},store_service_id.eq.${serviceId}` : `network_id.eq.${networkId}`;
          const { data, error } = await supabase.from('campaigns').select('id, service:service_id(category), store_service:store_service_id(category), user_campaigns!inner(user_id)')
            .eq('status', 'active').eq('user_campaigns.user_id', userId).or(filter).order('created_at', { ascending: false });
          if (error) throw new Error('Campaign lookup failed: ' + error.message);
          return data ?? [];
        })();
        joinedCampaigns.set(userId, found);
      }
      return found;
    }

    if (action === 'link' || action === 'pass' || action === 'connect' || action === 'member') {
      if (pass || (!spApiKey && !ispApiKey)) return jsonResponse({ error: 'Only your server can do this, with a signed request.' }, 401);
      if (!serviceId && !networkId) return jsonResponse({ error: 'This key does not belong to one service or network' }, 400);
      if (action === 'link') {
        const { data: memberId, error } = await supabase.rpc('redeem_link_code', {
          p_service_id: serviceId, p_network_id: networkId, p_code: String(payload.code ?? '').slice(0, 40),
        });
        if (error) throw error;
        return memberId ? jsonResponse({ member_id: memberId }) : jsonResponse({ error: 'This code is wrong, already used or expired' }, 400);
      }
      if (action === 'connect') {
        const { data, error } = await supabase.rpc('redeem_connection', {
          p_service_id: serviceId, p_network_id: networkId, p_code: String(payload.code ?? '').slice(0, 100),
          p_account: String(payload.account_id ?? '').slice(0, 200), p_account_name: String(payload.account_name ?? '').slice(0, 200),
          p_player: payload.player_id ? String(payload.player_id).slice(0, 200) : null, p_platform: payload.gaming_platform ? String(payload.gaming_platform).slice(0, 40) : null,
        });
        if (error) throw error;
        if (!data) return jsonResponse({ error: 'This code is wrong, already used or expired' }, 400);
        const app = (Deno.env.get('APP_URL') || 'https://app.netreward.online').replace(/\/$/, '');
        // The phone app opened this page, so the way back leads into the app.
        const finish = data.in_app ? `netreward://connect?done=${data.token}` : `${app}/connect/done#${data.token}`;
        return jsonResponse({ members: data.members, finish_url: finish });
      }
      if (action === 'member') {
        const member = await findMember(payload.member_id);
        return jsonResponse({ connected: !!member, joined: !!member && (await campaignsOf(member.user_id)).length > 0 });
      }
      if (!serviceId) return jsonResponse({ error: 'Networks report from their own server only' }, 403);
      const { data: key } = await supabase.from('provider_keys').select('signing_secret, browser_enabled').eq('service_id', serviceId).maybeSingle();
      if (!key?.browser_enabled || !key.signing_secret) return jsonResponse({ error: 'Browser reporting is turned off for this service' }, 403);
      const member = await findMember(payload.member_id);
      if (!member) return jsonResponse({ error: 'Unknown member', code: 'unknown_member' }, 404);
      const expires = Math.floor(Date.now() / 1000) + PASS_LIFETIME_SECONDS;
      return jsonResponse({ pass: await makePass(key.signing_secret, serviceId, member.id, expires), expires_at: new Date(expires * 1000).toISOString() });
    }

    const events = payload.events;
    if (!Array.isArray(events) || events.length === 0) {
      return jsonResponse({ error: 'Payload must contain a non-empty "events" array' }, 400);
    }
    if (events.length > MAX_BATCH_SIZE) {
      return jsonResponse({ error: `Batch too large. Max ${MAX_BATCH_SIZE} events per request.` }, 400);
    }
    // Everything a partner reports is for a linked member. Our own signed proxy also carries the user's sign-in.
    const partnerReport = pass !== null || (!jwtUserId && !!(spApiKey || ispApiKey));

    let storeId: string | null = null;
    if (storeApiKey && !partnerReport) {
       const { data: storeKeyInfo } = await supabase
         .from('store_api_keys')
         .select('store_id, status')
         .eq('sdk_key', storeApiKey)
         .maybeSingle();
         
       if (storeKeyInfo && storeKeyInfo.status === 'active') {
          storeId = storeKeyInfo.store_id;
       }
    }

    // Dynamic Campaign Lookup if no campaign_id is provided in the events
    let autoCampaignId: string | null = null;
    if (serviceId) {
      const { data: camp } = await supabase
        .from('campaigns')
        .select('id')
        .eq('service_id', serviceId)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (camp) autoCampaignId = camp.id;
    } else if (networkId) {
      const { data: camp } = await supabase
        .from('campaigns')
        .select('id')
        .eq('network_id', networkId)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (camp) autoCampaignId = camp.id;
    } else if (jwtUserId) {
      // If authenticating via JWT (Chrome Extension), fallback to user's most recent active campaign
      const { data: enrollment } = await supabase
        .from('user_campaigns')
        .select('campaign_id')
        .eq('user_id', jwtUserId)
        .eq('status', 'active')
        .order('enrolled_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (enrollment) autoCampaignId = enrollment.campaign_id;
    }

    /** The signed-in person's own device: by id, by fingerprint, their latest one, or a new one. */
    async function resolveOwnDevice(rawDeviceId: string, userId: string): Promise<string | null> {
      const { data: owned } = await supabase
        .from('devices')
        .select('id, fingerprint, status')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      const known = owned?.find((d: any) => d.id === rawDeviceId) ?? owned?.find((d: any) => d.fingerprint === rawDeviceId);
      if (known) return known.id;

      const latest = owned?.find((d: any) => d.status === 'active' && !d.fingerprint?.startsWith('member:'));
      if (latest) {
        // Keep an existing fingerprint: replacing it would make the app that linked the device forget it.
        if (!latest.fingerprint) await supabase.from('devices').update({ fingerprint: rawDeviceId }).eq('id', latest.id);
        return latest.id;
      }
      const { data: created } = await supabase.from('devices').insert({
        user_id: userId, device_name: 'Web Browser', device_type: 'other', os: 'Web',
        fingerprint: rawDeviceId, status: 'active', signal_strength: 100,
      }).select('id').single();
      return created?.id ?? null;
    }

    // Which campaigns this caller may report for: a provider, its own; a signed-in person, those they joined.
    const campaignAllowed = new Map<string, Promise<boolean>>();
    function mayReport(campaignId: string): Promise<boolean> {
      let check = campaignAllowed.get(campaignId);
      if (!check) {
        check = (async () => {
          if (spApiKey || ispApiKey) {
            const { data: camp } = await supabase.from('campaigns').select('sp_id, isp_id').eq('id', campaignId).maybeSingle();
            const own = camp && ((providerSpId && camp.sp_id === providerSpId) || (providerIspId && camp.isp_id === providerIspId));
            if (!own) return false;
          }
          if (jwtUserId) {
            const { data: joined } = await supabase.from('user_campaigns').select('id')
              .eq('user_id', jwtUserId).eq('campaign_id', campaignId).maybeSingle();
            if (!joined) return false;
          }
          return true;
        })();
        campaignAllowed.set(campaignId, check);
      }
      return check;
    }

    /** Game platforms this member added. Without it the campaign pays nothing, so the report is refused and can be sent again later. */
    const memberPlatforms = new Map<string, Promise<string[]>>();
    function platformsOf(userId: string) {
      let found = memberPlatforms.get(userId);
      if (!found) {
        found = (async () => {
          const { data, error } = await supabase.from('gaming_accounts').select('platform').eq('user_id', userId);
          if (error) throw new Error('Platform lookup failed: ' + error.message);
          return (data ?? []).map((a: any) => a.platform);
        })();
        memberPlatforms.set(userId, found);
      }
      return found;
    }

    /** Resolves active ISP campaign user is enrolled in based on device's isp_name */
    async function resolveIspCampaignId(userId: string, ispName: string): Promise<string | null> {
      try {
        if (!ispName) return null;

        // Find the network by name matching the device's isp_name
        const { data: networkObj } = await supabase
          .from('networks')
          .select('id')
          .ilike('name', ispName)
          .eq('verified', true)
          .maybeSingle();

        if (!networkObj) return null;

        // Find the active campaign for this network
        const { data: networkCamp } = await supabase
          .from('campaigns')
          .select('id')
          .eq('network_id', networkObj.id)
          .eq('status', 'active')
          .maybeSingle();

        if (!networkCamp) return null;

        // Check if the user is enrolled in this campaign
        const { data: enrollmentObj } = await supabase
          .from('user_campaigns')
          .select('id')
          .eq('user_id', userId)
          .eq('campaign_id', networkCamp.id)
          .maybeSingle();

        if (enrollmentObj) {
          return networkCamp.id;
        }
      } catch (err) {
        console.error('Failed to resolve ISP campaign ID:', err);
      }
      return null;
    }

    // ── 4. Fetch Global Config & Process batch ─────────────────
    let bandwidthLimits: Record<string, number> = {
      default: 100, cloud: 50, streaming: 10, social: 8, ai: 5, browsing: 4, gaming: 0.25
    };
    try {
      const { data: limitsData } = await supabase.from('kv_settings').select('value').eq('key', 'category_bandwidth_limits').maybeSingle();
      if (limitsData?.value) {
        const parsed = typeof limitsData.value === 'string' ? JSON.parse(limitsData.value) : limitsData.value;
        bandwidthLimits = { ...bandwidthLimits, ...parsed };
      }
    } catch (e) {
      console.error('Failed to fetch category limits, using defaults', e);
    }

    /** The entry of the device a partner reports, its network, and the ISP campaign the user joined there. Asked once for each device in a request. */
    const placed = new Map<string, Promise<any>>();
    function placeReport(memberId: string, device: any) {
      const known = pass ? { ...deviceOfBrowser(req.headers.get('user-agent') ?? ''), id: device?.id, virtual: device?.virtual === true, why: 'Automated browser' }
        : { id: device?.id, type: device?.type, os: device?.os, name: device?.name, virtual: device?.virtual === true, why: 'Reported as virtual by the partner' };
      const ip = pass ? seenIp : typeof device?.ip === 'string' ? device.ip.slice(0, 60) : null;
      const key = JSON.stringify([memberId, known, ip]);
      let found = placed.get(key);
      if (!found) {
        found = (async () => {
          const { data, error } = await supabase.rpc('place_report', { p_link: memberId, p_device: JSON.parse(JSON.stringify(known)), p_ip: ip, p_direct: !!pass });
          if (error) throw new Error('Device lookup failed: ' + error.message);
          return data;
        })();
        placed.set(key, found);
      }
      return found;
    }
    /** The network a signed-in person's own device is on, from the address we see. */
    const seenDevices = new Map<string, Promise<string | null>>();
    function sawDevice(deviceId: string) {
      let found = seenDevices.get(deviceId);
      if (!found) seenDevices.set(deviceId, found = Promise.resolve(supabase.rpc('saw_device', { p_device: deviceId, p_ip: seenIp })).then(({ data }) => data ?? null));
      return found;
    }

    const results: Array<Record<string, unknown>> = [];
    let successCount = 0;
    let errorCount = 0;

    // Caching resolved campaign categories to minimize DB queries in batch
    const categoryCache: Record<string, string> = {};

    // First pass: extract all events and filter invalid ones
    const validEvents: any[] = [];
    for (const event of events) {
      const {
        device_id: rawDeviceId,
        campaign_id,
        session_id,
        bytes_up = 0,
        bytes_down = 0,
        duration_seconds = 60,
        session_start,
        session_end,
        gaming_platform = null,
        member_id = null,
        platform_user_id = null,
        platform = null,
        activity: givenActivity = null,
        player_id = null,
        category = null,
      } = (event ?? {}) as Record<string, any>;
      const activity = ACTIVITIES.includes(givenActivity) ? givenActivity : 'session';

      if (partnerReport) {
        const problem = checkPartnerEvent(event);
        const member = problem ? null : await findMember(pass ? pass.memberId : member_id);
        const joined = member ? await campaignsOf(member.user_id) : [];
        const campaign = campaign_id ? joined.find((c) => c.id === campaign_id) : joined[0];
        const isGame = [campaign?.service, campaign?.store_service].some((s: any) => s?.category?.toLowerCase() === 'gaming');
        const platforms = campaign && isGame ? await platformsOf(member.user_id) : null;
        const missingPlatform = platforms && (gaming_platform ? !platforms.includes(gaming_platform) : !platforms.length);
        const refused = problem ? { code: 'invalid_event', message: problem }
          : !member?.device_id ? { code: 'unknown_member', message: 'No NetReward user is linked with this member_id. Ask them for a new code.' }
          : !campaign ? { code: 'not_joined', message: 'This user has not joined an active campaign of yours.' }
          : missingPlatform ? { code: 'platform_not_added', message: `This user has not added their ${gaming_platform ?? 'gaming'} username in NetReward. Send this again after they do.` } : null;
        const place = refused ? null : await placeReport(member.id, pass ? payload.device : (event as any).device);
        if (place?.problem) {
          results.push({ session_id, status: 'error', code: place.problem, message: place.problem === 'device_removed'
            ? 'The user removed this device in NetReward. It counts again after they connect once more.' : 'No NetReward user is linked with this member_id.' });
          errorCount++;
          continue;
        }
        if (refused) {
          results.push({ session_id: (event as any)?.session_id ?? 'unknown', status: 'error', ...refused });
          errorCount++;
          continue;
        }
        validEvents.push({
          // The member ID in front keeps one partner's session IDs from clashing with another's.
          rawDeviceId: place.device_id, networkId: place.network_id, ispCampaignId: place.isp_campaign_id, reportedSessionId: session_id, session_id: `${member.id}:${session_id}`, memberId: member.id,
          finalCampaignId: campaign!.id, bytes_up, bytes_down, duration_seconds, session_start, session_end, gaming_platform, platform_user_id: null, platform: null, activity, player_id, category,
        });
        continue;
      }

      const finalCampaignId = campaign_id || autoCampaignId;

      if ((!rawDeviceId && !platform_user_id) || !finalCampaignId || !session_id) {
        results.push({
          session_id: session_id || 'unknown',
          status: 'error',
          message: 'Missing required fields: device_id OR platform_user_id, campaign_id (or no active campaign found), session_id',
        });
        errorCount++;
        continue;
      }
      
      validEvents.push({
        rawDeviceId, finalCampaignId, session_id, bytes_up, bytes_down, duration_seconds, session_start, session_end, gaming_platform, platform_user_id, platform, activity, player_id: null, category: null,
      });
    }

    // Process valid events
    const anomalyInserts: any[] = [];
    const batchRpcPayloads: any[] = [];
    const parallelIspPayloads: any[] = [];

    // Since resolveDeviceId has complex fallback logic, we can still use it.
    // Deno runs this very fast concurrently.
    const resolvedEvents = await Promise.all(validEvents.map(async (ve) => {
      let device_id: string | null = partnerReport ? ve.rawDeviceId : null;

      if (!partnerReport && !(await mayReport(String(ve.finalCampaignId)))) {
        return { error: 'You cannot report usage for this campaign', ve };
      }

      if (ve.platform_user_id && ve.platform) {
        // Try to resolve Platform User ID
        const { data: puidResult } = await supabase.rpc('resolve_platform_user', {
           p_platform: ve.platform as string,
           p_platform_user_id: ve.platform_user_id as string
        });
        
        // A username proves nothing about who owns it, so only the signed-in person's own account counts.
        if (puidResult !== jwtUserId) {
           return { error: 'This platform account is not linked to you', ve };
        }
        if (puidResult) {
           // User found! We need to ensure they have a virtual device
           const { data: vDev } = await supabase.from('devices')
             .select('id')
             .eq('user_id', puidResult)
             .eq('device_type', 'console')
             .ilike('device_name', `Platform: ${ve.platform}`)
             .limit(1)
             .maybeSingle();
             
           if (vDev) {
              device_id = vDev.id;
           } else {
              // Create virtual device on the fly
              const { data: newVDev } = await supabase.from('devices').insert({
                 user_id: puidResult,
                 device_name: `Platform: ${ve.platform}`,
                 device_type: 'console',
                 os: ve.platform as string,
                 status: 'active'
              }).select('id').single();
              if (newVDev) device_id = newVDev.id;
           }
        }
      }

      if (!device_id && ve.rawDeviceId && jwtUserId) {
         device_id = await resolveOwnDevice(ve.rawDeviceId as string, jwtUserId);
      }

      if (!device_id) {
        return { error: 'Device not found', ve };
      }

      // Fetch device user_id and isp_name
      let deviceUserId: string | null = null;
      let deviceIspName: string | null = null;
      try {
        const { data: devObj } = await supabase.from('devices').select('user_id, isp_name').eq('id', device_id).maybeSingle();
        if (devObj) {
          deviceUserId = devObj.user_id;
          deviceIspName = devObj.isp_name;
        }
        if (!partnerReport) ve.networkId = await sawDevice(device_id);
      } catch (e) {
        console.error('Error fetching device user/isp info:', e);
      }

      let category = categoryCache[ve.finalCampaignId as string];
      if (!category) {
        category = await getCampaignCategory(supabase, ve.finalCampaignId as string);
        categoryCache[ve.finalCampaignId as string] = category;
      }

      const validation = validateTelemetry(
        category, Number(ve.bytes_up), Number(ve.bytes_down), Number(ve.duration_seconds), bandwidthLimits, ve.activity
      );

      if (partnerReport && validation.isAnomaly && validation.flagType === 'IMPOSSIBLE_SPEED') {
        return { error: 'Refused: ' + validation.details, ve };
      }
      if (pass) {
        const { data: allowed, error } = await supabase.rpc('reserve_browser_usage', {
          p_link_id: pass.memberId, p_session_id: ve.session_id, p_bytes: Number(ve.bytes_up) + Number(ve.bytes_down),
        });
        if (error) throw error;
        if (!allowed) return { error: 'The daily limit for browser reports is reached', ve };
      }

      return {
        device_id, deviceUserId, deviceIspName, category, validation, ve
      };
    }));

    for (const res of resolvedEvents) {
      if (res.error) {
        results.push({ session_id: res.ve.reportedSessionId ?? res.ve.session_id, status: 'error', message: res.error as string });
        errorCount++;
        continue;
      }

      const { device_id, deviceUserId, deviceIspName, category, validation, ve } = res;

      if (validation.isAnomaly) {
        try {
          const { data: userData } = await supabase.from('devices').select('users(email)').eq('id', device_id).maybeSingle();
          const userEmail = (userData?.users as any)?.email || 'unknown@netreward.online';
          anomalyInserts.push({
            session_id: ve.session_id as string,
            user_email: userEmail,
            flag_type: validation.flagType,
            details: `[Category: ${category.toUpperCase()}] ${validation.details}`,
            status: 'open'
          });
        } catch (e) {}
      }

      batchRpcPayloads.push({
        req_device_fingerprint: ve.rawDeviceId,
        req_campaign_id: ve.finalCampaignId,
        device_id,
        campaign_id: ve.finalCampaignId,
        session_id: ve.session_id,
        bytes_up: Number(ve.bytes_up),
        bytes_down: Number(ve.bytes_down),
        duration_seconds: Number(ve.duration_seconds),
        session_start: (ve.session_start as string) || new Date(Date.now() - Number(ve.duration_seconds) * 1000).toISOString(),
        session_end: (ve.session_end as string) || new Date().toISOString(),
        gaming_platform: ve.gaming_platform as string | null,
        store_id: storeId,
        activity: ve.activity,
        player_id: ve.player_id,
        category: ve.category,
        via_network: ve.networkId ?? null,
      });

      // The user also joined a campaign of the network they are on. place_report() names it only when NetReward saw this user on that
      // network itself, so a partner can't spend an ISP's budget on its word alone. The ISP's own reports of the same data don't count twice.
      if (partnerReport && ve.ispCampaignId && ['session', 'cloud_play'].includes(ve.activity)) {
        parallelIspPayloads.push({
          ...batchRpcPayloads[batchRpcPayloads.length - 1], req_campaign_id: ve.ispCampaignId, campaign_id: ve.ispCampaignId, session_id: `via:${ve.session_id}`,
          gaming_platform: null, player_id: null, category: null, via_service: serviceId,
        });
      }
      // The phone app reports Wi-Fi and mobile data apart, each already for the right provider.
      if (!partnerReport && !String(ve.session_id).startsWith('ph-') && deviceUserId && deviceIspName) {
        const ispCampaignId = await resolveIspCampaignId(deviceUserId, deviceIspName);
        if (ispCampaignId && ispCampaignId !== ve.finalCampaignId) {
          parallelIspPayloads.push({
            req_device_fingerprint: ve.rawDeviceId,
            req_campaign_id: ispCampaignId,
            device_id,
            campaign_id: ispCampaignId,
            session_id: `${ve.session_id}_isp`,
            bytes_up: Number(ve.bytes_up),
            bytes_down: Number(ve.bytes_down),
            duration_seconds: Number(ve.duration_seconds),
            session_start: (ve.session_start as string) || new Date(Date.now() - Number(ve.duration_seconds) * 1000).toISOString(),
            session_end: (ve.session_end as string) || new Date().toISOString(),
            gaming_platform: null,
            activity: ve.activity,
            via_network: ve.networkId ?? null,
          });
        }
      }
    }

    if (anomalyInserts.length > 0) {
      await supabase.from('tracking_anomalies').insert(anomalyInserts);
    }

    const allRpcPayloads = [...batchRpcPayloads, ...parallelIspPayloads];
    // Partners see the session IDs they sent, not our internal ones.
    const reportedIds = new Map<string, string>(validEvents.filter((v) => v.reportedSessionId).map((v) => [v.session_id, v.reportedSessionId]));
    const trackingSessionInserts: any[] = [];

    if (allRpcPayloads.length > 0) {
      // Execute the massive batch in a single database RPC call!
      const { data: batchResults, error: batchError } = await supabase.rpc('process_tracking_batch', {
        p_events: allRpcPayloads
      });

      if (batchError) {
        console.error('[Batch RPC Error]', batchError);
        throw batchError;
      }

      const rpcArray = (batchResults as Record<string, unknown>[]) || [];
      
      // We need to bulk resolve user emails and campaign names for tracking_sessions
      const uniqueDeviceIds = [...new Set(allRpcPayloads.map(p => p.device_id))];
      const uniqueCampaignIds = [...new Set(allRpcPayloads.map(p => p.campaign_id))];
      
      const { data: devicesInfo } = await supabase.from('devices').select('id, users(email)').in('id', uniqueDeviceIds);
      const deviceEmailMap = new Map((devicesInfo || []).map(d => [d.id, (d.users as any)?.email]));
      
      const { data: campaignsInfo } = await supabase.from('campaigns').select('id, title, sp:sp_profiles(users(email)), isp:isp_profiles(users(email))').in('id', uniqueCampaignIds);
      const campInfoMap = new Map((campaignsInfo || []).map(c => [c.id, c]));

      // Map results
      for (let i = 0; i < allRpcPayloads.length; i++) {
        const payload = allRpcPayloads[i];
        const rpcData = rpcArray[i]; // Maintains order matching payload via PLPGSQL loop mapping if we matched them, but wait, process_tracking_batch iterates over p_events so the output array exactly matches the input array order!

        if (!rpcData) continue;
        
        const isParallelIsp = i >= batchRpcPayloads.length;

        if (rpcData.status === 'error') {
          if (!isParallelIsp) {
            results.push({ session_id: reportedIds.get(payload.session_id) ?? payload.session_id, status: 'error', message: rpcData.message });
            errorCount++;
          }
          continue;
        }

        if (!isParallelIsp) {
          results.push(reportedIds.has(payload.session_id)
            ? { session_id: reportedIds.get(payload.session_id), status: rpcData.status, message: rpcData.message, activity: rpcData.activity, data_gb: (payload.bytes_up + payload.bytes_down) / 1e9, paid_gb: Number(rpcData.paid_bytes ?? 0) / 1e9, limit: rpcData.limit_reason ?? null }
            : rpcData);
          successCount++;
        }

        const userEmail = deviceEmailMap.get(payload.device_id) || 'unknown';
        const campInfo = campInfoMap.get(payload.campaign_id);
        const campaignName = campInfo?.title || String(payload.campaign_id);
        
        let spEmail = '';
        if (!isParallelIsp) {
          const spArr = campInfo?.sp;
          spEmail = spArr ? (Array.isArray(spArr) ? (spArr[0]?.users as any)?.email : (spArr as any)?.users?.email) || '' : '';
        }

        const nrtAwarded = rpcData.status === 'success' ? Number((rpcData.splits as any)?.user ?? 0) : 0;
        const rpcGamingPlatform = rpcData.gaming_platform as string | null || payload.gaming_platform as string | null;
        const rpcGamingUsername = rpcData.gaming_username as string | null;

        let sessionSource = isParallelIsp ? 'isp_sdk' : (providerType === 'isp' ? 'isp_sdk' : pass ? 'browser' : providerType ? 'sdk' : 'extension');
        if (!isParallelIsp && rpcGamingPlatform) sessionSource = `gaming_${rpcGamingPlatform}`;

        const rpcStatus = rpcData.status as string;
        const tsStatus =
          rpcStatus === 'success' ? 'verified' :
          rpcStatus === 'recorded' ? 'verified' :
          rpcStatus === 'duplicate' ? 'duplicate' :
          rpcStatus === 'pending_gaming_account' ? 'pending' :
          rpcStatus === 'skipped' ? 'skipped' : 'error';

        const rejectReason =
          rpcStatus === 'pending_gaming_account'
            ? 'Gaming account not linked — rewards withheld until account is linked'
            : rpcStatus !== 'success' && rpcStatus !== 'recorded'
              ? String(rpcData.message ?? '')
              : '';

        // Validation score approximation from earlier
        const isAnomaly = anomalyInserts.some(a => a.session_id === payload.session_id);

        trackingSessionInserts.push({
          session_id: payload.session_id,
          user_email: userEmail,
          campaign_name: campaignName,
          sp_email: spEmail,
          source: sessionSource,
          device_ip: rpcGamingUsername ? `[gaming:${rpcGamingUsername}]` : '',
          data_rx_bytes: payload.bytes_down,
          data_tx_bytes: payload.bytes_up,
          duration_seconds: payload.duration_seconds,
          nrt_awarded: nrtAwarded,
          validation_score: isAnomaly ? 0.5 : 1.0,
          status: tsStatus,
          reject_reason: rejectReason,
          service_id: rpcData.service_id || null,
          network_id: rpcData.network_id || (isParallelIsp ? payload.campaign_id : null), // For parallel ISP we default to campaign_id if null
          category: rpcData.category || (isParallelIsp ? 'broadband' : null),
          gaming_account_id: rpcData.gaming_account_id || null,
          activity: rpcData.activity ?? null,
          paid_bytes: rpcData.paid_bytes ?? null,
          limit_reason: rpcData.limit_reason ?? null,
        });
      }

      if (trackingSessionInserts.length > 0) {
        try {
          // Bulk insert the logs!
          await supabase.from('tracking_sessions').insert(trackingSessionInserts);
        } catch (tsErr) {
          console.error('[tracking_sessions bulk insert failed]', tsErr);
          reportFault('tracking', `Usage reports were not saved: ${tsErr.message}`);
        }
      }
    }

    // ── 5. Return response ─────────────────────────────────────
    return jsonResponse({
      success: true,
      provider_type: providerType,
      total: events.length,
      processed: successCount,
      errors: errorCount,
      results,
    });

  } catch (error) {
    console.error('Tracking API error:', error);
    return jsonResponse({ error: (error as Error).message || 'Internal server error' }, 500);
  }
});
