import { supabase } from '@/lib/supabase';
import type { ProviderKeyKind } from '@/lib/providerKeys';

export interface ReportingSettings {
  has_secret: boolean;
  secret_created_at: string | null;
  browser_enabled: boolean;
  browser_daily_mb: number;
  members: number;
}

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const getReportingSettings = (kind: ProviderKeyKind, id: string) =>
  call<ReportingSettings>('get_reporting_settings', { p_kind: kind, p_id: id });
/** The secret is returned once and can't be read again. */
export const createSigningSecret = (kind: ProviderKeyKind, id: string) =>
  call<string>('create_signing_secret', { p_kind: kind, p_id: id });
export const setBrowserReporting = (serviceId: string, enabled: boolean, dailyMb: number) =>
  call<void>('set_browser_reporting', { p_service_id: serviceId, p_enabled: enabled, p_daily_mb: dailyMb });

export interface LinkableCampaign { campaign_id: string; partner_name: string; link_id: string | null }
/** Joined campaigns whose partner accepts a code. */
export const getLinkableCampaigns = async () => (await call<LinkableCampaign[] | null>('get_linkable_campaigns')) ?? [];
export const createLinkCode = (campaignId: string) =>
  call<{ code: string; partner_name: string; expires_at: string }>('create_link_code', { p_campaign_id: campaignId });
export const disconnectPartner = (linkId: string) => call<void>('disconnect_partner', { p_link_id: linkId });

/** Shown on the documentation pages. Tested as written. */
export const partnerDocs = (key: string, isp: boolean, endpoint: string) => ({
  server: `// Runs on YOUR SERVER (Node 18+). Keep NRT_SIGNING_SECRET out of web pages and apps.
import { createHmac } from 'node:crypto';

const URL = '${endpoint}';

export async function netreward(path, data) {
  const body = JSON.stringify(data);
  const time = String(Math.floor(Date.now() / 1000));
  const res = await fetch(URL + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      '${isp ? 'x-isp-api-key' : 'x-sp-api-key'}': '${key}',
      'x-nrt-timestamp': time,
      'x-hmac-sig': createHmac('sha256', process.env.NRT_SIGNING_SECRET)
        .update(time + '.' + body).digest('hex'),
    },
    body,
  });
  return res.json();
}`,
  link: `// The user typed the code from their NetReward app into your site.
const { member_id, error } = await netreward('/link', { code: 'AB12C-D34EF' });
// Save member_id with the user's account on your side.`,
  report: `const reply = await netreward('', {
  events: [{
    member_id,                     // from the link step
    session_id: 'play-88231',      // your own ID; the same one is never paid twice
    bytes_up: 1200000,
    bytes_down: 52428800,
    duration_seconds: 600,
    activity: 'session',           // session or cloud_play earn. download, upload and sync
                                   // (installs, updates, backups) are recorded but don't
    // gaming_platform: 'steam',   // games only: steam, playstation, xbox,
    //                             // nintendo_switch, oculus_vr, android, ios, web.
    //                             // The player must have added that platform in NetReward.
    // player_id: 'xKiller99',     // games: who played. Must be the ID they added in NetReward.
    // category: 'Gaming',         // stores only: the kind of app this was
  }],                              // up to 100 events in one request
});
// reply.results[0].status: success, recorded, duplicate or error`,
  pass: `// Your server: an address that only signed-in users of your site can open.
app.get('/netreward-pass', requireLogin, async (req, res) => {
  res.json(await netreward('/pass', { member_id: req.user.netrewardMemberId }));
});

<!-- Your web page -->
<script src="https://cdn.netreward.online/tracker.js"
        data-pass-url="/netreward-pass"
        data-category="streaming" defer></script>`,
});
