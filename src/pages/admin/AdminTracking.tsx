import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { btn, Facts, List, Note, PageHead, Stats, Tabs, Tag, Two, Window, type Tone } from '@/components/admin/list';
import { count, gigabytes, loadAll, sourceName, sum, useRows, words } from '@/lib/adminList';
import { readableId, readableText } from '@/lib/readableId';
import { supabase } from '@/lib/supabase';
import { message, nrt, ui, when } from '@/lib/treasury';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';

interface Report {
  id: string; session_id: string | null; user_email: string | null; campaign_name: string | null; sp_email: string | null; source: string | null; device_ip: string | null; user_ip: string | null; data_rx_bytes: number; data_tx_bytes: number; duration_seconds: number;
  nrt_awarded: number; validation_score: number; status: string | null; reject_reason: string | null; category: string | null; activity: string | null; paid_bytes: number | null; limit_reason: string | null; recorded_at: string | null; created_at: string;
}
interface Alert { id: string; session_id: string | null; user_email: string | null; flag_type: string | null; details: string | null; status: string; admin_id: string | null; created_at: string }
interface Counts { total: number; verified: number; pending: number; gaming: number; openAnomalies: number }

const NEWEST = 3000;
const STATUS: Record<string, [string, Tone]> = { verified: ['Counted', 'good'], rewarded: ['Counted', 'good'], pending: ['Waiting', 'warn'], held: ['On hold', 'warn'], duplicate: ['Sent twice', 'plain'], skipped: ['Skipped', 'plain'], rejected: ['Refused', 'bad'], error: ['Failed', 'bad'] };
const ACTIVITY: Record<string, string> = { session: 'Use', cloud_play: 'Cloud play', download: 'Download', upload: 'Upload', sync: 'Sync' };
const LIMIT: Record<string, string> = {
  transfer: 'Downloads and uploads do not earn', download_speed: 'So fast that it was a download, not use', hourly_gb: 'More data than the time used allows', daily_gb: 'The daily GB limit was reached', daily_hours: 'The daily hours limit was reached',
  wrong_time: 'The time of the report is too old or in the future', no_game_id: 'The player has not added their game ID', already_counted: 'Another app reported the same use', virtual_rate: 'A virtual device earns only a part, by your rules', virtual_daily: 'The daily limit for virtual devices was reached', virtual_identity: 'A virtual device earns only for a verified person', virtual_source: 'On a virtual device only use that a partner reports earns', check_rate: 'A device to look at earns only a part, by your rules', virtual_device: 'A virtual device does not earn', blocked_device: 'An admin blocked this device',
};
const FLAG: Record<string, string> = { TOO_FAST: 'More data than possible', TOO_MUCH_IN_A_DAY: 'Too much data in a day', WRONG_TIME: 'Reports with a wrong time', HIGH_VOLUME: 'Very much data', IMPOSSIBLE_SPEED: 'Impossible speed', MISMATCH: 'Numbers do not match', DUPLICATE: 'Same report again' };
const ALERT: Record<string, [string, Tone]> = { open: ['To check', 'warn'], reviewed: ['Looked at', 'info'], cleared: ['No problem', 'good'], actioned: ['Dealt with', 'plain'] };
const gb = (r: Report) => (Number(r.data_rx_bytes || 0) + Number(r.data_tx_bytes || 0)) / 1e9;
const time = (s: number) => (s < 60 ? `${s} sec` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);
const Status = ({ s }: { s: string | null }) => { const [l, t] = STATUS[s ?? 'pending'] ?? [words(s), 'plain' as Tone]; return <Tag tone={t}>{l}</Tag>; };

