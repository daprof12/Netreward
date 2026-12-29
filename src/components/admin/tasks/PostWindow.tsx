import { useState, type FormEvent } from 'react';
import { ExternalLink } from 'lucide-react';
import { btn, Facts, Note, Tag, Two } from '@/components/admin/list';
import { countryOf, sum } from '@/lib/adminList';
import { confirmAction } from '@/lib/confirm';
import { channelName } from '@/lib/creatorTasks';
import { webLink } from '@/lib/links';
import { supabase } from '@/lib/supabase';
import { message, nrt, ui, when } from '@/lib/treasury';
import { useToastStore } from '@/stores/useToastStore';
import { METRICS, name, POST, toPay, withResults, type Paid, type Post, type Task } from './shared';

const REASONS = ['The post does not follow the brief.', 'The link does not open.', 'The post is private or was deleted.', 'The post is on another channel than you chose.'];
const NOTHING: Record<string, string> = {
  condition_not_enabled: 'Rewards for inviting influencers are switched off in Rewards & Fees.', invalid_reward_type: 'This kind of reward does not exist.', zero_reward: 'The amount for this reward is 0 in Rewards & Fees.',
  task_not_approved: 'Approve the post first.', no_referrer: 'Nobody invited this influencer.', already_paid: 'This was already paid.',
};
const KINDS = [['base', 'Post'], ['24h', '24 hours'], ['7d', '7 days']] as const;
const Out = ({ url, children }: { url: string | null; children: string }) => { const to = webLink(url); return to ? <a href={to} target="_blank" rel="noopener noreferrer nofollow" className={btn.soft}>{children}<ExternalLink size={15} aria-hidden="true" /></a> : null; };

