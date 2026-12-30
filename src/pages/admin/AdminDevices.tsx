import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Ban, Check, Gamepad2, Laptop, Monitor, Smartphone, Tablet, Trash2, Tv, type LucideIcon } from 'lucide-react';
import { btn, Facts, List, Note, PageHead, Stats, Tabs, Tag, Two, Window, type Tone } from '@/components/admin/list';
import { count, countryOf, gigabytes, loadAll, sourceName, sum, useRows, words } from '@/lib/adminList';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import { message, nrt, ui, when } from '@/lib/treasury';
import DeviceRules from '@/components/admin/DeviceRules';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';

interface Used { user_email: string | null; user_country: string | null; campaigns: number; active_campaigns: number; last_campaign: string | null; duration_seconds: number; data_gb: number; nrt_earned: number }
interface Device extends Used { id: string; device_name: string | null; device_type: string | null; os: string | null; status: string; isp_name: string | null; created_at: string; updated_at: string | null; trust: string | null; trust_note: string | null; partner_name: string | null; seen_ip: string | null; network_name: string | null; decided: boolean }
interface Game extends Used { id: string; platform: string; platform_username: string; verified: boolean; linked_at: string }
interface Part { campaign: string; source: string; active: boolean; data_gb: number; nrt_earned: number; last_used: string }

