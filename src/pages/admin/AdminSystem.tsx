import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Activity, AlertTriangle, Bug, CheckCircle2, ClipboardList, Copy, ExternalLink, HardDrive, LogOut, RefreshCw, ShieldAlert, ShieldCheck, SlidersHorizontal, Snowflake, ToggleLeft, Wrench } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { supabase } from '@/lib/supabase';
import { useToastStore } from '@/stores/useToastStore';
import { ago, browserName, useSecurity, when, type Security, type SecurityState } from '@/lib/security';
import ThreatItem, { soft, strong } from '@/components/admin/ThreatItem';
import AdminSystemHealth from './AdminSystemHealth';
import AdminErrors from './AdminErrors';
import AdminAudit from './AdminAudit';
import AdminFeatures from './AdminFeatures';
import { Button } from '@/components/ui/Button';

const TABS = [['threats', 'Threats', ShieldAlert], ['errors', 'Errors', Bug], ['controls', 'Controls', SlidersHorizontal], ['backup', 'Backup', HardDrive], ['health', 'Health', Activity], ['features', 'Features', ToggleLeft], ['log', 'Audit log', ClipboardList]] as const;
const card = 'bg-bg-card border border-glass-border rounded-2xl', input = 'field', label = 'field-label';
const PROJECT = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1] ?? '_', BACKUPS = `https://supabase.com/dashboard/project/${PROJECT}/database/backups/scheduled`;

/** Security, emergency controls, backups, health and the audit log on one page. */
export default function AdminSystem() {
  const [asked] = useSearchParams();
  return asked.get('tab') === 'emails' ? <Navigate to="/admin/crm?tab=emails" replace /> : <SystemPage />; // the emails moved to the CRM
}
function SystemPage() {
  usePageTitle('Admin: Security & System');
  const [q, setQ] = useSearchParams(), tab = TABS.find((t) => t[0] === q.get('tab'))?.[0] ?? 'threats', s = useSecurity(), open = s.state?.threats.filter((t) => t.status === 'open').length ?? 0, needs = tab === 'threats' || tab === 'controls' || tab === 'backup';
  useEffect(() => { document.getElementById(`tab-${tab}`)?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [tab]);
  const nav = (e: React.KeyboardEvent) => { const i = TABS.findIndex((t) => t[0] === tab), n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1; if (TABS[n]) { setQ({ tab: TABS[n][0] }); document.getElementById(`tab-${TABS[n][0]}`)?.focus(); } };
  return <div className="max-w-7xl mx-auto space-y-5">
    <div><h1 className="text-2xl font-black">Security & System</h1><p className="text-sm text-text-secondary mt-1">See attacks and errors, act on them, and keep the app safe and running.</p></div>
    <div role="tablist" aria-label="Security and system" onKeyDown={nav} className="flex gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] border-b border-glass-border -mx-4 px-4 md:mx-0 md:px-0">{TABS.map(([k, l, I]) => <button key={k} id={`tab-${k}`} role="tab" aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} onClick={() => setQ({ tab: k })} className={`flex items-center gap-2 min-h-12 px-3 text-sm font-bold whitespace-nowrap border-b-2 ${tab === k ? 'border-accent-primary text-text-primary' : 'border-transparent text-text-secondary hover:text-text-primary'}`}><I size={16} />{l}{k === 'threats' && open > 0 && <span className="min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-xs grid place-items-center">{open}</span>}</button>)}</div>
    <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
      {needs && s.error && <div role="alert" className="mb-5 flex flex-wrap items-center gap-3 p-4 rounded-xl border border-red-500/40 bg-red-500/10 text-sm"><span className="flex-1">{s.error}</span><button className="font-bold underline min-h-11" onClick={() => void s.load()}>Try again</button></div>}
      {needs && !s.state && !s.error && <div className="space-y-3" aria-label="Loading">{[0, 1, 2].map((i) => <div key={i} className={`${card} h-24 animate-pulse`} />)}</div>}
      {tab === 'threats' && s.state && <Threats s={s} d={s.state} />}{tab === 'controls' && s.state && <Controls s={s} d={s.state} />}{tab === 'backup' && s.state && <Backup s={s} last={s.state.checks.lastBackup} />}{tab === 'errors' && <AdminErrors />}{tab === 'health' && <AdminSystemHealth />}{tab === 'features' && <AdminFeatures />}{tab === 'log' && <AdminAudit />}
    </div>
  </div>;
}

