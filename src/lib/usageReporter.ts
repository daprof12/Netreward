import { supabase } from '@/lib/supabase';
import { detectedProvider } from '@/hooks/useDeviceManager';

/*
 * Reports how much internet this computer used, for the internet provider's campaign the person joined. Only totals: never which
 * websites or apps. The database pays the same use once, also when the browser extension or the provider reports it too (script 32).
 */
const SEND_EVERY_MS = 60_000;
const LOOK_AGAIN_MS = 5 * 60_000;
const MAX_WAITING = 100; // the server accepts at most 100 reports at a time

let person = '';
let campaign: string | null = null;
let lookedAt = 0;
let up = 0, down = 0, since = 0;
let busy = false;

const queueKey = () => `nrt_usage_${person}`;
function waiting(): object[] {
  try { return JSON.parse(localStorage.getItem(queueKey()) || '[]'); } catch { return []; }
}

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** The joined provider campaign: the one of the provider this computer is connected to, otherwise the one joined last. */
async function findCampaign() {
  if (Date.now() - lookedAt < LOOK_AGAIN_MS) return;
  const { data, error } = await supabase.from('user_campaigns')
    .select('campaign:campaigns!inner(id, network:networks!inner(name))')
    .eq('user_id', person).eq('campaign.status', 'active').order('enrolled_at', { ascending: false });
  if (error) return; // keep the last answer while offline
  lookedAt = Date.now();
  const joined = (data ?? []).map((r: any) => ({ id: r.campaign.id as string, name: plain(r.campaign.network.name ?? '') }));
  const provider = plain(detectedProvider());
  campaign = (joined.find((c) => c.name && provider.includes(c.name)) ?? joined[0])?.id ?? null;
}

/** Forget what was counted so far, for example after pausing or when someone else signs in. */
export function resetUsage(userId = '') {
  if (userId !== person) { campaign = null; lookedAt = 0; }
  person = userId;
  up = down = 0;
  since = Date.now();
}

/** Called every few seconds with what the network card counted since the last call. */
export async function addUsage(sent: number, received: number) {
  if (!person) return;
  up += sent;
  down += received;
  if (busy || Date.now() - since < SEND_EVERY_MS) return;
  busy = true;
  const who = person;
  try {
    await findCampaign();
    if (who !== person) return;
    const start = since, end = Date.now();
    const queue = waiting();
    if (campaign && up + down > 0) {
      queue.push({
        device_id: localStorage.getItem('nrt_device_fingerprint') || 'desktop',
        campaign_id: campaign,
        session_id: `pc-${crypto.randomUUID()}`,
        activity: 'session',
        bytes_up: Math.round(up),
        bytes_down: Math.round(down),
        duration_seconds: Math.max(1, Math.round((end - start) / 1000)),
        session_start: new Date(start).toISOString(),
        session_end: new Date(end).toISOString(),
      });
    }
    up = down = 0;
    since = end;
    const batch = queue.slice(-MAX_WAITING);
    if (!batch.length) return;
    localStorage.setItem(queueKey(), JSON.stringify(batch)); // kept until the server has them, also when the app closes
    const { error } = await supabase.functions.invoke('tracking', { body: { events: batch } });
    if (!error) localStorage.removeItem(`nrt_usage_${who}`);
  } catch {
    // offline: the reports wait for the next try
  } finally {
    busy = false;
  }
}
