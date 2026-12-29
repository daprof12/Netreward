import { useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { btn, Facts, Kind, List, Note, PageHead, Stats, Tag, Two, Window, type Tone } from '@/components/admin/list';
import { count, sum, useRows } from '@/lib/adminList';
import { confirmAction } from '@/lib/confirm';
import { formatScore, getLeaderboard, getLeaderboardEvents, HOW_TO_RANK, prizeFor, SCORE_LABEL, totalPrizes, type LeaderboardEntry, type LeaderboardEvent } from '@/lib/leaderboard';
import { supabase } from '@/lib/supabase';
import { message, nrt, readNumber, ui, when } from '@/lib/treasury';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';

const TYPES = { campaign_earned: 'NRT earned', referrals: 'Friends invited', nrt_spent: 'NRT spent' } as const;
const state = (e: LeaderboardEvent) => (e.is_distributed ? 'paid' : e.status === 'ended' ? 'topay' : e.status);
const STATE: Record<string, [string, Tone]> = { active: ['Running', 'good'], upcoming: ['Planned', 'info'], topay: ['Ended, not paid', 'warn'], paid: ['Prizes paid', 'plain'] };
const Status = ({ e }: { e: LeaderboardEvent }) => <Tag tone={STATE[state(e)][1]}>{STATE[state(e)][0]}</Tag>;
/** Date fields show and save the admin's own time. */
const field = (d: Date) => new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const ranks = (p: { startRank: number; endRank: number }) => (Number(p.startRank) === Number(p.endRank) ? `Rank ${p.startRank}` : `Rank ${p.startRank} to ${p.endRank}`);

export default function AdminLeaderboard() {
  usePageTitle('Admin — Leaderboard');
  const { showToast } = useToastStore();
  const data = useRows(getLeaderboardEvents, ['leaderboard_events']), rows = data.rows ?? [], [picked, setPicked] = useState<Record<string, string>>({});
  const [openId, setOpenId] = useState<string | null>(null), [edit, setEdit] = useState<LeaderboardEvent | 'new' | null>(null);
  const e = rows.find(r => r.id === openId) ?? null, n = (s: string) => rows.filter(r => state(r) === s).length;
  const remove = async (x: LeaderboardEvent) => {
    if (!(await confirmAction({ title: `Delete ${x.title}?`, message: x.status === 'upcoming' ? 'People no longer see this event.' : 'Its ranking is deleted too, and nobody gets a prize. This cannot be undone.', confirmLabel: 'Delete', danger: true }))) return;
    const { data: hit, error } = await supabase.from('leaderboard_events').delete().eq('id', x.id).select('id');
    if (error || !hit?.length) return showToast(error?.message || 'Nothing was changed. Refresh the page and try again.', 'error');
    showToast('Event deleted.', 'success'); setOpenId(null); void data.reload();
  };
  return (
    <div className="space-y-5">
      <PageHead title="Leaderboard Management" sub="Events where people compete for NRT prizes." busy={data.busy} reload={data.reload}><button className={btn.strong} onClick={() => setEdit('new')}><Plus size={16} aria-hidden="true" />New event</button></PageHead>
      <Stats ready={!!data.rows} items={[
        { label: 'Running', value: String(n('active')), pick: () => setPicked({ state: 'active' }) }, { label: 'Planned', value: String(n('upcoming')), pick: () => setPicked({ state: 'upcoming' }) },
        { label: 'Ended, not paid', value: String(n('topay')), warn: n('topay') > 0, note: n('topay') ? `Up to ${nrt(sum(rows.filter(r => state(r) === 'topay'), totalPrizes))}` : 'Nothing to do', pick: () => setPicked({ state: 'topay' }) }, { label: 'Prizes still promised', value: nrt(sum(rows.filter(r => !r.is_distributed), totalPrizes)), note: 'Paid from the treasury' },
      ]} />
      <List data={data} name="Events" id={r => r.id} hint="Name of the event" picked={picked} setPicked={setPicked} find={r => [r.title, r.description]}
        filters={[{ key: 'state', label: 'State', of: state, names: s => STATE[s][0], order: ['topay', 'active', 'upcoming', 'paid'] }, { key: 'type', label: 'Ranked by', of: r => r.event_type, names: TYPES }]}
        total={r => `${count(r.length, 'event')}, prizes up to ${nrt(sum(r, totalPrizes))}`}
        columns={[
          { head: 'Event', sort: r => r.title.toLowerCase(), cell: r => <b className="[overflow-wrap:anywhere]">{r.title}</b> }, { head: 'State', phone: 'side', cell: r => <Status e={r} /> }, { head: 'Ranked by', cell: r => <Kind>{TYPES[r.event_type]}</Kind> },
          { head: 'Prizes', right: true, sort: totalPrizes, cell: r => <b>{nrt(totalPrizes(r))}</b> }, { head: 'Starts', sort: r => r.start_time, cell: r => <span className="whitespace-nowrap">{when(r.start_time)}</span> }, { head: 'Ends', sort: r => r.end_time, cell: r => <span className="whitespace-nowrap">{when(r.end_time)}</span> },
        ]}
        open={r => setOpenId(r.id)} openLabel={r => (state(r) === 'topay' ? 'Pay prizes' : 'Open')}
        file={{ name: 'netreward-leaderboards', head: ['Event', 'Ranked by', 'State', 'Prizes NRT', 'Starts', 'Ends'], row: r => [r.title, TYPES[r.event_type], STATE[state(r)][0], totalPrizes(r), r.start_time, r.end_time] }}
        empty="No events yet. Make the first one." />
      <Window open={!!e && !edit} close={() => setOpenId(null)} title={e?.title ?? 'Event'} wide>{e && <Event key={e.id} e={e} reload={data.reload} edit={() => setEdit(e)} remove={() => remove(e)} />}</Window>
      <Window open={!!edit} close={() => setEdit(null)} title={edit === 'new' ? 'New event' : 'Edit event'} wide>{edit && <Form e={edit === 'new' ? null : edit} close={() => setEdit(null)} saved={() => { setEdit(null); void data.reload(); }} />}</Window>
    </div>
  );
}

function Event({ e, reload, edit, remove }: { e: LeaderboardEvent; reload: () => Promise<void>; edit: () => void; remove: () => void }) {
  const { showToast } = useToastStore();
  const [list, setList] = useState<LeaderboardEntry[] | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [all, setAll] = useState(false);
  useEffect(() => {
    let gone = false;
    getLeaderboard(e.id).then(r => { if (!gone) setList(r); }, x => { if (!gone) setError(message(x)); });
    return () => { gone = true; };
  }, [e.id, e.status, e.is_distributed]);
  const due = sum(list ?? [], x => prizeFor(e, x.rank)), winners = (list ?? []).filter(x => prizeFor(e, x.rank) > 0).length;
  const run = async (ask: Parameters<typeof confirmAction>[0], what: () => Promise<string>) => {
    setError('');
    if (!(await confirmAction(ask))) return;
    setBusy(true);
    try { showToast(await what(), 'success'); } catch (x) { setError(message(x)); } finally { setBusy(false); await reload(); }
  };
  const end = () => run({ title: 'End this event now?', message: 'Nothing earned after this moment counts. It cannot be started again.', confirmLabel: 'End event', danger: true }, async () => {
    const { data, error: x } = await supabase.from('leaderboard_events').update({ end_time: new Date(Date.now() - 1000).toISOString() }).eq('id', e.id).select('id');
    if (x || !data?.length) throw new Error(x?.message || 'Nothing was changed. Refresh the page and try again.');
    return 'The event ended. Check the ranking, then pay the prizes.';
  });
  const pay = () => run({ title: 'Pay the prizes now?', message: 'The ranking is counted one last time, then the NRT leaves the treasury. This cannot be undone.', details: [['Winners', String(winners)], ['About', nrt(due)], ['At most', nrt(totalPrizes(e))]], confirmLabel: 'Pay prizes' }, async () => {
    const { data, error: x } = await supabase.rpc('distribute_leaderboard_rewards', { p_event_id: e.id });
    if (x) throw x;
    if (!data?.success) throw new Error(data?.error || 'The prizes were not paid.');
    return `${nrt(data.total_payout)} paid to ${count(data.winners, 'winner')}.`;
  });
  return <>
    <div className="flex items-center justify-between gap-3"><Two top={TYPES[e.event_type]} under={HOW_TO_RANK[e.event_type]} /><Status e={e} /></div>
    {e.description && <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{e.description}</p>}
    <Facts rows={[['Starts', when(e.start_time)], ['Ends', when(e.end_time)], ...(e.prizes ?? []).map(p => [ranks(p), `${nrt(Number(p.reward))}${Number(p.endRank) > Number(p.startRank) ? ' each' : ''}`] as [string, string]), ['All prizes', nrt(totalPrizes(e))]]} />
    <section><h3 className="font-bold">Ranking{list ? `, ${count(list.length, 'person', 'people')}` : ''}</h3>
      {!list ? !error && <p className="text-sm text-text-secondary mt-2">Loading</p> : !list.length ? <p className="text-sm text-text-secondary mt-2">{e.status === 'upcoming' ? 'The ranking starts with the event.' : 'Nobody has a score yet.'}</p>
        : <ol className="mt-2">{(all ? list : list.slice(0, 10)).map(x => <li key={x.id} className="flex items-center gap-3 py-2.5 border-b border-glass-border text-sm"><b className="w-9 shrink-0 tabular-nums">{x.rank}</b><span className="flex-1 min-w-0"><Two top={x.display_name} under={x.email ?? undefined} /></span><span className="text-right shrink-0"><Two top={`${formatScore(x.score)} ${SCORE_LABEL[e.event_type]}`} under={e.is_distributed ? (x.reward_amount ? `Won ${nrt(x.reward_amount)}` : undefined) : prizeFor(e, x.rank) ? `Would win ${nrt(prizeFor(e, x.rank))}` : undefined} /></span></li>)}</ol>}
      {list && list.length > 10 && <button className={`${btn.soft} mt-3`} onClick={() => setAll(a => !a)}>{all ? 'Show the first 10' : `Show all ${list.length}`}</button>}</section>
    {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
    <div className="flex flex-wrap gap-2 border-t border-glass-border pt-4">
      {state(e) === 'topay' && (winners > 0 ? <button className={btn.good} disabled={busy} onClick={pay}>{busy ? 'Paying' : 'Pay the prizes'}</button> : list && <Note tone="plain">Nobody reached a prize, so there is nothing to pay.</Note>)}
      {e.status === 'active' && <button className={btn.bad} disabled={busy} onClick={end}>End now</button>}
      <button className={btn.soft} disabled={busy} onClick={edit}><Pencil size={16} aria-hidden="true" />{e.is_distributed ? 'Edit the text' : 'Edit'}</button>
      {!e.is_distributed && <button className={`${btn.bad} sm:ml-auto`} disabled={busy} onClick={remove}><Trash2 size={16} aria-hidden="true" />Delete</button>}
    </div>
  </>;
}

interface Tier { from: string; to: string; reward: string }
function Form({ e, close, saved }: { e: LeaderboardEvent | null; close: () => void; saved: () => void }) {
  const { showToast } = useToastStore();
  const [f, setF] = useState({ title: e?.title ?? '', description: e?.description ?? '', type: e?.event_type ?? 'campaign_earned', start: field(e ? new Date(e.start_time) : new Date()), end: field(e ? new Date(e.end_time) : new Date(Date.now() + 7 * 864e5)) });
  const [tiers, setTiers] = useState<Tier[]>(e?.prizes?.map(p => ({ from: String(p.startRank), to: String(p.endRank), reward: String(p.reward) })) ?? [{ from: '1', to: '1', reward: '' }]);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), paid = !!e?.is_distributed;
  const set = (k: keyof typeof f) => (x: { target: { value: string } }) => { setError(''); setF(o => ({ ...o, [k]: x.target.value })); };
  const tier = (i: number, k: keyof Tier, v: string) => { setError(''); setTiers(t => t.map((x, j) => (j === i ? { ...x, [k]: v } : x))); };
  const total = sum(tiers, t => (readNumber(t.reward) ?? 0) * Math.max(0, Number(t.to) - Number(t.from) + 1));

  const submit = async (x: FormEvent) => {
    x.preventDefault();
    if (f.title.trim().length < 3) return setError('Write a name of at least 3 letters.');
    const row: Record<string, unknown> = { title: f.title.trim(), description: f.description.trim() || null };
    if (!paid) {
      const start = new Date(f.start), end = new Date(f.end);
      if (isNaN(+start) || isNaN(+end)) return setError('Choose when the event starts and ends.');
      if (end <= start) return setError('The event must end after it starts.');
      if (!e && +end <= Date.now()) return setError('The end is already over. Choose a later one.');
      const prizes: { startRank: number; endRank: number; reward: number }[] = [];
      for (const [i, t] of tiers.entries()) {
        const from = Number(t.from), to = Number(t.to), reward = readNumber(t.reward);
        if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > 10000) return setError(`Prize ${i + 1}: write whole ranks, the lower one first.`);
        if (!reward) return setError(`Prize ${i + 1}: write how much NRT each winner gets.`);
        const other = prizes.find(p => from <= p.endRank && to >= p.startRank);
        if (other) return setError(`Prize ${i + 1}: rank ${Math.max(from, other.startRank)} already has a prize.`);
        prizes.push({ startRank: from, endRank: to, reward });
      }
      if (!prizes.length) return setError('Add at least one prize.');
      prizes.sort((a, b) => a.startRank - b.startRank);
      // The dates are only sent when they were changed, because the fields know no seconds.
      Object.assign(row, { event_type: f.type, prizes }, !e || f.start !== field(new Date(e.start_time)) ? { start_time: start.toISOString() } : {}, !e || f.end !== field(new Date(e.end_time)) ? { end_time: end.toISOString() } : {});
      if (!e && !(await confirmAction({ title: 'Publish this event?', message: 'Users and influencers are told about it at once.', details: [['Event', f.title.trim()], ['Prizes', nrt(total)]], confirmLabel: 'Publish' }))) return;
    }
    setBusy(true);
    const { data, error: bad } = await (e ? supabase.from('leaderboard_events').update(row).eq('id', e.id).select('id') : supabase.from('leaderboard_events').insert(row).select('id'));
    setBusy(false);
    if (bad || !data?.length) return setError(bad?.message || 'Nothing was changed. Refresh the page and try again.');
    showToast(e ? 'Changes saved.' : 'Event published.', 'success'); saved();
  };
  return <form className="space-y-4" noValidate onSubmit={submit}>
    {paid && <Note tone="plain">The prizes were paid, so only the text can be changed.</Note>}
    <div><label className={ui.label} htmlFor="l-t">Name</label><input id="l-t" data-autofocus maxLength={80} className={ui.input} value={f.title} onChange={set('title')} /></div>
    <div><label className={ui.label} htmlFor="l-d">What people read about it</label><textarea id="l-d" rows={3} maxLength={500} className={`${ui.input} py-3`} value={f.description} onChange={set('description')} /></div>
    {!paid && <>
      <div><label className={ui.label} htmlFor="l-k">Ranked by</label><select id="l-k" className={ui.input} value={f.type} onChange={set('type')}>{Object.entries(TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><p className="text-xs text-text-secondary mt-1.5">{HOW_TO_RANK[f.type as keyof typeof HOW_TO_RANK]}</p></div>
      <div className="grid sm:grid-cols-2 gap-3"><div><label className={ui.label} htmlFor="l-s">Starts, your time</label><input id="l-s" type="datetime-local" className={ui.input} value={f.start} onChange={set('start')} /></div><div><label className={ui.label} htmlFor="l-e">Ends, your time</label><input id="l-e" type="datetime-local" className={ui.input} value={f.end} onChange={set('end')} /></div></div>
      <fieldset><legend className="font-bold">Prizes</legend><div className="space-y-3 mt-2">{tiers.map((t, i) => (
        <div key={i} className="grid grid-cols-[1fr_1fr_1.6fr_auto] gap-2 items-end">
          {([['from', 'From rank'], ['to', 'To rank'], ['reward', 'NRT each']] as const).map(([k, l]) => <div key={k}><label className={ui.label} htmlFor={`l-${k}-${i}`}>{l}</label><input id={`l-${k}-${i}`} inputMode={k === 'reward' ? 'decimal' : 'numeric'} className={ui.input} value={t[k]} onChange={x => tier(i, k, x.target.value)} /></div>)}
          <button type="button" className={`${ui.soft} !px-3`} aria-label={`Remove prize ${i + 1}`} disabled={tiers.length === 1} onClick={() => setTiers(a => a.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
        </div>))}</div>
        <div className="flex flex-wrap items-center justify-between gap-3 mt-3"><button type="button" className={btn.soft} disabled={tiers.length >= 20} onClick={() => setTiers(a => { const next = String((Number(a.at(-1)?.to) || 0) + 1); return [...a, { from: next, to: next, reward: '' }]; })}><Plus size={16} aria-hidden="true" />Add a prize</button><p className="text-sm">All prizes: <b>{nrt(total)}</b></p></div></fieldset>
    </>}
    {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
    <div className="flex gap-2 justify-end"><button type="button" className={btn.soft} onClick={close}>Cancel</button><button className={btn.strong} disabled={busy}>{busy ? 'Saving' : e ? 'Save' : 'Publish'}</button></div>
  </form>;
}
