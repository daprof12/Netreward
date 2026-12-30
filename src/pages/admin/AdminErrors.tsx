import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bug, Check, CheckCircle2, EyeOff, RefreshCw, RotateCcw } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { supabase } from '@/lib/supabase';
import { ago, when } from '@/lib/security';
import { useToastStore } from '@/stores/useToastStore';
import { useCanOpen } from '@/stores/useAdminAccess';
import { soft } from '@/components/admin/ThreatItem';
import { Select } from '@/components/ui/Field';

interface AppError {
  id: string; source: string; kind: string; level: 'high' | 'medium'; message: string; place: string; detail: { stack?: string; more?: string; device?: string; refs?: string[] };
  n: number; status: 'open' | 'resolved' | 'ignored'; version: string | null; firstSeen: string; lastSeen: string; handledAt: string | null; handledBy: string | null;
  day: number; people: number; who: { id: string; email: string }[];
}
interface Overview { timer: boolean; hours: { at: string; n: number }[]; people: number; errors: AppError[] }

const card = 'bg-bg-card border border-glass-border rounded-2xl';
const SOURCE: Record<string, string> = { web: 'Web app', desktop: 'Desktop app', phone: 'Phone app', extension: 'Extension', landing: 'Landing page', function: 'Server function', timer: 'Timer' };
/** What happened, in plain words. The message itself is for the person who repairs it. */
const WHAT: Record<string, string> = {
  crash: 'A page did not open. The person saw “Something went wrong”.', script: 'Something on the page did not work. The page itself stayed open.', request: 'The server refused or could not answer, so something is missing on the page.',
  function: 'A server function failed. What the person or partner asked for was not done.', timer: 'Work that runs by itself did not run.', app: 'The program on the computer had an error outside the page.',
};
const FILTERS = [['open', 'Open'], ['resolved', 'Solved'], ['ignored', 'Ignored']] as const;
const count = (n: number, one: string, many: string) => `${Number(n).toLocaleString('en')} ${Number(n) === 1 ? one : many}`;
const rpc = async <T,>(name: string, args: object = {}) => { const { data, error } = await (supabase as any).rpc(name, args); if (error) throw error; return data as T; };

/** Errors that the apps, the server functions and the timers reported. The same ones are shown once. */
export default function AdminErrors() {
  const [d, setD] = useState<Overview | null>(null), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false), [show, setShow] = useState<AppError['status']>('open'), [source, setSource] = useState('');
  const toast = useToastStore((s) => s.showToast);
  const load = useCallback(async () => {
    try { setD(await rpc<Overview>('errors_overview')); setProblem(''); }
    catch (e: any) { setProblem(e?.code === 'PGRST202' ? 'This needs database script 52, which has not been run yet.' : e?.message || 'The errors could not be loaded.'); }
  }, []);
  useEffect(() => { void load(); const id = setInterval(() => { if (!document.hidden) void load(); }, 60000); return () => clearInterval(id); }, [load]);
  const act = async (action: 'resolve' | 'ignore' | 'reopen', e: AppError) => {
    setBusy(true);
    try { await rpc('errors_act', { p_action: action, p_ids: [e.id] }); toast({ resolve: 'Marked as solved. It opens again if it comes back.', ignore: 'Ignored. It stays quiet from now on.', reopen: 'Open again.' }[action], 'success'); await load(); }
    catch (x: any) { toast(x?.message || 'That did not work', 'danger'); } finally { setBusy(false); }
  };

  const failed = problem && <div role="alert" className="flex flex-wrap items-center gap-3 p-4 rounded-xl border border-red-500/40 bg-red-500/10 text-sm"><span className="flex-1">{problem}</span><button className="font-bold underline min-h-11" onClick={() => void load()}>Try again</button></div>;
  if (!d) return failed || <div className="space-y-3" aria-label="Loading">{[0, 1, 2].map((i) => <div key={i} className={`${card} h-24 animate-pulse`} />)}</div>;
  const open = d.errors.filter((e) => e.status === 'open'), high = open.filter((e) => e.level === 'high').length, today = d.hours.reduce((n, h) => n + Number(h.n), 0);
  const list = d.errors.filter((e) => e.status === show && (!source || e.source === source)), sources = [...new Set(d.errors.map((e) => e.source))];
  return <div className="space-y-5">
    {failed}
    <section className={`rounded-2xl p-5 flex flex-wrap items-center gap-4 border ${high ? 'bg-red-500/10 border-red-500/50' : open.length ? 'bg-amber-500/15 border-amber-500/40' : 'bg-emerald-500/10 border-emerald-500/40'}`}>
      {open.length ? <Bug size={32} className={high ? 'text-red-700 dark:text-red-400' : 'text-amber-700 dark:text-amber-400'} /> : <CheckCircle2 size={32} className="text-emerald-700 dark:text-emerald-400" />}
      <div className="flex-1 min-w-52"><h2 className="text-xl font-black">{high ? count(high, 'serious error', 'serious errors') : open.length ? count(open.length, 'error to look at', 'errors to look at') : 'No open errors'}</h2>
        <p className="text-sm text-text-secondary">{d.timer ? 'You get a message within 5 to 20 minutes when something serious breaks.' : 'The timer is not on, so messages are only sent while this page is open.'}</p></div>
      <button disabled={busy} className={soft} onClick={() => void load()}><RefreshCw size={16} />Check now</button>
    </section>

    <section className={`${card} p-5`} aria-label="Last 24 hours">
      <h3 className="font-bold">Last 24 hours</h3>
      <p className="text-sm text-text-secondary">{today ? `${count(today, 'time', 'times')}, ${count(d.people, 'signed-in person', 'signed-in people')} affected` : 'Nothing was reported.'}</p>
      {today > 0 && <div className="h-28 mt-4" role="img" aria-label={`Errors per hour, ${Math.max(...d.hours.map((h) => Number(h.n)))} in the busiest hour`}><ResponsiveContainer><BarChart data={d.hours.map((h) => ({ n: Number(h.n), at: new Date(h.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }))} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
        <XAxis dataKey="at" interval={5} padding={{ left: 14, right: 14 }} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} />
        <Tooltip cursor={{ fill: 'var(--glass-border)' }} contentStyle={{ borderRadius: 12, border: '1px solid var(--glass-border)', background: 'var(--bg-card)', color: 'var(--text-primary)' }} formatter={(v: any) => [v, 'Errors']} />
        <Bar dataKey="n" fill="var(--accent-primary)" radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
      </BarChart></ResponsiveContainer></div>}
    </section>

    <div className="flex flex-wrap gap-2">
      {FILTERS.map(([k, l]) => <button key={k} aria-pressed={show === k} onClick={() => setShow(k)} className={`min-h-11 px-4 rounded-xl text-sm font-bold border ${show === k ? 'bg-accent-primary text-white border-accent-primary' : 'border-glass-border bg-bg-card'}`}>{l} ({d.errors.filter((e) => e.status === k).length})</button>)}
      {sources.length > 1 && <Select aria-label="Which app" value={source} onChange={(e) => setSource(e.target.value)} className="font-bold sm:ml-auto"><option value="">All apps</option>{sources.map((s) => <option key={s} value={s}>{SOURCE[s] ?? s}</option>)}</Select>}
    </div>
    {list.length ? <ul className="space-y-3">{list.map((e) => <ErrorItem key={e.id} e={e} busy={busy} act={act} />)}</ul>
      : <div className={`${card} p-8 text-center text-sm text-text-secondary`}>{show === 'open' ? 'Nothing is broken that we know of. When a page, a payment message or a timer fails, you see it here.' : 'Nothing here yet.'}</div>}
  </div>;
}

