import { useState } from 'react';
import { MapPin, Pause, Play, Square, Trash2 } from 'lucide-react';
import { btn, Facts, List, Note, PageHead, Stats, Tag, Two, Window, type Tone } from '@/components/admin/list';
import MapSelectionModal from '@/components/MapSelectionModal';
import { count, countryOf, gigabytes, loadAll, sum, useRows, words } from '@/lib/adminList';
import { adminCampaignApi } from '@/lib/adminApi';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import { message, nrt, ui, when } from '@/lib/treasury';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';

interface Campaign {
  id: string; title: string; status: string; sp_id: string | null; isp_id: string | null; store_id: string | null; creator_name: string; creator_logo: string | null; display_service: string; country: string | null;
  reward_rate_per_gb: number; total_budget: number; budget_spent: number; start_date: string | null; end_date: string | null; is_recurring: boolean | null; created_at: string; target_locations: any[] | null;
  people: number; earned: number; unclaimed: number;
}
interface Member { id: string; user_email: string | null; user_country: string | null; data_consumed_gb: number; nrt_earned: number; enrolled_at: string }
/** How long the budget lasts at the speed so far. */
const lasts = (c: Campaign) => {
  const days = (Date.now() - +new Date(c.start_date ?? c.created_at)) / 864e5, spent = Number(c.budget_spent || 0);
  if (c.status !== 'active' || days < 1 || spent <= 0 || left(c) <= 0) return null;
  const n = left(c) / (spent / days);
  return n > 3650 ? 'More than 10 years' : n < 1 ? 'Less than a day' : `About ${count(Math.round(n), 'day')}`;
};
const STATUS: Record<string, [string, Tone]> = { draft: ['Draft', 'plain'], active: ['Running', 'good'], paused: ['Paused', 'warn'], completed: ['Ended', 'info'], canceled: ['Cancelled', 'plain'] };
const Status = ({ s }: { s: string }) => { const [l, t] = STATUS[s] ?? [words(s), 'plain' as Tone]; return <Tag tone={t}>{l}</Tag>; };
const over = (c: Campaign) => c.status === 'completed' || c.status === 'canceled';
const left = (c: Campaign) => Math.max(0, Number(c.total_budget || 0) - Number(c.budget_spent || 0));
const kind = (c: Campaign) => (c.store_id ? 'Store' : c.sp_id ? 'Service' : c.isp_id ? 'Internet provider' : 'System');
const share = (c: Campaign) => (Number(c.total_budget) > 0 ? Math.min(100, Math.round((Number(c.budget_spent || 0) / Number(c.total_budget)) * 100)) : 0);

async function load(): Promise<Campaign[]> {
  const [rows, joined] = await Promise.all([
    adminCampaignApi.fetchAll(),
    loadAll<any>((a, b) => supabase.from('user_campaigns').select('campaign_id, nrt_earned, unclaimed_nrt, unclaimed_sp_nrt, unclaimed_isp_nrt, unclaimed_store_nrt').order('id').range(a, b)),
  ]);
  const by = new Map<string, { people: number; earned: number; unclaimed: number }>();
  for (const j of joined) {
    const x = by.get(j.campaign_id) ?? { people: 0, earned: 0, unclaimed: 0 };
    x.people++; x.earned += Number(j.nrt_earned) || 0; x.unclaimed += sum([j.unclaimed_nrt, j.unclaimed_sp_nrt, j.unclaimed_isp_nrt, j.unclaimed_store_nrt], v => v);
    by.set(j.campaign_id, x);
  }
  return rows.map(r => ({ ...r, ...(by.get(r.id) ?? { people: 0, earned: 0, unclaimed: 0 }) })) as Campaign[];
}

