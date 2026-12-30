import { useEffect, useState } from 'react';
import { btn, Note } from '@/components/admin/list';
import { getDeviceRules, type DeviceRules as Rules } from '@/lib/deviceRules';
import { supabase } from '@/lib/supabase';
import { message, ui } from '@/lib/treasury';
import { useToastStore } from '@/stores/useToastStore';

const Yes = ({ on, set, title, text }: { on: boolean; set: (v: boolean) => void; title: string; text: string }) => (
  <label className="flex items-start gap-3 py-3 cursor-pointer"><input type="checkbox" className="mt-0.5 w-5 h-5 shrink-0 accent-[var(--accent-primary)]" checked={on} onChange={e => set(e.target.checked)} /><span><b className="block text-sm">{title}</b><span className="block text-xs text-text-secondary mt-0.5">{text}</span></span></label>
);
const Percent = ({ id, label, value, set }: { id: string; label: string; value: number; set: (v: number) => void }) => (
  <div><label className={ui.label} htmlFor={id}>{label}</label><div className="flex items-center gap-3"><input type="range" aria-hidden="true" tabIndex={-1} min={0} max={100} step={5} value={value} onChange={e => set(Number(e.target.value))} className="flex-1 min-w-0 accent-[var(--accent-primary)]" />
    <input id={id} type="number" min={0} max={100} className={`${ui.input} !w-20 text-right`} value={value} onChange={e => set(Number(e.target.value))} /><span className="text-sm font-bold">%</span></div></div>
);

/** Whether virtual devices earn, how much, and when. */
export default function DeviceRules() {
  const { showToast } = useToastStore(), [saved, setSaved] = useState<Rules | null>(null), [r, setR] = useState<Rules | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { getDeviceRules().then(x => { setSaved(x); setR(x); }, e => setError(message(e))); }, []);
  if (!r) return error ? <Note tone="bad">The rules could not be loaded: {error}</Note> : <p className="text-sm text-text-secondary">Loading</p>;
  const put = (x: Partial<Rules>) => { setError(''); setR({ ...r, ...x }); }, earns = r.virtual_percent > 0, changed = JSON.stringify(r) !== JSON.stringify(saved);
  const save = async () => {
    setBusy(true); setError('');
    const { data, error: e } = await supabase.rpc('set_device_rules', { p_rules: r });
    setBusy(false);
    if (e) return setError(message(e));
    setSaved(data); setR(data); showToast('Saved. It counts for new use from now on.', 'success');
  };
  return (
    <section className={`${ui.card} p-5 max-w-2xl space-y-5`}>
      <div><h2 className="font-bold">Virtual devices</h2><p className="text-sm text-text-secondary mt-1">Emulators, virtual machines and automated browsers.</p></div>
      <div className="flex gap-2" role="group" aria-label="Do virtual devices earn?">
        {([[false, 'Earn nothing'], [true, 'Earn a part']] as const).map(([v, l]) => <button key={l} type="button" aria-pressed={earns === v} onClick={() => earns !== v && put({ virtual_percent: v ? saved?.virtual_percent || 50 : 0 })} className={`flex-1 min-h-11 rounded-xl border text-sm font-bold ${earns === v ? 'border-accent-primary bg-accent-primary/10 text-accent-primary' : 'border-glass-border text-text-secondary'}`}>{l}</button>)}
      </div>
      {earns && <>
        <Percent id="v-pct" label="Compared with a real device" value={r.virtual_percent} set={v => put({ virtual_percent: v })} />
        <p className="text-sm bg-bg-secondary rounded-xl p-3">Where a real device earns 10 NRT, a virtual one earns <b>{(r.virtual_percent / 10).toLocaleString('en-US')} NRT</b>. The shares of the service, network and store shrink with it. The rest stays in the campaign's budget.</p>
        <div className="divide-y divide-glass-border border-y border-glass-border">
          <Yes on={r.virtual_identity} set={v => put({ virtual_identity: v })} title="Only for verified people" text="The person passed the identity check. This makes it much harder for one person to run many accounts." />
          <Yes on={r.virtual_partner_only} set={v => put({ virtual_partner_only: v })} title="Only use that a partner reports" text="What the browser add-on or our own apps measure on a virtual device does not earn." />
        </div>
        <div><label className={ui.label} htmlFor="v-gb">Most GB a day, for all virtual devices of one person together</label><input id="v-gb" type="number" min={0} max={1000} step={0.5} className={`${ui.input} !w-32`} value={r.virtual_gb_per_day} onChange={e => put({ virtual_gb_per_day: Number(e.target.value) })} /></div>
      </>}
      <div className="border-t border-glass-border">
        <Yes on={r.virtual_games} set={v => put({ virtual_games: v })} title="Games with a confirmed player count in full" text="The game itself says who played, so people can play on any device, also in the cloud." />
      </div>
      <div className="border-t border-glass-border pt-5"><h2 className="font-bold mb-3">Devices to look at</h2><Percent id="c-pct" label="What they earn until you decide" value={r.check_percent} set={v => put({ check_percent: v })} /></div>
      <p className="text-xs text-text-secondary">A blocked device never earns. NRT that was already earned does not change.</p>
      {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
      <button className={btn.good} disabled={busy || !changed} onClick={save}>{busy ? 'Saving' : 'Save rules'}</button>
    </section>
  );
}
