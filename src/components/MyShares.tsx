import { useCallback, useEffect, useState } from 'react';
import { Coins, Loader2 } from 'lucide-react';
import NrtAmount from '@/components/ui/NrtAmount';
import { collectMyShares, getMyShares, type MyShares as Shares } from '@/lib/partnerReporting';
import { useToastStore } from '@/stores/useToastStore';
import { useLive } from '@/lib/liveSync';
import { Button } from '@/components/ui/Button';

const KIND = { sp: 'Service share', isp: 'Network share', store: 'Store share' };

/** What a service, network or store owner earns from rewards, also from campaigns of other businesses. */
export default function MyShares() {
  const { showToast } = useToastStore();
  const [data, setData] = useState<Shares | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [all, setAll] = useState(false);
  const load = useCallback(() => getMyShares().then(d => { setData(d); setError(''); }, e => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);
  useLive(['user_campaigns', 'transactions', 'wallets'], load);

  const collect = async () => {
    setBusy(true);
    try {
      const n = await collectMyShares();
      showToast(`${Number(n).toLocaleString(undefined, { maximumFractionDigits: 6 })} NRT is in your wallet`, 'success');
      await load();
    } catch (e: any) { showToast(e.message || 'Could not collect', 'danger'); } finally { setBusy(false); }
  };
  const rows = data?.rows ?? [], waiting = Number(data?.waiting ?? 0);

  return (
    <section className="bg-bg-card border border-glass-border rounded-[20px] p-5 mt-6">
      <h3 className="font-bold flex items-center gap-2"><Coins size={18} className="text-accent-primary" /> My share of rewards</h3>
      <p className="text-xs text-text-secondary mt-1">You get a share each time someone earns through your service or network, also in campaigns of other businesses.</p>
      {error ? <p className="text-xs text-red-500 mt-4">{error}</p> : !data ? <Loader2 size={18} className="animate-spin text-text-secondary mt-4" /> : <>
        <div className="flex flex-wrap items-end justify-between gap-3 mt-4">
          <div><p className="text-xs text-text-secondary">Waiting for you</p><p className="text-2xl font-bold text-text-primary"><NrtAmount value={waiting} /></p><p className="text-xs text-text-secondary mt-0.5">Paid so far: <NrtAmount value={Number(data.paid)} /></p></div>
          <Button type="button" onClick={collect} disabled={busy || waiting <= 0}>{busy ? 'Collecting' : 'Collect'}</Button>
        </div>
        {rows.length > 0 && <ul className="divide-y divide-glass-border mt-4 border-t border-glass-border">
          {(all ? rows : rows.slice(0, 4)).map((r, i) => (
            <li key={i} className="flex justify-between gap-3 py-2.5 text-sm">
              <span className="min-w-0"><span className="block font-semibold text-text-primary truncate">{r.campaign}</span>
                <span className="block text-xs text-text-secondary">{KIND[r.kind]}{r.own ? '' : ', campaign of another business'}, {r.people} {r.people === 1 ? 'person' : 'people'}</span></span>
              <span className="font-bold text-text-primary whitespace-nowrap"><NrtAmount value={Number(r.earned)} /></span>
            </li>))}
        </ul>}
        {rows.length > 4 && <button type="button" onClick={() => setAll(!all)} className="text-xs font-bold text-accent-primary mt-2">{all ? 'Show less' : `Show all ${rows.length}`}</button>}
      </>}
    </section>
  );
}