export default function AdminCampaigns() {
  usePageTitle('Admin — Campaigns');
  const { showToast } = useToastStore();
  const data = useRows(load, ['campaigns']), rows = data.rows ?? [], [picked, setPicked] = useState<Record<string, string>>({});
  const [openId, setOpenId] = useState<string | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [map, setMap] = useState<any[] | null>(null), [people, setPeople] = useState<Member[] | null>(null);
  const c = rows.find(r => r.id === openId) ?? null, n = (s: string) => rows.filter(r => r.status === s).length, live = rows.filter(r => !over(r));

  const open = (r: Campaign) => {
    setError(''); setPeople(null); setOpenId(r.id);
    supabase.from('user_campaigns').select('id, user_email, user_country, data_consumed_gb, nrt_earned, enrolled_at').eq('campaign_id', r.id).order('nrt_earned', { ascending: false }).order('id').limit(50)
      .then(({ data, error }) => { if (error) setError(error.message); setPeople((data ?? []) as Member[]); });
  };
  const act = async (ask: Parameters<typeof confirmAction>[0], what: () => Promise<string>, close = false) => {
    setError('');
    if (!(await confirmAction(ask))) return;
    setBusy(true);
    try { showToast(await what(), 'success'); if (close) setOpenId(null); } catch (e) { setError(message(e)); }
    finally { setBusy(false); void data.reload(); }
  };
  const set = (x: Campaign, status: 'active' | 'paused') => act(
    { title: status === 'paused' ? 'Pause this campaign?' : 'Start this campaign?', message: status === 'paused' ? 'People stop earning from it until it is started again. The budget stays reserved.' : 'People can join and earn from it at once.', details: [['Campaign', x.title], ['Owner', x.creator_name]], confirmLabel: status === 'paused' ? 'Pause' : 'Start' },
    async () => { await adminCampaignApi.updateCampaign(x.id, { status }); return status === 'paused' ? 'Campaign paused.' : 'Campaign started.'; });
  const stop = (x: Campaign) => act(
    { title: 'End this campaign for good?', message: 'People stop earning from it now. It cannot be started again.', details: [['Campaign', x.title], ['Goes back to the owner', nrt(left(x))]], confirmLabel: 'End campaign', danger: true },
    async () => { const r = await adminCampaignApi.stopCampaign(x.id); return `Campaign ended. ${nrt(r?.refunded_amount ?? 0)} went back to the owner.`; });
  const remove = (x: Campaign) => act(
    { title: 'Delete this campaign?', message: 'The campaign and the list of people who joined are removed for good.', details: [['Campaign', x.title], ['People who joined', String(x.people)], ...(over(x) ? [] : [['Goes back to the owner', nrt(left(x))] as [string, string]])], confirmLabel: 'Delete', danger: true, typeToConfirm: x.people ? 'DELETE' : undefined },
    async () => { await adminCampaignApi.deleteCampaign(x.id); return 'Campaign deleted.'; }, true);

  return (
    <div className="space-y-5">
      <PageHead title="Campaigns" sub="Every reward campaign of services, internet providers and stores." busy={data.busy} reload={data.reload} />
      <Stats ready={!!data.rows} items={[
        { label: 'Running', value: String(n('active')), note: count(rows.length, 'campaign') + ' in total', pick: () => setPicked({ status: 'active' }) }, { label: 'Paused', value: String(n('paused')), warn: n('paused') > 0, note: live.filter(r => left(r) <= 0).length ? `${live.filter(r => left(r) <= 0).length} open with no budget left` : undefined, pick: () => setPicked({ status: 'paused' }) },
        { label: 'Still to earn', value: nrt(sum(live, left)), note: 'Budget left in open campaigns' }, { label: 'Given out so far', value: nrt(sum(rows, r => r.budget_spent)), note: count(sum(rows, r => r.people), 'time joined', 'times joined') },
      ]} />
      <List data={data} name="Campaigns" id={r => r.id} hint="Campaign, owner or service" picked={picked} setPicked={setPicked} date={r => r.created_at} find={r => [r.title, r.creator_name, r.display_service]} ids={r => [r.id]}
        filters={[
          { key: 'status', label: 'Status', of: r => r.status, names: s => STATUS[s]?.[0] ?? words(s), order: Object.keys(STATUS) }, { key: 'kind', label: 'Owner', of: kind }, { key: 'country', label: 'Shown in', flag: true, of: r => (r.country ? countryOf(r.country) : 'Everywhere') },
        ]}
        total={r => `${count(r.length, 'campaign')}, budget ${nrt(sum(r, x => x.total_budget))}, spent ${nrt(sum(r, x => x.budget_spent))}`}
        columns={[
          { head: 'Campaign', sort: r => r.title.toLowerCase(), cell: r => <Two top={r.title} under={r.display_service || undefined} /> }, { head: 'Status', phone: 'side', sort: r => r.status, cell: r => <Status s={r.status} /> },
          { head: 'Owner', sort: r => r.creator_name.toLowerCase(), cell: r => <Two top={r.creator_name} under={kind(r)} /> }, { head: 'Spent', right: true, sort: r => share(r), cell: r => <Two top={nrt(r.budget_spent)} under={`${share(r)}% of ${nrt(r.total_budget)}`} /> },
          { head: 'People', right: true, sort: r => r.people, cell: r => r.people }, { head: 'Ends', sort: r => r.end_date ?? '9', cell: r => <span className="whitespace-nowrap">{r.end_date ? when(r.end_date) : 'No end date'}</span> },
        ]}
        open={open}
        file={{ name: 'netreward-campaigns', head: ['Campaign', 'Owner', 'Kind', 'Service', 'Status', 'Country', 'NRT per GB', 'Budget', 'Spent', 'People', 'Starts', 'Ends', 'Made'], row: r => [r.title, r.creator_name, kind(r), r.display_service, r.status, r.country, Number(r.reward_rate_per_gb), Number(r.total_budget), Number(r.budget_spent), r.people, r.start_date, r.end_date, r.created_at] }}
        empty="Nobody has made a campaign yet." />
      <Window open={!!c && !map} close={() => setOpenId(null)} title={c?.title ?? 'Campaign'} busy={busy}>
        {c && <>
          <div className="flex items-center justify-between gap-3"><Two top={c.creator_name} under={kind(c)} /><Status s={c.status} /></div>
          <div><div className="flex justify-between gap-3 text-sm"><span>{nrt(c.budget_spent)} spent</span><b>{nrt(left(c))} left</b></div><div className="h-2 rounded-full bg-bg-secondary mt-2 overflow-hidden" role="img" aria-label={`${share(c)}% of the budget is spent`}><div className="h-full bg-accent-primary" style={{ width: `${share(c)}%` }} /></div></div>
          <Facts rows={[
            ['For', c.display_service || '–'], ['Reward', `${nrt(c.reward_rate_per_gb)} per GB`], ['Budget', nrt(c.total_budget)], ['People who joined', String(c.people)], ['They earned', nrt(c.earned)], ['Budget lasts', lasts(c)], ['Not claimed yet', c.unclaimed > 0 && nrt(c.unclaimed)], ['Country', c.country || 'Everywhere'],
            ['Starts', c.start_date && when(c.start_date)], ['Ends', c.end_date ? when(c.end_date) : 'No end date'], ['Repeats', c.is_recurring && 'Yes'], ['Made', when(c.created_at)],
          ]} />
          {!!c.target_locations?.length && <button className={btn.soft} onClick={() => setMap(c.target_locations)}><MapPin size={16} aria-hidden="true" />{count(c.target_locations.length, 'place')} on the map</button>}
          {left(c) <= 0 && c.status === 'active' && <Note>The budget is used up, so people earn nothing from this campaign now.</Note>}
          <section><h3 className="font-bold mb-2">People who joined</h3>{!people ? <p className="text-sm text-text-secondary">Loading</p> : !people.length ? <p className="text-sm text-text-secondary">Nobody has joined yet.</p>
            : <><ul className="divide-y divide-glass-border text-sm max-h-60 overflow-y-auto pr-1">{people.map(p => <li key={p.id} className="flex justify-between gap-3 py-2.5"><Two top={p.user_email ?? 'Unknown'} under={`${countryOf(p.user_country)}, ${gigabytes(p.data_consumed_gb)}`} /><b className="whitespace-nowrap">{nrt(p.nrt_earned)}</b></li>)}</ul>{c.people > people.length && <p className="text-xs text-text-secondary mt-2">The {people.length} who earned most, of {c.people.toLocaleString('en-US')}.</p>}</>}</section>
          {c.unclaimed > 0 && <Note>People have not claimed {nrt(c.unclaimed)} from this campaign yet, so it cannot be deleted. End it instead.</Note>}
          {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
          <div className="flex flex-wrap gap-2 border-t border-glass-border pt-4">
            {c.status === 'active' && <button className={btn.soft} disabled={busy} onClick={() => set(c, 'paused')}><Pause size={16} aria-hidden="true" />Pause</button>}
            {(c.status === 'paused' || c.status === 'draft') && <button className={btn.good} disabled={busy} onClick={() => set(c, 'active')}><Play size={16} aria-hidden="true" />Start</button>}
            {!over(c) && <button className={btn.bad} disabled={busy} onClick={() => stop(c)}><Square size={16} aria-hidden="true" />End and give back</button>}
            {!(c.unclaimed > 0) && <button className={`${btn.bad} sm:ml-auto`} disabled={busy} onClick={() => remove(c)}><Trash2 size={16} aria-hidden="true" />Delete</button>}
          </div>
        </>}
      </Window>
      <MapSelectionModal isOpen={!!map} onClose={() => setMap(null)} onSave={() => {}} initialLocations={map ?? []} readOnly />
    </div>
  );
}
