import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Mail, RefreshCw, Send } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { ago, when } from '@/lib/security';
import { confirmAction } from '@/lib/confirm';
import { useToastStore } from '@/stores/useToastStore';
import { soft } from '@/components/admin/ThreatItem';
import { Select } from '@/components/ui/Field';

interface Overview {
  on: boolean; changedAt: string | null; changedBy: string | null; timer: boolean; address: boolean; waiting: number; week: number;
  day: Partial<Record<'sent' | 'failed' | 'expired' | 'stopped', number>>;
  problems: { id: string; to: string; kind: string; status: string; error: string | null; at: string }[];
}
interface Status { missing: string[]; from: string; site: string; support: string; kinds: { id: string; name: string }[] }

const card = 'bg-bg-card border border-glass-border rounded-2xl';
const NEEDS: Record<string, string> = { RESEND_API_KEY: 'The key of the email service (Resend)', ACCOUNT_FROM_EMAIL: 'The address the emails come from', APP_URL: 'The address of the app, for the buttons in the emails' };
const STATE: Record<string, string> = { failed: 'Could not be sent', expired: 'Waited too long, so it was not sent', waiting: 'We try again' };

async function ask<T>(body: object): Promise<T> {
  const { data, error } = await supabase.functions.invoke('account-emails', { body });
  if (!error) return data as T;
  const said = await (error as any).context?.json?.().catch(() => null);
  throw new Error(said?.error || 'The email sender did not answer.');
}
const rpc = async <T,>(name: string, args: object = {}) => { const { data, error } = await (supabase as any).rpc(name, args); if (error) throw error; return data as T; };

