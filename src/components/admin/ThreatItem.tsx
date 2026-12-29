import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Ban, Check, EyeOff, LogOut, RotateCcw, ShieldAlert, UserX } from 'lucide-react';
import { useCanOpen } from '@/stores/useAdminAccess';
import { useAuthStore } from '@/stores/useAuthStore';
import { ago, browserName, kindOf, when, type Security, type Threat } from '@/lib/security';

const btn = 'inline-flex items-center justify-center gap-2 min-h-11 px-3.5 rounded-xl text-sm font-bold disabled:opacity-50 transition-colors';
export const soft = `${btn} border border-glass-border bg-bg-secondary hover:bg-glass-border`;
export const strong = `${btn} bg-red-600 text-white hover:bg-red-700`;

interface Button { a: string; label: string; icon?: typeof Ban; go?: () => Promise<unknown>; to?: string }

/** One sign of an attack, in plain words, with the actions that fit it. `short` is for the dashboard. */
export default function ThreatItem({ t, s, short }: { t: Threat; s: Security; short?: boolean }) {
  const me = useAuthStore((x) => x.user?.id), mine = !!t.userId && t.userId === me, myIp = !!t.ip && t.ip === s.state?.myIp;
  const k = kindOf(t), canOpen = useCanOpen(), [all, setAll] = useState(false), high = t.level === 'high', busy = !!s.busy, done = t.status !== 'open', accounts = t.data.accounts ?? [];
  const buttons = k.actions.flatMap((a): Button[] => {
    if (a === 'block') return t.ip && !t.blocked && !myIp && !mine ? [{ a, label: 'Block address', icon: Ban, go: () => s.block(t.ip!, 24, t.title) }] : [];
    if (a === 'sign_out') return t.userId && !mine ? [{ a, label: 'Sign out', icon: LogOut, go: () => s.signOut(t.userId!, t.email ?? 'This account') }] : [];
    if (a === 'suspend') return t.userId && !t.isAdmin && t.userStatus !== 'suspended' ? [{ a, label: 'Suspend account', icon: UserX, go: () => s.suspend(t.userId!, t.email ?? 'This account') }] : [];
    return k.open && canOpen(k.open[1]) ? [{ a, label: k.open[0], to: k.open[1] }] : [];
  });
  return <li className={`rounded-xl border p-4 ${done ? 'border-glass-border' : high ? 'border-red-500/40 bg-red-500/5' : 'border-amber-500/40 bg-amber-500/5'}`}>
    <div className="flex gap-3">
      <span className={`shrink-0 mt-0.5 ${done ? 'text-text-secondary' : high ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}`}>{high ? <ShieldAlert size={20} /> : <AlertTriangle size={20} />}</span>
      <div className="min-w-0 flex-1">
        <h3 className="font-bold text-sm">{t.title} {!done && <span className={`font-bold ${high ? 'text-red-700 dark:text-red-400' : 'text-amber-700 dark:text-amber-400'}`}>({high ? 'serious' : 'check'})</span>}</h3>
        <p className="text-sm mt-0.5 break-words">{k.means(t)}</p>
        <p className="text-xs text-text-secondary mt-1 break-words">{[t.ip && `Address ${t.ip}${t.blocked ? ', blocked' : ''}`, t.data.browser && browserName(t.data.browser), t.userStatus === 'suspended' && 'account suspended', `last seen ${ago(t.lastSeen)}`].filter(Boolean).join(' · ')}</p>
        {!short && !done && k.advice && <p className="text-sm text-text-secondary mt-2">{k.advice}</p>}
        {!done && (mine || myIp) && <p className="text-sm mt-2">{mine ? 'This is your own account. If it was you, press Done. If not, end that session under “Where admins are signed in” and change your password.' : 'This is the address you are using now, so you cannot block it.'}</p>}
        {done && <p className="text-xs text-text-secondary mt-1">{t.status === 'ignored' ? 'Ignored' : 'Closed'}{t.handledBy && ` by ${t.handledBy}`}{t.handledAt && `, ${when(t.handledAt)}`}{t.note && `: ${t.note}`}</p>}
        {!short && accounts.length > 0 && <div className="mt-2"><button className="text-sm font-bold underline min-h-9" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Hide the accounts' : `Show ${accounts.length} ${accounts.length === 1 ? 'account' : 'accounts'}`}</button>
          {all && <ul className="mt-1 divide-y divide-glass-border border border-glass-border rounded-xl bg-bg-card">{accounts.map((a) => <li key={a.id} className="flex flex-wrap items-center gap-2 px-3 py-1.5 text-sm"><span className="flex-1 min-w-40 break-all">{a.email}</span>{s.state?.suspended.some((x) => x.id === a.id) ? <span className="text-text-secondary text-xs">suspended</span> : <button disabled={busy} className="min-h-10 px-2 font-bold text-red-700 dark:text-red-400" onClick={() => void s.suspend(a.id, a.email)}>Suspend</button>}</li>)}</ul>}</div>}
        <div className="flex flex-wrap gap-2 mt-3">
          {done ? <button disabled={busy} className={soft} onClick={() => void s.reopen(t)}><RotateCcw size={16} />Open again</button> : <>
            {buttons.map((b, i) => b.to ? <Link key={b.a} to={b.to} className={soft}>{b.label}</Link> : <button key={b.a} disabled={busy} className={i === 0 && high ? strong : soft} onClick={() => void b.go?.()}>{b.icon && <b.icon size={16} />}{b.label}</button>)}
            <button disabled={busy} className={soft} onClick={() => void s.close(t)}><Check size={16} />Done</button>
            {!short && <button disabled={busy} className={soft} onClick={() => void s.ignore(t)}><EyeOff size={16} />Ignore</button>}</>}
        </div>
      </div>
    </div>
  </li>;
}