function ErrorItem({ e, busy, act }: { e: AppError; busy: boolean; act: (a: 'resolve' | 'ignore' | 'reopen', e: AppError) => Promise<void> }) {
  const [more, setMore] = useState(false), canOpen = useCanOpen(), done = e.status !== 'open', high = e.level === 'high';
  const facts = ([['Version', e.version], ['Device', e.detail.device], ['More', e.detail.more], [e.detail.refs?.length === 1 ? 'Payment or message' : 'Payments or messages', e.detail.refs?.join('\n')]] as const).filter((x) => x[1]);
  return <li className={`rounded-xl border p-4 ${done ? 'border-glass-border' : high ? 'border-red-500/40 bg-red-500/5' : 'border-amber-500/40 bg-amber-500/5'}`}><div className="flex gap-3">
    <AlertTriangle size={20} className={`shrink-0 mt-0.5 ${done ? 'text-text-secondary' : high ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}`} />
    <div className="min-w-0 flex-1">
      <h3 className="font-bold text-sm break-words">{SOURCE[e.source] ?? e.source}{e.place && <>: <span className="break-all">{e.place}</span></>} {!done && <span className={high ? 'text-red-700 dark:text-red-400' : 'text-amber-700 dark:text-amber-400'}>({high ? 'serious' : 'check'})</span>}</h3>
      <p className="text-sm mt-0.5">{WHAT[e.kind]}</p>
      <p className="text-sm mt-2 font-mono break-words text-text-secondary">{e.message}</p>
      <p className="text-xs text-text-secondary mt-2">{[count(e.n, 'time', 'times'), Number(e.day) > 0 && `${Number(e.day).toLocaleString('en')} today`, e.people > 0 && count(e.people, 'person', 'people'), `last ${ago(e.lastSeen)}`, `first ${when(e.firstSeen)}`].filter(Boolean).join(' · ')}</p>
      {done && <p className="text-xs text-text-secondary mt-1">{e.status === 'ignored' ? 'Ignored' : 'Solved'}{e.handledBy && ` by ${e.handledBy}`}{e.handledAt && `, ${when(e.handledAt)}`}</p>}
      {facts.length + e.who.length > 0 || e.detail.stack ? <button className="text-sm font-bold underline min-h-11" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Hide details' : 'Details'}</button> : <div className="h-3" />}
      {more && <div className="space-y-3 text-sm mb-3">
        <dl className="grid sm:grid-cols-[8rem_1fr] gap-x-4 gap-y-1">{facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-text-secondary">{k}</dt><dd className="break-all whitespace-pre-line">{v}</dd></div>)}</dl>
        {e.who.length > 0 && <div><p className="text-text-secondary">Last people who met it</p><ul>{e.who.map((u) => <li key={u.id} className="break-all">{canOpen('/admin/users') ? <Link className="inline-flex items-center min-h-11 font-bold text-accent-primary" to={`/admin/users?q=${encodeURIComponent(u.id)}`}>{u.email}</Link> : u.email}</li>)}</ul></div>}
        {e.detail.stack && <pre tabIndex={0} aria-label="Where in the code" className="text-xs bg-bg-secondary rounded-xl p-3 overflow-auto max-h-64 whitespace-pre-wrap break-words">{e.detail.stack}</pre>}
      </div>}
      <div className="flex flex-wrap gap-2">{done ? <button disabled={busy} className={soft} onClick={() => void act('reopen', e)}><RotateCcw size={16} />Open again</button> : <>
        <button disabled={busy} className={soft} onClick={() => void act('resolve', e)}><Check size={16} />Solved</button><button disabled={busy} className={soft} onClick={() => void act('ignore', e)}><EyeOff size={16} />Ignore</button></>}</div>
    </div>
  </div></li>;
}
