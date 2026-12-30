import { useState } from 'react';
import { X } from 'lucide-react';
import { db, inputCls, KINDS, useLoad, type Purpose } from './lib';
import { Pill } from './ui';
import type { Rules } from './Campaigns';

interface Person { id: string; name: string; email: string | null; kind: string; account: boolean; no: string | null }
const MOST = 500;
const useWait = () => { const [q, setQ] = useState(''), [late, setLate] = useState(''), [timer, setTimer] = useState(0); return { q, late, type: (v: string) => { setQ(v); clearTimeout(timer); setTimer(window.setTimeout(() => setLate(v), 300)); } }; };

/** Choose exactly who gets a message, from all users and leads. */
export function PeoplePicker({ ids, set, channel, purpose }: { ids: string[]; set: (ids: string[]) => void; channel: string; purpose: Purpose }) {
  const { q, late, type } = useWait(), args = { p_channel: channel, p_purpose: purpose };
  const { data: found } = useLoad<Person[]>(() => db.rpc('crm_people', { p_rules: {}, p_search: late, p_limit: 20, ...args }), [late, channel, purpose]);
  const { data: mine } = useLoad<Person[]>(() => db.rpc('crm_people', { p_rules: { ids }, p_limit: MOST, ...args }), [ids.join(), channel, purpose]);
  const name = (id: string) => mine?.find((p) => p.id === id) ?? found?.find((p) => p.id === id);
  return <div className="space-y-3">
    {ids.length > 0 && <ul aria-label="Chosen people" className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto">{ids.map((id) => { const p = name(id); return <li key={id} className={`inline-flex items-center rounded-xl border pl-3 text-sm max-w-full ${p?.no ? 'border-amber-500/40 bg-amber-500/10' : 'border-glass-border bg-bg-secondary'}`}><span className="truncate">{p?.name ?? '…'}{p?.no && <span className="text-xs text-text-secondary">: {p.no.toLowerCase()}</span>}</span><button type="button" aria-label={`Leave out ${p?.name ?? 'this person'}`} className="w-11 h-11 grid place-items-center shrink-0" onClick={() => set(ids.filter((x) => x !== id))}><X size={14} /></button></li>; })}</ul>}
    <input type="search" aria-label="Search users and leads" className={inputCls} placeholder="Search users and leads by name, email or phone" value={q} onChange={(e) => type(e.target.value)} />
    <ul aria-label="Users and leads" className="max-h-72 overflow-y-auto divide-y divide-glass-border rounded-xl border border-glass-border">{found?.map((p) => <li key={p.id}><label className="flex items-center gap-3 px-3 py-2 min-h-11 cursor-pointer hover:bg-bg-secondary"><input type="checkbox" className="w-5 h-5 shrink-0" checked={ids.includes(p.id)} disabled={!ids.includes(p.id) && ids.length >= MOST} onChange={(e) => set(e.target.checked ? [...ids, p.id] : ids.filter((x) => x !== p.id))} /><span className="flex-1 min-w-0"><span className="block text-sm font-bold truncate">{p.name}</span><span className="block text-xs text-text-secondary truncate">{[p.email !== p.name && p.email, KINDS[p.kind], p.no].filter(Boolean).join(' · ')}</span></span><Pill tone={p.account ? 'green' : 'gray'}>{p.account ? 'User' : 'Lead'}</Pill></label></li>)}{found?.length === 0 && <li className="p-4 text-sm text-text-secondary">Nobody fits this search.</li>}</ul>
    {found?.length === 20 && <p className="text-xs text-text-secondary">These are the first 20. Search to find others. You can choose up to {MOST} people.</p>}
  </div>;
}

/** The names behind the numbers of a group. */
export function WhoList({ rules, channel, purpose }: { rules: Rules; channel: string; purpose: Purpose }) {
  const [open, setOpen] = useState(false), { data } = useLoad<Person[]>(() => (open ? db.rpc('crm_people', { p_rules: rules, p_channel: channel, p_purpose: purpose, p_limit: 100 }) : Promise.resolve({ data: null, error: null })), [open, JSON.stringify(rules), channel, purpose]);
  return <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}><summary className="cursor-pointer text-sm font-bold min-h-11 flex items-center">See who</summary><ul className="max-h-60 overflow-y-auto divide-y divide-glass-border text-sm">{data?.map((p) => <li key={p.id} className="py-2 flex gap-2"><span className="flex-1 min-w-0 truncate">{p.name}</span><span className="text-xs text-text-secondary">{p.no ?? 'gets it'}</span></li>)}</ul>{data?.length === 100 && <p className="text-xs text-text-secondary mt-2">The first 100 are shown.</p>}</details>;
}