function Threats({ s, d }: { s: Security; d: SecurityState }) {
  const [old, setOld] = useState(false), open = d.threats.filter((t) => t.status === 'open'), handled = d.threats.filter((t) => t.status !== 'open'), high = open.filter((t) => t.level === 'high').length, list = old ? handled : open;
  return <div className="space-y-5">
    <section className={`rounded-2xl p-5 flex flex-wrap items-center gap-4 ${high ? 'bg-red-600 text-white' : open.length ? 'bg-amber-500/15 border border-amber-500/40' : 'bg-emerald-500/10 border border-emerald-500/40'}`}>
      {open.length ? <ShieldAlert size={34} /> : <ShieldCheck size={34} className="text-emerald-700 dark:text-emerald-400" />}
      <div className="flex-1 min-w-52"><h2 className="text-xl font-black">{high ? `${high} serious ${high === 1 ? 'threat' : 'threats'}` : open.length ? `${open.length} ${open.length === 1 ? 'thing' : 'things'} to check` : 'No signs of an attack'}</h2><p className="text-sm opacity-90">Checked {ago(d.scannedAt)}{d.checks.timer && ', and again every 5 minutes'}</p></div>
      <button disabled={!!s.busy} onClick={() => void s.scan()} className={high ? 'inline-flex items-center gap-2 min-h-11 px-4 rounded-xl bg-white text-red-700 font-bold text-sm' : soft}><RefreshCw size={16} className={s.busy === 'scan' ? 'animate-spin' : ''} />Check now</button>
    </section>
    <div className="grid xl:grid-cols-[1fr_22rem] gap-5 items-start">
      <section aria-label="Threats" className="space-y-3 min-w-0">
        <div className="flex gap-2">{([[false, `Open (${open.length})`], [true, `Handled (${handled.length})`]] as const).map(([v, l]) => <button key={l} aria-pressed={old === v} onClick={() => setOld(v)} className={`min-h-11 px-4 rounded-xl text-sm font-bold border ${old === v ? 'bg-accent-primary text-white border-accent-primary' : 'border-glass-border bg-bg-card'}`}>{l}</button>)}</div>
        {list.length ? <ul className="space-y-3">{list.map((t) => <ThreatItem key={t.id} t={t} s={s} />)}</ul> : <div className={`${card} p-8 text-center text-sm text-text-secondary`}>{old ? 'Nothing was handled yet.' : 'Nothing needs you. You see it here when many accounts come from one address, an admin signs in from a new network, a withdrawal looks odd, or usage reports look faked.'}</div>}
      </section>
      <div className="space-y-5"><Checks d={d} /></div>
    </div>
    <section className={card}><div className="p-5 border-b border-glass-border"><h2 className="font-bold">Where admins are signed in</h2><p className="text-sm text-text-secondary">End every session that you do not know.</p></div>
      <ul className="divide-y divide-glass-border">{d.adminSessions.map((x) => <li key={x.id} className="px-5 py-3 flex flex-wrap items-center gap-3 text-sm"><div className="flex-1 min-w-52"><b className="break-all">{x.email}</b><p className="text-xs text-text-secondary">{browserName(x.browser)} · {x.ip ?? 'no address'} · since {when(x.since)}, active {ago(x.active)}</p></div>{x.mine ? <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">This is you</span> : <button disabled={!!s.busy} className={soft} onClick={() => void s.endSession(x.id, x.email)}><LogOut size={16} />End session</button>}</li>)}</ul></section>
  </div>;
}

function Checks({ d }: { d: SecurityState }) {
  const c = d.checks, days = c.lastBackup ? (Date.now() - +new Date(c.lastBackup)) / 864e5 : Infinity;
  const list: { ok: boolean; text: string; more?: string; to?: [string, string] }[] = [
    { ok: !c.openTables.length, text: c.openTables.length ? `${c.openTables.length} tables have no access rules` : 'Every table has access rules', more: c.openTables.join(', ') },
    { ok: !c.openBuckets.length, text: c.openBuckets.length ? 'Private documents are open to everyone' : 'Identity documents are private', more: c.openBuckets.join(', ') },
    { ok: c.blocking, text: c.blocking ? 'Blocked addresses are refused' : 'Blocking addresses does not work yet' },
    { ok: c.timer, text: c.timer ? 'The check runs every 5 minutes' : 'The check only runs while this page is open' },
    { ok: days <= 7, text: c.lastBackup ? `Last backup ${ago(c.lastBackup)}` : 'No backup is written down here', to: ['Backup', '?tab=backup'] },
    { ok: c.owners >= 2, text: c.owners >= 2 ? `${c.owners} Owners` : 'Only one Owner', more: c.owners < 2 ? 'If this account is lost, nobody can manage admins.' : '', to: ['Admin Roles', '/admin/roles'] },
    { ok: c.adminsWithSecondStep >= c.admins, text: `${c.adminsWithSecondStep} of ${c.admins} admins use a second sign-in step`, more: c.adminsWithSecondStep < c.admins ? 'Everyone sets it up the next time they open the admin area.' : '' },
    ...(c.quietAdmins.length ? [{ ok: false, text: `${c.quietAdmins.length} ${c.quietAdmins.length === 1 ? 'admin has' : 'admins have'} not signed in for 60 days`, more: c.quietAdmins.join(', '), to: ['Admin Roles', '/admin/roles'] as [string, string] }] : []),
  ];
  return <section className={`${card} p-5`}><h2 className="font-bold">Protection</h2><p className="text-sm text-text-secondary mb-3">{list.filter((x) => x.ok).length} of {list.length} in order</p><ul className="space-y-3">{[...list].sort((a, b) => +a.ok - +b.ok).map((x) => <li key={x.text} className="flex gap-2.5 text-sm">{x.ok ? <CheckCircle2 size={18} aria-label="In order" className="shrink-0 mt-px text-emerald-600 dark:text-emerald-400" /> : <AlertTriangle size={18} aria-label="To do" className="shrink-0 mt-px text-amber-600 dark:text-amber-400" />}<div className="min-w-0"><p>{x.text}</p>{!x.ok && x.more && <p className="text-xs text-text-secondary break-words">{x.more}</p>}{!x.ok && x.to && <Link to={x.to[1]} className="inline-block py-3.5 text-xs font-bold underline">{x.to[0]}</Link>}</div></li>)}</ul></section>;
}

function Panel({ title, text, on, onText, icon: I, children }: { title: string; text: string; on: boolean; onText: string; icon: typeof Wrench; children: ReactNode }) {
  return <section className={`${card} p-5 flex flex-col gap-4 ${on ? '!border-red-500/50' : ''}`}><div className="flex gap-3"><span className={`w-11 h-11 rounded-xl grid place-items-center shrink-0 ${on ? 'bg-red-600 text-white' : 'bg-bg-secondary text-text-secondary'}`}><I size={20} /></span><div><h2 className="font-bold">{title}{on && <span className="text-red-700 dark:text-red-400"> {onText}</span>}</h2><p className="text-sm text-text-secondary">{text}</p></div></div>{children}</section>;
}
function Controls({ s, d }: { s: Security; d: SecurityState }) {
  const c = d.controls, off = c.maintenance_mode === 'true', frozen = c.token_frozen === 'true', busy = !!s.busy, [min, setMin] = useState(60), [msg, setMsg] = useState(c.maintenance_message || 'We are performing scheduled maintenance. Please check back soon.'), [ip, setIp] = useState(''), [hours, setHours] = useState(24), [why, setWhy] = useState('');
  return <div className="space-y-5"><div className="grid lg:grid-cols-3 gap-5">
      <Panel title="Maintenance" text="Everyone except admins sees a maintenance screen in the web app." on={off} onText="is on" icon={Wrench}>{off ? <p className="text-sm">{c.maintenance_end_time ? `The screen says it ends ${when(c.maintenance_end_time)}. You still have to end it here.` : 'No end time is shown to people.'}</p> : <><div><label className={label} htmlFor="m">Time shown to people</label><select id="m" className={input} value={min} onChange={(e) => setMin(Number(e.target.value))}>{[[15, '15 minutes'], [30, '30 minutes'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours'], [720, '12 hours'], [1440, '1 day'], [4320, '3 days']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div><div><label className={label} htmlFor="t">Message</label><textarea id="t" rows={3} maxLength={300} className={`${input} py-2.5`} value={msg} onChange={(e) => setMsg(e.target.value)} /></div></>}<button disabled={busy} className={`${off ? soft : strong} mt-auto w-full`} onClick={() => void s.maintenance(!off, min, msg.trim())}>{off ? 'End maintenance' : 'Turn on maintenance'}</button></Panel>
      <Panel title="NRT" text="A freeze stops withdrawals, payments, trades, claims and campaign funding. Card payments that were already made are still credited." on={frozen} onText="is frozen" icon={Snowflake}><button disabled={busy} className={`${frozen ? soft : strong} mt-auto w-full`} onClick={() => void s.freeze(!frozen)}>{frozen ? 'Unfreeze NRT' : 'Freeze NRT'}</button></Panel>
      <Panel title="Sessions" text="Ends every session except those of admins. Useful after a leak. Pages that are open can go on for up to one hour." on={false} onText="" icon={LogOut}><button disabled={busy} className={`${strong} mt-auto w-full`} onClick={() => void s.signOutAll()}>Sign everyone out</button></Panel>
    </div>
    <section className={`${card} p-5 space-y-4`}><div><h2 className="font-bold">Blocked addresses</h2><p className="text-sm text-text-secondary">A blocked address cannot load data or do anything in the app. It can still open the sign-in page.{d.myIp && ` Your address is ${d.myIp}.`}</p></div>
      <form className="grid sm:grid-cols-[1fr_9rem_1fr_auto] gap-3 items-end" onSubmit={async (e) => { e.preventDefault(); if (await s.block(ip.trim(), hours, why)) { setIp(''); setWhy(''); } }}><div><label className={label} htmlFor="ip">Address</label><input id="ip" required className={input} placeholder="203.0.113.7" value={ip} onChange={(e) => setIp(e.target.value)} /></div><div><label className={label} htmlFor="h">For</label><select id="h" className={input} value={hours} onChange={(e) => setHours(Number(e.target.value))}>{[[1, '1 hour'], [24, '1 day'], [168, '7 days'], [720, '30 days'], [2160, '90 days']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div><div><label className={label} htmlFor="w">Reason</label><input id="w" maxLength={200} className={input} value={why} onChange={(e) => setWhy(e.target.value)} /></div><button className={soft} disabled={busy || !ip.trim()}>Block</button></form>
      {d.blocked.length ? <ul className="divide-y divide-glass-border border-t border-glass-border">{d.blocked.map((b) => <li key={b.net} className="py-3 flex flex-wrap items-center gap-3 text-sm"><div className="flex-1 min-w-52"><b className="break-all">{b.net}</b><p className="text-xs text-text-secondary">{[b.reason, `until ${when(b.until)}`, b.by && `by ${b.by}`].filter(Boolean).join(' · ')}</p></div><button disabled={busy} className={soft} onClick={() => void s.unblock(b.net)}>Unblock</button></li>)}</ul> : <p className="text-sm text-text-secondary">No address is blocked.</p>}</section>
    <section className={`${card} p-5`}><h2 className="font-bold">Suspended accounts</h2>{d.suspended.length ? <ul className="divide-y divide-glass-border mt-2">{d.suspended.map((u) => <li key={u.id} className="py-3 flex flex-wrap items-center gap-3 text-sm"><b className="flex-1 min-w-52 break-all">{u.email}</b><button disabled={busy} className={soft} onClick={() => void s.restore(u.id, u.email)}>Restore</button></li>)}</ul> : <p className="text-sm text-text-secondary mt-1">No account is suspended.</p>}</section></div>;
}

const COMMAND = 'powershell -ExecutionPolicy Bypass -File security-fixes\\undo\\backup.ps1';
function Backup({ s, last }: { s: Security; last: string | null }) {
  const [list, setList] = useState<{ id: string; backup_id: string; created_at: string }[]>([]), [name, setName] = useState(''), late = !last || Date.now() - +new Date(last) > 7 * 864e5;
  useEffect(() => { void supabase.from('system_backups').select('id,backup_id,created_at').eq('status', 'recorded').order('created_at', { ascending: false }).limit(20).then(({ data }) => setList(data ?? [])); }, [last]);
  const copy = () => navigator.clipboard.writeText(COMMAND).then(() => useToastStore.getState().showToast('Copied.', 'success'), () => useToastStore.getState().showToast('Could not copy. Select the text instead.', 'danger'));
  return <div className="grid lg:grid-cols-2 gap-5 items-start">
    <section className={`${card} p-5 space-y-4 ${late ? '!border-amber-500/50' : ''}`}><div className="flex gap-3"><span className={`w-11 h-11 rounded-xl grid place-items-center shrink-0 ${late ? 'bg-amber-500/20 text-amber-700 dark:text-amber-400' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'}`}><HardDrive size={20} /></span><div><h2 className="font-bold">{last ? `Last backup ${ago(last)}` : 'No backup is written down here'}</h2><p className="text-sm text-text-secondary">{late ? 'Make one now, and then every week.' : 'Good. Make the next one within a week.'}</p></div></div>
      <ol className="list-decimal pl-5 space-y-3 text-sm"><li>On the computer with the project and Docker, open the project folder in a terminal and run:<div className="flex gap-2 mt-2"><code className="flex-1 bg-bg-secondary rounded-xl p-3 text-xs break-all">{COMMAND}</code><button aria-label="Copy the command" className={soft} onClick={() => void copy()}><Copy size={16} /></button></div></li><li>Wait for “Backup is ready”, then copy the folder to a second safe place. It holds personal data.</li><li>Write it down here, so every admin sees it.</li></ol>
      <form className="flex gap-2 items-end" onSubmit={async (e) => { e.preventDefault(); if (await s.recordBackup(name)) setName(''); }}><div className="flex-1"><label className={label} htmlFor="b">Name of the backup folder</label><input id="b" required maxLength={120} className={input} value={name} onChange={(e) => setName(e.target.value)} /></div><Button disabled={!!s.busy || !name.trim()}>Write down</Button></form></section>
    <div className="space-y-5"><section className={`${card} p-5`}><h2 className="font-bold">Written down</h2>{list.length ? <ul className="divide-y divide-glass-border mt-2">{list.map((b) => <li key={b.id} className="py-2.5 text-sm flex flex-wrap justify-between gap-2"><span className="break-all">{b.backup_id}</span><span className="text-text-secondary">{when(b.created_at)}</span></li>)}</ul> : <p className="text-sm text-text-secondary mt-1">Nothing yet.</p>}</section>
      <section className={`${card} p-5 space-y-3 text-sm`}><h2 className="font-bold">Restore, or backups by Supabase</h2><p>Restoring replaces everything that happened after the backup, balances and payments too. Turn on maintenance first.</p><p className="text-text-secondary">Supabase makes daily backups only on a paid plan. You see and restore them in its dashboard.</p><div className="flex flex-wrap gap-2"><Link to="?tab=controls" className={soft}>Go to maintenance</Link><a href={BACKUPS} target="_blank" rel="noopener noreferrer" className={soft}>Open Supabase<ExternalLink size={14} /></a></div></section></div></div>;
}
