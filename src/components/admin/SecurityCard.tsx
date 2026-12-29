import { Link } from 'react-router-dom';
import { ArrowRight, LogOut, ShieldAlert, ShieldCheck, Snowflake, Wrench } from 'lucide-react';
import { ago, useSecurity } from '@/lib/security';
import { useCan } from '@/stores/useAdminAccess';
import ThreatItem, { soft } from './ThreatItem';

/** Dashboard: is somebody attacking us, and what can be done right now. */
export default function SecurityCard() {
  const can = useCan('system'), s = useSecurity(can); if (!can) return null;
  if (s.error) return <section aria-label="Security" className="flex flex-wrap items-center gap-3 p-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 text-sm"><span className="flex-1 min-w-56">{s.error}</span><button className="font-bold underline min-h-11" onClick={() => void s.load()}>Try again</button></section>;
  if (!s.state) return <div className="h-20 rounded-2xl bg-bg-card border border-glass-border animate-pulse" />;
  const open = s.state.threats.filter((t) => t.status === 'open'), high = open.filter((t) => t.level === 'high').length, off = s.state.controls.maintenance_mode === 'true', frozen = s.state.controls.token_frozen === 'true', busy = !!s.busy;
  return <section aria-label="Security" className={`rounded-2xl border p-4 md:p-5 space-y-4 bg-bg-card ${high ? 'border-red-500/50' : open.length ? 'border-amber-500/50' : 'border-glass-border'}`}>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <span className={`w-11 h-11 rounded-xl grid place-items-center shrink-0 ${high ? 'bg-red-600 text-white' : open.length ? 'bg-amber-500/20 text-amber-700 dark:text-amber-400' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'}`}>{open.length ? <ShieldAlert size={22} /> : <ShieldCheck size={22} />}</span>
      <div className="flex-1 min-w-44"><h2 className="font-bold">{high ? `${high} serious ${high === 1 ? 'threat' : 'threats'}: act now` : open.length ? `${open.length} ${open.length === 1 ? 'thing' : 'things'} to check` : 'No signs of an attack'}</h2><p className="text-xs text-text-secondary">Checked {ago(s.state.scannedAt)}</p></div>
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} className={soft} onClick={() => void s.maintenance(!off)}><Wrench size={16} />{off ? 'End maintenance' : 'Maintenance'}</button>
        <button disabled={busy} className={soft} onClick={() => void s.freeze(!frozen)}><Snowflake size={16} />{frozen ? 'Unfreeze NRT' : 'Freeze NRT'}</button>
        <button disabled={busy} className={soft} onClick={() => void s.signOutAll()}><LogOut size={16} />Sign everyone out</button>
      </div>
    </div>
    {open.length > 0 && <ul className="grid lg:grid-cols-2 gap-3">{open.slice(0, 4).map((t) => <ThreatItem key={t.id} t={t} s={s} short />)}</ul>}
    <Link to="/admin/system" className="inline-flex items-center gap-1.5 text-sm font-bold text-accent-primary min-h-9">{open.length > 4 ? `See all ${open.length}` : 'Open Security & System'}<ArrowRight size={14} /></Link>
  </section>;
}