export default function AdminTracking() {
  usePageTitle('Admin — Tracking');
  const { showToast } = useToastStore(), me = useAuthStore(s => s.user?.email) ?? 'admin', navigate = useNavigate(), [params, setParams] = useSearchParams(), tab = params.get('tab') === 'alerts' ? 'alerts' : 'reports';
  // A link from another page asks for one person. The database looks for them, so old reports are found too.
  const only = params.get('q')?.includes('@') ? params.get('q')! : '';
  const reports = useRows<Report>(() => loadAll<Report>((a, b) => { const q = supabase.from('tracking_sessions').select('*').order('created_at', { ascending: false }).order('id'); return (only ? q.eq('user_email', only) : q).range(a, b); }, NEWEST));
  const alerts = useRows<Alert>(() => loadAll<Alert>((a, b) => supabase.from('tracking_anomalies').select('*').order('created_at', { ascending: false }).order('id').range(a, b)), ['tracking_anomalies']);
  const counts = useRows<Counts>(async () => { const { data, error } = await supabase.rpc('admin_tracking_counts'); if (error) throw error; return [data as Counts]; });
  const c = counts.rows?.[0], rows = reports.rows ?? [], todo = (alerts.rows ?? []).filter(a => a.status === 'open').length;
  const [picked, setPicked] = useState<Record<string, string>>({}), [openId, setOpenId] = useState<string | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const r = rows.find(x => x.id === openId) ?? null, a = (alerts.rows ?? []).find(x => x.id === openId) ?? null;
  const from = useMemo(() => {
    const m = new Map<string, { n: number; gb: number; nrt: number }>();
    for (const x of rows) { const s = x.source ?? 'unknown', v = m.get(s) ?? { n: 0, gb: 0, nrt: 0 }; v.n++; v.gb += gb(x); v.nrt += Number(x.nrt_awarded) || 0; m.set(s, v); }
    return [...m].sort((x, y) => y[1].n - x[1].n);
  }, [rows]);
  const cut = rows.length >= NEWEST, reload = () => { void reports.reload(); void alerts.reload(); void counts.reload(); };

  const decide = async (x: Alert, status: string, done: string) => {
    setBusy(true); setError('');
    try {
      const { data, error } = await supabase.from('tracking_anomalies').update({ status, admin_id: status === 'open' ? null : me }).eq('id', x.id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Nothing was changed. Refresh the page and try again.');
      showToast(done, 'success'); setOpenId(null);
    } catch (e) { setError(message(e)); } finally { setBusy(false); void alerts.reload(); }
  };

  return (
    <div className="space-y-5">
      <PageHead title="Data tracking" sub="Every usage report that apps, providers and devices send, and what it earned." busy={reports.busy || alerts.busy} reload={reload} />
      <Stats ready={!!c && !!alerts.rows} items={[
        { label: 'Reports', value: (c?.total ?? 0).toLocaleString('en-US'), note: `${(c?.gaming ?? 0).toLocaleString('en-US')} from games` }, { label: 'Counted', value: (c?.verified ?? 0).toLocaleString('en-US'), note: c?.total ? `${Math.round((c.verified / c.total) * 100)}% of all reports` : undefined, pick: () => { setParams({}); setPicked({ status: 'verified' }); } },
        { label: 'Waiting', value: (c?.pending ?? 0).toLocaleString('en-US'), note: c?.pending ? 'The player has not added their game account' : undefined, warn: !!c?.pending, pick: () => { setParams({}); setPicked({ status: 'pending' }); } }, { label: 'Alerts to check', value: String(todo), warn: todo > 0, pick: () => setParams({ tab: 'alerts' }) },
      ]} />
      <Tabs label="Tracking" on={tab} pick={t => setParams(t === 'alerts' ? { tab: 'alerts' } : {})} items={[['reports', 'Reports'], ['alerts', 'Alerts', todo]]} />
      {tab === 'reports' ? <>
        {only && <Note tone="plain">Only reports of {only}. <button className="font-bold underline" onClick={() => { setParams({}); setTimeout(() => void reports.reload()); }}>Show everyone</button></Note>}
        {from.length > 0 && <section className={`${ui.card} p-4`} aria-label="Where the reports come from"><h2 className="font-bold">Where the reports come from</h2><ul className="mt-3 space-y-3">{from.map(([s, v]) => <li key={s} className="text-sm"><div className="flex flex-wrap justify-between gap-x-4"><b>{sourceName(s)}</b><span className="text-text-secondary">{count(v.n, 'report')}, {gigabytes(v.gb)}, {nrt(v.nrt)}</span></div><div className="h-2 rounded-full bg-bg-secondary mt-1.5 overflow-hidden" aria-hidden="true"><div className="h-full rounded-full bg-accent-primary" style={{ width: `${Math.max(1, (v.n / from[0][1].n) * 100)}%` }} /></div></li>)}</ul>{cut && <p className="text-xs text-text-secondary mt-3">From the newest {NEWEST.toLocaleString('en-US')} reports.</p>}</section>}
        <List key="reports" data={reports} name="Reports" id={x => x.id} hint="Person, campaign or number" start={only ? '' : params.get('q') ?? ''} picked={picked} setPicked={setPicked} date={x => x.created_at} find={x => [x.user_email, x.campaign_name, x.sp_email, x.session_id]} ids={x => [x.id]}
          filters={[{ key: 'status', label: 'State', of: x => x.status ?? 'pending', names: s => STATUS[s]?.[0] ?? words(s), order: Object.keys(STATUS) }, { key: 'source', label: 'From', of: x => x.source ?? 'unknown', names: sourceName }, { key: 'limit', label: 'Limit', of: x => x.limit_reason ?? 'none', names: s => (s === 'none' ? 'Not limited' : LIMIT[s] ?? words(s)) }]}
          total={x => `${count(x.length, 'report')}, ${gigabytes(sum(x, gb))}, ${nrt(sum(x, v => v.nrt_awarded))} earned${cut ? `. The list holds the newest ${NEWEST.toLocaleString('en-US')}; open a person from Devices to see all of theirs` : ''}`}
          columns={[
            { head: 'Person', sort: x => x.user_email ?? '', cell: x => <Two top={x.user_email ?? 'Unknown'} under={when(x.recorded_at ?? x.created_at)} /> }, { head: 'State', phone: 'side', sort: x => x.status ?? '', cell: x => <Status s={x.status} /> },
            { head: 'Campaign', sort: x => x.campaign_name ?? '', cell: x => <Two top={x.campaign_name ?? 'Unknown'} under={sourceName(x.source)} /> }, { head: 'Data', right: true, sort: gb, cell: x => <Two top={gigabytes(gb(x))} under={`in ${time(Number(x.duration_seconds) || 0)}`} /> },
            { head: 'Earned', right: true, sort: x => Number(x.nrt_awarded), cell: x => <Two top={nrt(x.nrt_awarded)} under={x.limit_reason ? 'Limited' : undefined} /> },
          ]}
          open={x => { setError(''); setOpenId(x.id); }} file={{ name: 'netreward-usage-reports', head: ['Number', 'Time', 'Person', 'Campaign', 'From', 'State', 'GB', 'Seconds', 'NRT', 'Limit'], row: x => [readableId('SES', x.id), x.recorded_at ?? x.created_at, x.user_email, x.campaign_name, sourceName(x.source), STATUS[x.status ?? 'pending']?.[0] ?? x.status, gb(x), x.duration_seconds, Number(x.nrt_awarded), LIMIT[x.limit_reason ?? ''] ?? ''] }}
          empty="No reports yet." />
      </> : <List key="alerts" data={alerts} name="Alerts" id={x => x.id} hint="Person" date={x => x.created_at} find={x => [x.user_email, x.details]} filters={[{ key: 'status', label: 'State', of: x => x.status, names: s => ALERT[s]?.[0] ?? words(s), order: Object.keys(ALERT) }, { key: 'type', label: 'Reason', of: x => x.flag_type ?? '', names: s => FLAG[s] ?? words(s.toLowerCase()) }]}
        columns={[
          { head: 'Person', sort: x => x.user_email ?? '', cell: x => <Two top={x.user_email ?? 'Unknown'} under={when(x.created_at)} /> }, { head: 'State', phone: 'side', sort: x => x.status, cell: x => <Tag tone={ALERT[x.status]?.[1] ?? 'plain'}>{ALERT[x.status]?.[0] ?? words(x.status)}</Tag> },
          { head: 'Reason', cell: x => <Two top={FLAG[x.flag_type ?? ''] ?? words(x.flag_type?.toLowerCase())} under={x.details} /> },
        ]}
        open={x => { setError(''); setOpenId(x.id); }} openLabel={x => (x.status === 'open' ? 'Check' : 'Open')} empty="No alerts. One appears here when somebody's reports go over the limits three times in a day." />}
      <Window open={!!r} close={() => setOpenId(null)} title={r ? `Report ${readableId('SES', r.id)}` : 'Report'}>
        {r && <>
          <div className="flex items-start justify-between gap-3"><Two top={nrt(r.nrt_awarded)} under={`${gigabytes(gb(r))} in ${time(Number(r.duration_seconds) || 0)}`} /><Status s={r.status} /></div>
          {r.limit_reason && <Note>{LIMIT[r.limit_reason] ?? words(r.limit_reason)}{r.paid_bytes != null && `. ${gigabytes(Number(r.paid_bytes) / 1e9)} of it earned NRT`}.</Note>}
          {r.status === 'pending' && <Note>The player has not added this game account in NetReward yet. It is counted when they do.</Note>}
          {r.reject_reason && r.status !== 'pending' && <Note tone="bad">{r.reject_reason}</Note>}
          <Facts rows={[
            ['Person', r.user_email, r.user_email ?? undefined], ['Campaign', r.campaign_name], ['Partner', r.sp_email], ['From', sourceName(r.source)], ['Kind', r.activity && (ACTIVITY[r.activity] ?? words(r.activity))], ['Topic', r.category && words(r.category)], ['Received', gigabytes(Number(r.data_rx_bytes) / 1e9)], ['Sent', gigabytes(Number(r.data_tx_bytes) / 1e9)],
            ['Trust', `${Math.round(Number(r.validation_score || 0) * 100)}%`], ['Device', r.device_ip && readableText(r.device_ip)], ['Address', r.user_ip], ['Used at', r.recorded_at && when(r.recorded_at)], ['Reported at', when(r.created_at)], ['Partner’s number', r.session_id, r.session_id ?? undefined],
          ]} />
          {r.user_email && <button className={btn.soft} onClick={() => navigate(`/admin/devices?q=${encodeURIComponent(r.user_email!)}`)}>Devices of this person</button>}
        </>}
      </Window>
      <Window open={!!a} close={() => setOpenId(null)} title="Alert" busy={busy}>
        {a && <>
          <div className="flex items-start justify-between gap-3"><Two top={FLAG[a.flag_type ?? ''] ?? words(a.flag_type?.toLowerCase())} under={when(a.created_at)} /><Tag tone={ALERT[a.status]?.[1] ?? 'plain'}>{ALERT[a.status]?.[0] ?? words(a.status)}</Tag></div>
          <p className="text-sm">{a.details}</p>
          <Facts rows={[['Person', a.user_email, a.user_email ?? undefined], ['Last report', a.session_id && readableText(a.session_id)], ['Decided by', a.admin_id]]} />
          <Note tone="plain">The limits already kept the extra data from earning. Look at the reports first, then decide if the account needs more.</Note>
          {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
          <div className="flex flex-wrap gap-2 border-t border-glass-border pt-4">
            {a.user_email && <><button className={btn.soft} onClick={() => { setOpenId(null); setParams({ q: a.user_email! }); setTimeout(() => void reports.reload()); }}>Their reports</button><button className={btn.soft} onClick={() => navigate(`/admin/users?q=${encodeURIComponent(a.user_email!)}`)}>Account</button></>}
            {a.status === 'open' ? <><button className={btn.soft} disabled={busy} onClick={() => decide(a, 'actioned', 'Marked as dealt with.')}>I dealt with it</button><button className={`${btn.good} sm:ml-auto`} disabled={busy} onClick={() => decide(a, 'cleared', 'Closed: no problem.')}>No problem</button></> : <button className={`${btn.soft} sm:ml-auto`} disabled={busy} onClick={() => decide(a, 'open', 'The alert is open again.')}>Open again</button>}
          </div>
        </>}
      </Window>
    </div>
  );
}