const ICON: Record<string, LucideIcon> = { phone: Smartphone, tablet: Tablet, laptop: Laptop, console: Gamepad2, tv: Tv };
const TYPE: Record<string, string> = { phone: 'Phone', laptop: 'Laptop', tablet: 'Tablet', desktop: 'Computer', console: 'Game console', tv: 'TV', other: 'Other' };
const state = (d: Device): 'on' | 'idle' | 'off' => {
  const m = d.status === 'active' ? (Date.now() - +new Date(d.updated_at ?? d.created_at)) / 6e4 : 1e9;
  return m < 5 ? 'on' : m < 15 ? 'idle' : 'off';
};
const STATE: Record<string, [string, Tone]> = { on: ['Online', 'good'], idle: ['Quiet', 'warn'], off: ['Offline', 'plain'] };
const TRUST: Record<string, [string, Tone]> = { check: ['Look at it', 'warn'], virtual: ['Virtual', 'bad'], blocked: ['Blocked', 'bad'], ok: ['No problem', 'good'], none: ['Not checked', 'plain'] };
const time = (s: number) => { const m = Math.round(Number(s || 0) / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60).toLocaleString('en-US')} h ${m % 60} min`; };
const game = (p: string) => ({ playstation: 'PlayStation', xbox: 'Xbox', steam: 'Steam', oculus_vr: 'Oculus VR', nintendo_switch: 'Nintendo Switch', ios: 'iOS', web: 'Web game' } as Record<string, string>)[p] ?? words(p);
const Earned = ({ r }: { r: Used }) => <Two top={nrt(r.nrt_earned)} under={`${gigabytes(r.data_gb)} in ${time(r.duration_seconds)}`} />;
const Icon = ({ t }: { t: string | null }) => { const I = ICON[t ?? ''] ?? Monitor; return <span className="grid place-items-center w-10 h-10 rounded-xl bg-bg-secondary border border-glass-border text-text-secondary shrink-0"><I size={18} aria-hidden="true" /></span>; };

export default function AdminDevices() {
  usePageTitle('Admin — Devices');
  const { showToast } = useToastStore(), navigate = useNavigate(), [params, setParams] = useSearchParams(), tab = ['games', 'rules'].includes(params.get('tab') ?? '') ? params.get('tab')! : 'devices';
  const data = useRows(() => loadAll<Device>((a, b) => supabase.rpc('admin_devices', { p_limit: 5000 }).range(a, b)), ['devices']), games = useRows(() => loadAll<Game>((a, b) => supabase.rpc('admin_gaming_accounts', { p_limit: 5000 }).range(a, b)));
  const rows = data.rows ?? [], gr = games.rows ?? [], [picked, setPicked] = useState<Record<string, string>>({}), [openId, setOpenId] = useState<string | null>(null), [parts, setParts] = useState<Part[] | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const d = rows.find(r => r.id === openId) ?? null, g = gr.find(r => r.id === openId) ?? null, x = d ?? g, online = rows.filter(r => state(r) === 'on').length, used = rows.filter(r => Number(r.data_gb) > 0).length;

  const open = async (r: Device) => {
    setOpenId(r.id); setParts(null); setError('');
    const { data, error } = await supabase.rpc('admin_device_campaigns', { p_device_id: r.id });
    if (error) setError(error.message); else setParts(data ?? []);
  };
  const remove = async (r: Device) => {
    if (!(await confirmAction({ title: 'Remove this device?', message: 'It never reported any use, so nothing else is lost. The person can add it again.', details: [['Device', r.device_name ?? 'Unnamed'], ['Owner', r.user_email ?? 'Unknown']], confirmLabel: 'Remove device', danger: true }))) return;
    setBusy(true); setError('');
    try {
      const { data: gone, error } = await supabase.from('devices').delete().eq('id', r.id).select('id');
      if (error) throw error;
      if (!gone?.length) throw new Error('Nothing was changed. Refresh the page and try again.');
      setOpenId(null); showToast('Device removed.', 'success');
    } catch (e) { setError(message(e)); } finally { setBusy(false); void data.reload(); }
  };
  const decide = async (r: Device, to: 'ok' | 'virtual' | 'blocked') => {
    const [title, text, label] = { ok: ['This is a real device?', 'It earns again. Your decision stays, also when the automatic check says something else.', 'Real device'], virtual: ['This is a virtual device?', 'It earns what the rules under What they earn say for virtual devices.', 'Mark as virtual'], blocked: ['Block this device?', 'Nothing on it earns any more. The person sees that it is blocked.', 'Block device'] }[to];
    if (!(await confirmAction({ title, message: text, details: [['Device', r.device_name ?? 'Unnamed'], ['Owner', r.user_email ?? 'Unknown']], confirmLabel: label, danger: to !== 'ok' }))) return;
    setBusy(true); setError('');
    try {
      const { error } = await supabase.rpc('set_device_trust', { p_device_id: r.id, p_trust: to, p_note: null });
      if (error) throw error;
      showToast('Saved.', 'success');
    } catch (e) { setError(message(e)); } finally { setBusy(false); void data.reload(); }
  };
  const usage = (r: Used): [string, string | false][] => [['Data used', gigabytes(r.data_gb)], ['Time used', time(r.duration_seconds)], ['Earned', nrt(r.nrt_earned)], ['Campaigns', `${r.campaigns} (${r.active_campaigns} running)`], ['Last campaign', r.last_campaign ?? false]];

  return (
    <div className="space-y-5">
      <PageHead title="Devices" sub="Phones, computers and game accounts that report use, and what they earned." busy={data.busy || games.busy} reload={() => { void data.reload(); void games.reload(); }} />
      <Stats ready={!!data.rows && !!games.rows} items={[
        { label: 'Devices', value: rows.length.toLocaleString('en-US'), note: `${used} have reported use` }, { label: 'Online now', value: String(online), note: 'Heard from in the last 5 minutes', pick: () => { setParams({}); setPicked({ state: 'on' }); } },
        { label: 'To look at', value: String(rows.filter(r => r.trust === 'check').length), note: `${rows.filter(r => r.trust === 'virtual').length} virtual`, warn: rows.some(r => r.trust === 'check'), pick: () => { setParams({}); setPicked({ trust: 'check' }); } }, { label: 'Game accounts', value: String(gr.length), note: `${gr.filter(r => r.verified).length} confirmed`, pick: () => setParams({ tab: 'games' }) },
      ]} />
      <Tabs label="Devices" on={tab} pick={t => setParams(t === 'devices' ? {} : { tab: t })} items={[['devices', 'Devices'], ['games', 'Game accounts'], ['rules', 'What they earn']]} />
      {tab === 'rules' ? <DeviceRules /> : tab === 'devices' ? <List key="d" data={data} name="Devices" id={r => r.id} hint="Device, owner or provider" start={params.get('q') ?? ''} picked={picked} setPicked={setPicked} date={r => r.created_at} find={r => [r.device_name, r.user_email, r.isp_name, r.os]}
        filters={[{ key: 'state', label: 'State', of: state, names: s => STATE[s]?.[0] ?? s, order: Object.keys(STATE) }, { key: 'trust', label: 'Check', of: r => r.trust ?? 'none', names: t => TRUST[t]?.[0] ?? t, order: Object.keys(TRUST) }, { key: 'type', label: 'Type', of: r => r.device_type ?? 'other', names: t => TYPE[t] ?? words(t) }, { key: 'country', label: 'Country', of: r => countryOf(r.user_country) }]}
        total={r => `${count(r.length, 'device')}, ${gigabytes(sum(r, v => v.data_gb))} used, ${nrt(sum(r, v => v.nrt_earned))} earned`}
        columns={[
          { head: 'Device', sort: r => (r.device_name ?? '').toLowerCase(), cell: r => <span className="flex items-center gap-3"><Icon t={r.device_type} /><Two top={r.device_name || 'Unnamed device'} under={[TYPE[r.device_type ?? ''], r.partner_name ? `used with ${r.partner_name}` : r.isp_name].filter(Boolean).join(', ')} /></span> },
          { head: 'Check', sort: r => Object.keys(TRUST).indexOf(r.trust ?? 'none'), cell: r => <Tag tone={TRUST[r.trust ?? 'none'][1]}>{TRUST[r.trust ?? 'none'][0]}</Tag> },
          { head: 'State', phone: 'side', sort: state, cell: r => <Tag tone={STATE[state(r)][1]}>{STATE[state(r)][0]}</Tag> }, { head: 'Owner', sort: r => r.user_email ?? '', cell: r => <Two top={r.user_email ?? 'Unknown'} under={countryOf(r.user_country)} /> },
          { head: 'Earned', right: true, sort: r => Number(r.nrt_earned), cell: r => <Earned r={r} /> }, { head: 'Campaigns', right: true, sort: r => Number(r.campaigns), cell: r => r.campaigns }, { head: 'Added', sort: r => r.created_at, cell: r => <span className="whitespace-nowrap">{when(r.created_at)}</span> },
        ]}
        open={open} file={{ name: 'netreward-devices', head: ['Device', 'Type', 'System', 'Owner', 'Country', 'Provider', 'State', 'GB', 'Hours', 'NRT', 'Campaigns', 'Added'], row: r => [r.device_name, TYPE[r.device_type ?? ''], r.os, r.user_email, countryOf(r.user_country), r.isp_name, STATE[state(r)][0], Number(r.data_gb), Number(r.duration_seconds) / 3600, Number(r.nrt_earned), Number(r.campaigns), r.created_at] }}
        empty="Nobody has added a device yet." />
        : <List key="g" data={games} name="Game accounts" id={r => r.id} hint="Player name or owner" date={r => r.linked_at} find={r => [r.platform_username, r.user_email, game(r.platform)]}
          filters={[{ key: 'p', label: 'Platform', of: r => r.platform, names: game }, { key: 'v', label: 'State', of: r => (r.verified ? 'Confirmed' : 'Not confirmed') }, { key: 'country', label: 'Country', of: r => countryOf(r.user_country) }]}
          columns={[
            { head: 'Player', sort: r => r.platform_username?.toLowerCase() ?? '', cell: r => <span className="flex items-center gap-3"><Icon t="console" /><Two top={r.platform_username} under={game(r.platform)} /></span> }, { head: 'State', phone: 'side', cell: r => <Tag tone={r.verified ? 'good' : 'warn'}>{r.verified ? 'Confirmed' : 'Not confirmed'}</Tag> },
            { head: 'Owner', sort: r => r.user_email ?? '', cell: r => <Two top={r.user_email ?? 'Unknown'} under={countryOf(r.user_country)} /> }, { head: 'Earned', right: true, sort: r => Number(r.nrt_earned), cell: r => <Earned r={r} /> }, { head: 'Added', sort: r => r.linked_at, cell: r => <span className="whitespace-nowrap">{when(r.linked_at)}</span> },
          ]}
          open={r => { setError(''); setOpenId(r.id); }} file={{ name: 'netreward-game-accounts', head: ['Player', 'Platform', 'Owner', 'Country', 'Confirmed', 'GB', 'NRT', 'Added'], row: r => [r.platform_username, game(r.platform), r.user_email, countryOf(r.user_country), r.verified ? 'Yes' : 'No', Number(r.data_gb), Number(r.nrt_earned), r.linked_at] }}
          empty="Nobody has added a game account yet." />}
      <Window open={!!x} close={() => setOpenId(null)} title={d ? d.device_name || 'Unnamed device' : g?.platform_username ?? 'Game account'} busy={busy}>
        {x && <>
          {d ? <Tag tone={STATE[state(d)][1]}>{STATE[state(d)][0]}</Tag> : <Tag tone={g!.verified ? 'good' : 'warn'}>{g!.verified ? 'Confirmed' : 'Not confirmed'}</Tag>}
          <Facts rows={[
            ['Owner', x.user_email, x.user_email ?? undefined], ['Country', countryOf(x.user_country)], ...(d ? [['Type', TYPE[d.device_type ?? ''] ?? words(d.device_type)], ['System', d.os], ['Internet provider', d.isp_name], ['Recognised network', d.network_name], ['Address seen', d.seen_ip], ['Reported by', d.partner_name], ['Check', `${TRUST[d.trust ?? 'none'][0]}${d.decided ? ', decided by an admin' : ''}`], ['Last heard from', d.updated_at && when(d.updated_at)], ['Added', when(d.created_at)]] : [['Platform', game(g!.platform)], ['Added', when(g!.linked_at)]]) as [string, string][], ...usage(x),
          ]} />
          {d && d.trust && d.trust !== 'ok' && <Note>{TRUST[d.trust][0]}{d.trust_note ? `: ${d.trust_note}` : ''}. {d.trust === 'blocked' ? 'It earns nothing.' : 'What it earns is set under What they earn.'}</Note>}
          {g && !g.verified && <Note tone="plain">Use of this game counts once the game itself reports this player.</Note>}
          {d && <section><h3 className="font-bold mb-2">Earned per campaign</h3>
            {!parts ? !error && <p className="text-sm text-text-secondary">Loading</p> : !parts.length ? <p className="text-sm text-text-secondary">This device has not reported any use yet.</p>
              : <ul className="divide-y divide-glass-border text-sm">{parts.map((c, i) => <li key={i} className="flex justify-between gap-3 py-2.5"><Two top={c.campaign} under={`${sourceName(c.source)}, ${gigabytes(c.data_gb)}, last ${when(c.last_used)}${c.active ? '' : '. Not running'}`} /><b className="whitespace-nowrap">{nrt(c.nrt_earned)}</b></li>)}</ul>}</section>}
          {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
          <div className="flex flex-wrap gap-2 border-t border-glass-border pt-4">
            {x.user_email && <><button className={btn.soft} onClick={() => navigate(`/admin/users?q=${encodeURIComponent(x.user_email!)}`)}>Account</button><button className={btn.soft} onClick={() => navigate(`/admin/tracking?q=${encodeURIComponent(x.user_email!)}`)}>Reports</button></>}
            {d && d.trust !== 'ok' && <button className={btn.good} disabled={busy} onClick={() => decide(d, 'ok')}><Check size={16} aria-hidden="true" />Real device</button>}
            {d && d.trust !== 'virtual' && d.trust !== 'blocked' && <button className={btn.soft} disabled={busy} onClick={() => decide(d, 'virtual')}>Mark as virtual</button>}
            {d && d.trust !== 'blocked' && <button className={btn.bad} disabled={busy} onClick={() => decide(d, 'blocked')}><Ban size={16} aria-hidden="true" />Block</button>}
            {d && !(Number(d.data_gb) > 0) && parts?.length === 0 && <button className={`${btn.bad} sm:ml-auto`} disabled={busy} onClick={() => remove(d)}><Trash2 size={16} aria-hidden="true" />Remove device</button>}
          </div>
        </>}
      </Window>
    </div>
  );
}
