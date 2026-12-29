/** What the phone counted in about 15 minutes: w = Wi-Fi, c = mobile data, u = sent, d = received. */
export interface Sample { s: number; e: number; wu: number; wd: number; cu: number; cd: number }
export type Kind = 'w' | 'c';
export interface UsageReport { device_id: string; campaign_id: string; session_id: string; activity: 'session'; bytes_up: number; bytes_down: number; duration_seconds: number; session_start: string; session_end: string }

const HOUR = 3600_000;
const TOO_OLD = 6.5 * 24 * HOUR; // the server takes a week

/** One report per hour, for Wi-Fi and mobile data apart. The id depends only on phone and time, so a report that is sent twice pays once. */
export function makeReports(samples: Sample[], now: number, device: string, campaignFor: (kind: Kind) => string | null): UsageReport[] {
  const out: UsageReport[] = [];
  for (const kind of ['w', 'c'] as const) {
    const campaign = campaignFor(kind);
    if (!campaign) continue;
    let hour = -1, up = 0, down = 0, start = 0, end = 0;
    const close = () => {
      if (up + down > 0) out.push({ device_id: device, campaign_id: campaign, session_id: `ph-${device.slice(0, 8)}-${kind}-${start}`, activity: 'session', bytes_up: up, bytes_down: down,
        duration_seconds: Math.max(1, Math.round((end - start) / 1000)), session_start: new Date(start).toISOString(), session_end: new Date(end).toISOString() });
      up = down = 0;
    };
    for (const x of samples) {
      if (x.e < now - TOO_OLD || x.e > now + 60_000 || x.e <= x.s) continue;
      if (Math.floor(x.e / HOUR) !== hour) { close(); hour = Math.floor(x.e / HOUR); start = x.s; }
      up += kind === 'w' ? x.wu : x.cu; down += kind === 'w' ? x.wd : x.cd; end = x.e;
    }
    close();
  }
  return out;
}

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** The joined campaign of the provider this data went through, otherwise the one joined last. The same rule as the desktop app. */
export function pickCampaign(joined: { id: string; name: string }[], provider: string): string | null {
  const p = plain(provider);
  return (joined.find((c) => plain(c.name) && p.includes(plain(c.name))) ?? joined[0])?.id ?? null;
}
