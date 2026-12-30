import { inPhoneApp } from './platform';
import { supabase } from '@/lib/supabase';
import type { ProviderKeyKind } from '@/lib/providerKeys';

export interface ReportingSettings {
  has_secret: boolean;
  secret_created_at: string | null;
  browser_enabled: boolean;
  browser_daily_mb: number;
  members: number;
  /** Where the Authenticate button sends the user. */
  connect_url: string | null;
  /** Networks: also reward use that partner services report. */
  accept_partner_use: boolean;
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

export const setConnectUrl = (kind: ProviderKeyKind, id: string, url: string) =>
  call<void>('set_connect_url', { p_kind: kind, p_id: id, p_url: url });
export const setPartnerUse = (networkId: string, enabled: boolean) =>
  call<void>('set_partner_use', { p_network_id: networkId, p_enabled: enabled });

export interface ConnectionInfo { name: string; logo_url: string | null; connects: string[]; host: string | null; account_name: string | null; connected: boolean }
/** player: the ID a game gave. taken: another NetReward account already plays with it. */
export interface FinishedConnection { connects: string[]; account_name: string | null; from_partner: boolean; back: string | null; player?: { id: string; platform: string; state: 'linked' | 'taken' } | null }
export interface PartnerAccount {
  partner_kind: 'service' | 'network'; partner_id: string; name: string; logo_url: string | null; connects: string[]; category: string | null;
  one_tap: boolean; link_ids: string[]; account_name: string | null; player_id: string | null; connected: boolean;
}
/** Every partner this person can sign in to with one tap, and everything they are connected to. */
export const getPartnerAccounts = async () => (await call<PartnerAccount[]>('my_partner_accounts', {})) ?? [];
export const getConnectionInfo = (kind: string, id: string) => call<ConnectionInfo | null>('connection_info', { p_kind: kind, p_id: id });
/** Returns the partner's address, with a code that works once. In the phone app the partner sends the person back to netreward://connect. */
export const startConnection = (kind: string, id: string, fromPartner = false) =>
  call<string>('start_connection', { p_kind: kind, p_id: id, p_in_app: inPhoneApp, p_from_partner: fromPartner });
export const finishConnection = (token: string) => call<FinishedConnection>('finish_connection', { p_token: token });

export interface MyShares {
  waiting: number; paid: number;
  rows: { kind: 'sp' | 'isp' | 'store'; campaign: string; partner: string | null; own: boolean; earned: number; waiting: number; people: number }[];
}
export const getMyShares = () => call<MyShares>('my_shares');
export const collectMyShares = () => call<number>('collect_my_shares');

export interface LinkableCampaign {
  campaign_id: string; partner_name: string; link_id: string | null;
  partner_kind: 'service' | 'network'; partner_id: string; one_tap: boolean; account_name: string | null;
}
/** Joined campaigns whose partner can be connected. */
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
  connect: `// One tap. Set this page as your connect address. NetReward opens it with ?nrt_code=... after the user
// taps Authenticate. If they are not signed in to your site, sign them in first and keep the code.
app.get('/connect-netreward', requireLogin, async (req, res) => {
  if (!req.query.nrt_code) return res.redirect('/settings');   // back from NetReward, connected
  const { members, finish_url } = await netreward('/connect', {
    code: req.query.nrt_code,
    account_id: req.user.id,         // your own ID of the user. We only keep a hash of it
    account_name: req.user.name,     // shown to the user, so they see which account is connected
    // player_id: req.user.playerId, gaming_platform: 'web',   // games: adds their player ID, so nobody types it
  });
  if (!finish_url) return res.redirect('/settings?error=netreward');
  // One member for each of your services with this connect address: { member_id, service_id, name, category }
  await saveMembers(req.user.id, members);
  res.redirect(finish_url);          // always send the user on: NetReward finishes the connection there
});

// Your own "Connect NetReward" button only needs this link:
// https://app.netreward.online/connect/${isp ? 'network' : 'service'}/YOUR_${isp ? 'NETWORK' : 'SERVICE'}_ID?from=partner
// Ask at any time whether a member is connected:
const { connected, joined } = await netreward('/member', { member_id });`,
  link: `// For a TV or console without a browser: the user typed the code from their NetReward app into your site.
const { member_id, error } = await netreward('/link', { code: 'AB12C-D34EF' });
// Save member_id with the user's account on your side.`,
  report: `const reply = await netreward('', {
  events: [{
    member_id,                     // from the link step
    session_id: 'play-88231',      // your own ID; the same one is never paid twice
    bytes_up: 1200000,
    bytes_down: 52428800,
    duration_seconds: 600,
    device: {                      // which of the user's devices. Each one is listed in their NetReward app
      id: 'd-5512',                // your own ID of the device. We only keep a hash of it
      type: 'phone',               // phone, tablet, laptop, desktop, tv, console
      os: 'Android',
      ip: '102.89.23.4',           // the user's address: tells us which network they used
      // virtual: true,            // you know it is an emulator or automated: recorded, not paid
    },
    activity: 'session',           // session or cloud_play earn. download, upload and sync
                                   // (installs, updates, backups) are recorded but don't
    // gaming_platform: 'steam',   // games only: steam, playstation, xbox,
    //                             // nintendo_switch, oculus_vr, android, ios, web.
    //                             // The player must have added that platform in NetReward.
    // player_id: 'xKiller99',     // games: who played. Must be the ID they added in NetReward.
    //                             // The player counts, not the device: they can go on playing on any other.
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