/** Emails about security, money and daily work: on or off, what is missing, what went wrong, and how each one looks. */
export default function AdminEmails() {
  const [d, setD] = useState<Overview | null>(null), [st, setSt] = useState<Status | null>(null), [problem, setProblem] = useState(''), [sender, setSender] = useState(''), [busy, setBusy] = useState(false);
  const [kind, setKind] = useState('signin'), [mail, setMail] = useState<{ subject: string; html: string } | null>(null);
  const toast = useToastStore((s) => s.showToast);
  const [limit, setLimit] = useState<{ limit: number; room: number } | null>(null), [wanted, setWanted] = useState('');
  const load = useCallback(async () => {
    await Promise.all([
      rpc<{ limit: number; room: number }>('account_emails_limits').then(setLimit, () => setLimit(null)), // needs script 54
      rpc<Overview>('account_emails_overview').then((o) => { setD(o); setProblem(''); }, (e) => setProblem(e?.code === 'PGRST202' ? 'This needs database script 53, which has not been run yet.' : e?.message || 'The emails could not be loaded.')),
      ask<Status>({ action: 'status' }).then((s) => { setSt(s); setSender(''); }, (e) => setSender(e.message)),
    ]);
  }, []);
  useEffect(() => { void load(); const id = setInterval(() => { if (!document.hidden) void load(); }, 60000); return () => clearInterval(id); }, [load]);
  useEffect(() => { let here = true; setMail(null); ask<{ subject: string; html: string }>({ action: 'preview', kind }).then((m) => { if (here) setMail(m); }, () => {}); return () => { here = false; }; }, [kind]);

  const run = async (f: () => Promise<unknown>, done: string) => { setBusy(true); try { await f(); toast(done, 'success'); await load(); } catch (e: any) { toast(e?.message || 'That did not work', 'danger'); } finally { setBusy(false); } };
  const turn = async (on: boolean) => {
    if (!(await confirmAction({ title: on ? 'Switch the emails on?' : 'Switch the emails off?', message: on ? 'From now on people get an email when somebody signs in from a new device, changes their password or bank account, or withdraws NRT. New members get a welcome, members a weekly summary, and admins a daily list of waiting work.' : 'Nobody hears by email about sign-ins, new passwords or withdrawals until you switch it on again. Emails that still wait are not sent.', confirmLabel: on ? 'Switch on' : 'Switch off', danger: !on }))) return;
    await run(() => rpc('account_emails_switch', { p_on: on }), on ? 'The emails are on.' : 'The emails are off.');
  };

  if (!d) return problem ? <div role="alert" className="flex flex-wrap items-center gap-3 p-4 rounded-xl border border-red-500/40 bg-red-500/10 text-sm"><span className="flex-1">{problem}</span><button className="font-bold underline min-h-11" onClick={() => void load()}>Try again</button></div>
    : <div className="space-y-3" aria-label="Loading">{[0, 1, 2].map((i) => <div key={i} className={`${card} h-24 animate-pulse`} />)}</div>;
  const checks: [boolean, string][] = [...(st ? Object.entries(NEEDS).map(([k, l]) => [!st.missing.includes(k), l] as [boolean, string]) : []), [d.timer, 'The timer that starts the sender'], [d.address, 'The address of the sender']];
  const ready = !!st && checks.every((c) => c[0]), bad = (d.day.failed ?? 0) + (d.day.expired ?? 0);
  return <div className="space-y-5">
    <section className={`rounded-2xl p-5 flex flex-wrap items-center gap-4 border ${!d.on ? 'bg-bg-card border-glass-border' : ready && !bad ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-amber-500/15 border-amber-500/40'}`}>
      <Mail size={32} className={!d.on ? 'text-text-secondary' : ready && !bad ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'} />
      <div className="flex-1 min-w-52"><h2 className="text-xl font-black">{d.on ? 'Security and money emails are on' : 'Security and money emails are off'}</h2>
        <p className="text-sm text-text-secondary">{d.on ? `${(d.day.sent ?? 0).toLocaleString('en')} sent today, ${d.week.toLocaleString('en')} this week, ${d.waiting.toLocaleString('en')} waiting` : 'Nobody gets these emails now.'}{d.changedAt && ` · switched ${d.on ? 'on' : 'off'} ${ago(d.changedAt)}${d.changedBy ? ` by ${d.changedBy}` : ''}`}</p></div>
      <button disabled={busy} className={soft} onClick={() => void load()}><RefreshCw size={16} />Check now</button>
      <button disabled={busy || (!d.on && !ready)} className={d.on ? soft : 'btn btn-primary min-h-11 disabled:opacity-50'} onClick={() => void turn(!d.on)}>{d.on ? 'Switch off' : 'Switch on'}</button>
    </section>
    {problem && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{problem}</p>}

    <div className="grid lg:grid-cols-[20rem_1fr] gap-5 items-start">
      <div className="space-y-5 min-w-0">
        <section className={`${card} p-5`}><h3 className="font-bold">What it needs</h3>
          {sender ? <p className="text-sm mt-2">{sender} The function account-emails may not be online yet.</p> : !st && <p className="text-sm text-text-secondary mt-2">Checking…</p>}
          <ul className="space-y-3 mt-3">{checks.map(([ok, l]) => <li key={l} className="flex gap-2.5 text-sm">{ok ? <CheckCircle2 size={18} aria-label="In order" className="shrink-0 mt-px text-emerald-600 dark:text-emerald-400" /> : <AlertTriangle size={18} aria-label="Missing" className="shrink-0 mt-px text-amber-600 dark:text-amber-400" />}<span>{l}</span></li>)}</ul>
          {!!st?.missing.length && <p className="text-sm text-text-secondary mt-3">The owner sets the missing ones in Supabase, Edge Functions, Secrets: {st.missing.join(', ')}.</p>}
          {st?.from && <p className="text-sm text-text-secondary mt-3 break-words">Sent from {st.from}. {st.support ? `Answers go to ${st.support}.` : 'There is no support address yet. Somebody who is locked out cannot write to you, so set SUPPORT_EMAIL too.'}</p>}
        </section>
        {limit && <section className={`${card} p-5`}><h3 className="font-bold">Emails per day</h3><p className="text-sm text-text-secondary mt-1">Set this to what your plan at the email service allows. 30% is kept for security and withdrawals. The CRM and the weekly summary share the rest: {limit.room.toLocaleString('en')} more now.</p>
          <form className="flex gap-2 mt-3" onSubmit={(e) => { e.preventDefault(); void run(() => rpc('account_emails_day_limit', { p_limit: Number(wanted) }), 'Saved.').then(() => setWanted('')); }}><input aria-label="Emails per day" type="number" min={10} max={1000000} className="field" value={wanted || limit.limit} onChange={(e) => setWanted(e.target.value)} /><button className={soft} disabled={busy || !wanted || Number(wanted) === limit.limit}>Save</button></form></section>}
        {d.problems.length > 0 && <section className={`${card} p-5`}><h3 className="font-bold">Not sent</h3>
          <ul className="divide-y divide-glass-border mt-2">{d.problems.map((p) => <li key={p.id} className="py-3 text-sm"><b className="break-all">{p.to}</b><p>{st?.kinds.find((k) => k.id === p.kind)?.name ?? p.kind}. {STATE[p.status]}.</p><p className="text-xs text-text-secondary break-words">{when(p.at)}{p.error && ` · ${p.error}`}</p></li>)}</ul></section>}
      </div>
      <section className={`${card} p-5 min-w-0`}>
        <div className="flex flex-wrap items-end gap-3"><div className="flex-1 min-w-48"><label htmlFor="mail-kind" className="field-label">How it looks</label>
          <Select id="mail-kind" value={kind} onChange={(e) => setKind(e.target.value)}>{(st?.kinds ?? [{ id: 'signin', name: 'New sign-in' }]).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</Select></div>
          <button disabled={busy || !st || st.missing.length > 0} className={soft} onClick={() => void run(() => ask({ action: 'test', kind }), 'Sent. Look in your own inbox.')}><Send size={16} />Send it to me</button></div>
        {mail ? <><p className="text-sm mt-4 break-words"><span className="text-text-secondary">Subject:</span> <b>{mail.subject}</b></p><iframe title="How the email looks" sandbox="" srcDoc={mail.html.replace(/https?:\/\/[^"]+(\/icons\/icon-192\.png)/, (all, file) => (location.protocol.startsWith('http') ? location.origin + file : all))} className="w-full h-[640px] mt-3 rounded-xl border border-glass-border bg-white" /></>
          : <div className="h-[640px] mt-4 rounded-xl bg-bg-secondary grid place-items-center text-sm text-text-secondary">{sender ? 'No preview without the sender.' : 'Loading…'}</div>}
      </section>
    </div>
  </div>;
}
