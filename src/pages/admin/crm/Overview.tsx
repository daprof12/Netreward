import { ArrowRight, Play } from 'lucide-react';
import { act, CHANCE, db, server, SOURCES, STAGES, usd, useLoad } from './lib';
import { Empty, Problem, Stat } from './ui';
import type { Go } from '../AdminCRM';
import { Button } from '@/components/ui/Button';

interface O { stages: Record<string, { n: number; value: number }>; sources: Record<string, number>; contacts: number; new_week: number; todo: number; late: number; outbox: Record<string, number>; posts: Record<string, number>; running: number; automations: number; }
export default function Overview({ go }: { go: Go }) {
  const { data: o, error, reload } = useLoad<O>(() => db.rpc('crm_overview'));
  if (error) return <Problem text={error} retry={reload} />; if (!o) return <p className="text-sm text-text-secondary">Loading…</p>;
  const open = STAGES.filter(([k]) => !['won', 'lost'].includes(k)), max = Math.max(1, ...STAGES.map(([k]) => o.stages[k]?.n ?? 0)), value = open.reduce((s, [k]) => s + Number(o.stages[k]?.value ?? 0), 0), expected = open.reduce((s, [k]) => s + Number(o.stages[k]?.value ?? 0) * CHANCE[k], 0), src = Object.entries(o.sources).sort((a, b) => b[1] - a[1]);
  return <div className="space-y-5">
    <div className="stat-grid md:grid-cols-4">
      <Stat label="To do today" value={o.todo} note={o.late ? `${o.late} more than a day late` : 'Nothing is late'} onClick={() => go('tasks')} />
      <Stat label="New contacts, 7 days" value={o.new_week} note={`${o.contacts} in total`} onClick={() => go('contacts')} />
      <Stat label="Open deals" value={usd(value)} note={`${usd(expected)} expected, by stage`} onClick={() => go('pipeline')} />
      <Stat label="Posts to approve" value={(o.posts.draft ?? 0) + (o.posts.review ?? 0)} note={`${o.posts.scheduled ?? 0} scheduled, ${o.posts.published ?? 0} published`} onClick={() => go('studio')} />
    </div>
    {!o.contacts && <Empty title="No contacts yet" text="Add someone by hand, load a file, or bring in your NetReward partners. People who use the form on “Talk to us” appear here by themselves."><Button onClick={() => go('contacts')}>Add contacts</Button><Button variant="secondary" onClick={() => go('studio')}>Make a post</Button></Empty>}
    <div className="grid lg:grid-cols-2 gap-5">
      <section className="bg-bg-card border border-glass-border rounded-2xl p-5"><h2 className="font-bold mb-4">Sales stages</h2><div className="space-y-3">{STAGES.map(([k, l]) => { const s = o.stages[k]; return <button key={k} className="w-full pointer-coarse:min-h-11 grid grid-cols-[5.5rem_1fr_6rem] items-center gap-3 text-sm text-left" onClick={() => go('pipeline')}><span>{l}</span><span className="h-5 rounded bg-bg-secondary overflow-hidden"><span className={`block h-full rounded-r ${k === 'lost' ? 'bg-gray-400' : 'bg-accent-primary'}`} style={{ width: `${((s?.n ?? 0) / max) * 100}%` }} /></span><span className="font-bold tabular-nums">{s?.n ?? 0}<span className="font-normal text-text-secondary"> · {usd(s?.value ?? 0)}</span></span></button>; })}</div></section>
      <section className="bg-bg-card border border-glass-border rounded-2xl p-5"><h2 className="font-bold mb-4">Where contacts come from</h2>{src.length ? <ul className="space-y-3">{src.map(([k, n]) => <li key={k} className="grid grid-cols-[9rem_1fr_2.5rem] items-center gap-3 text-sm"><span>{SOURCES[k] ?? k}</span><span className="h-5 rounded bg-bg-secondary overflow-hidden"><span className="block h-full rounded-r bg-accent-primary" style={{ width: `${(n / Math.max(...src.map((x) => x[1]))) * 100}%` }} /></span><b className="tabular-nums">{n}</b></li>)}</ul> : <p className="text-sm text-text-secondary">You will see here whether posts, the website or your own work bring the most contacts.</p>}<button className="mt-5 text-sm font-bold text-accent-primary inline-flex items-center gap-1 min-h-11" onClick={() => go('results')}>See results per post <ArrowRight size={14} /></button></section>
    </div>
    <section className="bg-bg-card border border-glass-border rounded-2xl p-5 flex flex-wrap items-center gap-4"><div className="flex-1 min-w-60"><h2 className="font-bold">Automatic work</h2><p className="text-sm text-text-secondary mt-1">{o.automations} automations are on, {o.running} contacts are in one. Messages in 30 days: {o.outbox.sent ?? 0} sent, {o.outbox.waiting ?? 0} waiting, {o.outbox.failed ?? 0} failed, {o.outbox.skipped ?? 0} skipped.</p></div>
      <Button variant="secondary" onClick={async () => { await act(async () => { try { await server('crm-worker', {}); } catch (e) { const r = await db.rpc('crm_run_now'); if (r.error) throw r.error; throw new Error(`The automations moved on, but nothing was sent: ${(e as Error).message}`); } }, 'Done. Due messages and posts were handled.'); void reload(); }}><Play size={16} />Run now</Button></section>
  </div>;
}
