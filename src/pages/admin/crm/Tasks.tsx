import { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Check, Phone } from 'lucide-react';
import { act, cardCls, db, inputCls, leadName, useLoad, when, type Activity } from './lib';
import { LeadView } from './Contacts';
import { Chips, Empty, Field, Pill, Problem, Side } from './ui';

/** Everything a person still has to do: calls, tasks and unanswered messages from the form. */
export default function Tasks() {
  const [view, setView] = useState<'all' | 'call' | 'reply' | 'task'>('all'), [open, setOpen] = useState<string | null>(null), [call, setCall] = useState<Activity | null>(null);
  const { data, error, reload } = useLoad<Activity[]>(() => db.from('crm_activities').select('*, crm_leads(*)').is('done_at', null).not('due_at', 'is', null).order('due_at').limit(300)); const n = (k: string) => data?.filter((a) => a.kind === k).length ?? 0, list = data?.filter((a) => view === 'all' || a.kind === view) ?? [];
  const done = async (a: Activity) => { await act(() => db.from('crm_activities').update({ done_at: new Date().toISOString() }).eq('id', a.id), 'Done.'); void reload(); };
  return <div className="space-y-4"><Chips label="Show" value={view} onChange={setView} options={[['all', 'Everything', data?.length ?? 0], ['call', 'Calls', n('call')], ['reply', 'Messages to answer', n('reply')], ['task', 'Tasks', n('task')]]} /><Problem text={error} retry={reload} />
    {data && !list.length && <Empty title="Nothing to do" text="Calls and tasks from campaigns and automations appear here, and messages people send through the contact form." />}
    <ul className="space-y-2">{list.map((a) => { const late = +new Date(a.due_at!) < Date.now() - 864e5, l = a.crm_leads!; return <li key={a.id} className={`${cardCls} p-4 flex flex-wrap items-center gap-3`}><div className="flex-1 min-w-56"><div className="flex flex-wrap gap-2 items-center"><Pill tone={a.kind === 'call' ? 'blue' : a.kind === 'reply' ? 'amber' : 'gray'}>{a.kind === 'reply' ? 'Message' : a.kind === 'call' ? 'Call' : 'Task'}</Pill>{late && <Pill tone="red">Late</Pill>}<span className="text-xs text-text-secondary">{when(a.due_at, true)}</span></div><p className="font-bold mt-1">{a.subject || 'To do'}</p>{a.kind === 'reply' && a.body && <p className="text-sm whitespace-pre-wrap line-clamp-3">{a.body}</p>}<button className="text-sm text-accent-primary font-bold min-h-9" onClick={() => setOpen(a.lead_id)}>{leadName(l)}</button></div>{a.kind === 'call' ? <button className="btn btn-primary" onClick={() => setCall(a)}><Phone size={16} />Start call</button> : <button className="btn btn-secondary" onClick={() => void done(a)}><Check size={16} />Done</button>}</li>; })}</ul>
    <AnimatePresence>{open && <LeadView key={open} id={open} onClose={() => { setOpen(null); void reload(); }} changed={() => {}} />}{call && <CallWindow key="call" a={call} onClose={() => { setCall(null); void reload(); }} />}</AnimatePresence></div>;
}
function CallWindow({ a, onClose }: { a: Activity; onClose: () => void }) {
  const [out, setOut] = useState(''), [note, setNote] = useState(''), [again, setAgain] = useState(''), [busy, setBusy] = useState(false), l = a.crm_leads!, may = l.call_ok && !l.do_not_contact;
  const save = async () => { setBusy(true); const now = new Date().toISOString(); const ok = await act(async () => {
      // A new row, so the automation notices the answer, and the open one is closed.
      const r = await db.from('crm_activities').insert({ lead_id: a.lead_id, kind: 'call', subject: a.subject, body: note.trim() || null, outcome: out, done_at: now }); if (r.error) throw r.error; const d = await db.from('crm_activities').delete().eq('id', a.id); if (d.error) throw d.error;
      if (again) { const t = await db.from('crm_activities').insert({ lead_id: a.lead_id, kind: 'call', subject: a.subject, body: a.body, due_at: new Date(again).toISOString() }); if (t.error) throw t.error; } if (out === 'interested' && ['new', 'contacted'].includes(l.stage)) { const s = await db.from('crm_leads').update({ stage: 'talking' }).eq('id', l.id); if (s.error) throw s.error; } }, 'Call saved.'); setBusy(false); if (ok) onClose(); };
  return <Side title={a.subject || `Call ${leadName(l)}`} onClose={onClose} busy={busy} foot={<button className="btn btn-primary" disabled={!out || busy} onClick={save}>Save the call</button>}>
    {may && l.phone ? <a href={`tel:${l.phone}`} className="btn btn-primary w-full text-lg"><Phone size={18} />{l.phone}</a> : <p role="alert" className="text-sm rounded-xl bg-red-500/10 border border-red-500/40 p-3">This person has not agreed to calls, or the number is missing.</p>}
    {a.body && <section><h3 className="font-bold mb-2">What to say</h3><p className="text-sm whitespace-pre-wrap bg-bg-secondary rounded-xl p-4 leading-relaxed">{a.body}</p></section>}
    <div><p className="text-xs font-bold text-text-secondary mb-1">How did it go?</p><Chips label="How did it go?" value={out} onChange={setOut} options={[['interested', 'Interested'], ['call_back', 'Call back'], ['no_answer', 'No answer'], ['not_interested', 'Not interested'], ['wrong_number', 'Wrong number']]} /></div>
    <Field label="Notes"><textarea rows={4} className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} /></Field>{(out === 'call_back' || out === 'no_answer') && <Field label="Call again on"><input type="datetime-local" className={inputCls} value={again} onChange={(e) => setAgain(e.target.value)} /></Field>}</Side>;
}