export default function PostWindow({ p, task, paid, reload }: { p: Post; task?: Task; paid: Paid[]; reload: () => Promise<void> }) {
  const { showToast } = useToastStore();
  const [why, setWhy] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [r, setR] = useState<Record<string, string>>(Object.fromEntries(METRICS.map(([k]) => [k, String(p[k] ?? 0)])));
  const has = (k: string) => paid.some(x => x.kind === k), results = Object.fromEntries(METRICS.map(([k]) => [k, Number(r[k])])), changed = METRICS.some(([k]) => results[k] !== Number(p[k] ?? 0));
  const run = async (what: () => Promise<string>) => { setBusy(true); setError(''); try { showToast(await what(), 'success'); } catch (e) { setError(message(e)); } finally { setBusy(false); await reload(); } };
  /** Only changes the post when it still is what this window shows. */
  const save = async (row: object) => {
    const { data, error: e } = await supabase.from('earning_task_enrollments').update(row).eq('id', p.id).eq('status', p.status).select('id');
    if (e) throw e;
    if (!data?.length) throw new Error('This post was changed by someone else. Look at it again.');
  };
  const approve = () => run(async () => { await save({ status: 'approved', reviewed_at: new Date().toISOString() }); return 'Approved. The influencer was told.'; });
  const refuse = async () => {
    if (why.trim().length < 5) return setError('Write a reason. The influencer reads it and can send the post again.');
    if (await confirmAction({ title: 'Refuse this post?', message: 'The influencer reads your reason and can send the post again.', confirmLabel: 'Refuse', danger: true })) await run(async () => { await save({ status: 'rejected', reviewed_at: new Date().toISOString(), review_note: why.trim() }); setWhy(''); return 'Refused. The influencer was told why.'; });
  };
  const pay = async (kind: Paid['kind'], amount: number) => {
    if (changed && kind === 'base') return setError('Save the results first, because they change the amount.');
    if (await confirmAction({ title: 'Pay this influencer?', message: 'The NRT leaves the treasury and cannot be taken back.', confirmLabel: 'Pay', details: [['To', name(p)], ['Amount', nrt(amount)], ['For', kind === 'base' ? 'The post' : `The ${kind} bonus`]] }))
      await run(async () => { const { data, error: e } = await supabase.rpc('pay_earning_task', { p_enrollment_id: p.id, p_kind: kind }); if (e) throw e; return `${nrt(Number(data))} paid.`; });
  };
  const invite = async (kind: Paid['kind']) => {
    if (await confirmAction({ title: 'Reward the person who invited this influencer?', message: 'The amount is the one set in Rewards & Fees. It is paid from the treasury once.', confirmLabel: 'Pay' }))
      await run(async () => { const { data, error: e } = await supabase.rpc('process_influencer_referral_reward', { p_influencer_id: p.user_id, p_task_id: p.task_id, p_reward_type: kind }); if (e) throw e; if (!data?.success) throw new Error(`Nothing was paid. ${NOTHING[data?.reason] ?? ''}`); return 'The person who invited them was paid.'; });
  };
  const saveResults = (e: FormEvent) => {
    e.preventDefault();
    if (METRICS.some(([k]) => !Number.isInteger(results[k]) || results[k] < 0 || results[k] > 2e9)) return setError('Write whole numbers, 0 or more.');
    void run(async () => { await save({ ...results, ...(p.status === 'paid' || !task ? {} : { nrt_earned: withResults(task, results) }) }); return 'Results saved.'; });
  };
  const seen = p.status === 'approved' || p.status === 'paid';
  return <>
    <div className="flex items-center justify-between gap-3"><Two top={name(p)} under={p.person?.email} /><Tag tone={POST[p.status]?.[1] ?? 'plain'}>{POST[p.status]?.[0] ?? p.status}</Tag></div>
    <Facts rows={[['Task', task?.title], ['Channel', p.promotion_channel && channelName(p.promotion_channel)], ['Country', countryOf(p.country || p.person?.country)], ['Joined', when(p.enrolled_at)], ['Post sent', p.submitted_at && when(p.submitted_at)], ['Decided', p.reviewed_at && when(p.reviewed_at)], ['Reason', p.status === 'rejected' && (p.review_note || 'None written')], ['Paid so far', paid.length > 0 && nrt(sum(paid, x => x.amount_nrt))]]} />
    <div className="flex flex-wrap gap-2"><Out url={p.submission_url}>Open the post</Out><Out url={p.channel_link}>Open the channel</Out></div>
    {p.submission_url && !webLink(p.submission_url) && <Note>The link to the post is not a web address: {p.submission_url}</Note>}
    {p.status === 'enrolled' && <Note tone="plain">The influencer has not sent a post yet.</Note>}
    {p.status === 'submitted' && <button className={`${btn.good} w-full`} disabled={busy} onClick={approve}>Approve the post</button>}
    {p.status === 'approved' && <button className={`${btn.good} w-full`} disabled={busy} onClick={() => pay('base', toPay(p, task))}>{busy ? 'Working' : `Pay ${nrt(toPay(p, task))}`}</button>}
    {(p.status === 'submitted' || p.status === 'approved') && <section className="border-t border-glass-border pt-4 space-y-3"><h3 className="font-bold">Or refuse it</h3>
      <div><label className={ui.label} htmlFor="p-why">Reason, the influencer reads it</label><textarea id="p-why" rows={2} maxLength={500} className={`${ui.input} py-3`} value={why} onChange={e => { setWhy(e.target.value); setError(''); }} /></div>
      <div className="flex flex-wrap gap-2">{REASONS.map(x => <button key={x} type="button" className="min-h-10 px-3 rounded-lg border border-glass-border text-xs text-left hover:bg-bg-secondary" onClick={() => { setWhy(x); setError(''); }}>{x}</button>)}</div>
      <button className={btn.bad} disabled={busy} onClick={refuse}>Refuse</button></section>}
    {seen && <form className="border-t border-glass-border pt-4 space-y-3" noValidate onSubmit={saveResults}><h3 className="font-bold">Results of the post</h3>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{METRICS.map(([k, l]) => <div key={k}><label className={ui.label} htmlFor={`p-${k}`}>{l}</label><input id={`p-${k}`} inputMode="numeric" className={ui.input} value={r[k]} onChange={e => { setR(o => ({ ...o, [k]: e.target.value })); setError(''); }} /></div>)}</div>
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm">{p.status === 'paid' ? 'The amount is final, because it was paid.' : task && <>Pays <b>{nrt(withResults(task, results))}</b></>}</p><button className={btn.soft} disabled={busy || !changed}>Save results</button></div></form>}
    {p.status === 'paid' && task && KINDS.slice(1).some(([k]) => Number(k === '24h' ? task.bonus_24h_nrt : task.bonus_7d_nrt) > 0) && <section className="border-t border-glass-border pt-4 space-y-3"><h3 className="font-bold">Bonuses</h3><p className="text-sm text-text-secondary">Pay these only when the post is still online after that time.</p>
      <div className="flex flex-wrap items-center gap-2">{KINDS.slice(1).map(([k, l]) => { const a = Number((k === '24h' ? task.bonus_24h_nrt : task.bonus_7d_nrt) ?? 0); return a > 0 && (has(k) ? <Tag key={k} tone="good">{l} bonus paid</Tag> : <button key={k} className={btn.good} disabled={busy} onClick={() => pay(k, a)}>{l}: pay {nrt(a)}</button>); })}</div></section>}
    {seen && <section className="border-t border-glass-border pt-4 space-y-3"><h3 className="font-bold">Reward the person who invited them</h3><div className="flex flex-wrap gap-2">{KINDS.map(([k, l]) => <button key={k} className={btn.soft} disabled={busy} onClick={() => invite(k)}>{l}</button>)}</div></section>}
    {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
  </>;
}
