import { useState } from 'react';
import { Lock, Unlock } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { btn, Facts, Kind, List, Note, PageHead, Stats, Tag, Two, Window } from '@/components/admin/list';
import QrImage from '@/components/ui/QrImage';
import { count, countryOf, loadAll, sum, useRows, words } from '@/lib/adminList';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import { dollars, message, nrt, ui, when } from '@/lib/treasury';
import { useTokenPrice } from '@/hooks/useTokenPrice';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';

interface Wallet { id: string; user_id: string; solana_public_key: string | null; nrt_balance: number; unclaimed_nrt: number | null; status: string | null; wallet_type: string | null; user_email: string | null; user_country: string | null; user_role: string | null; created_at: string }
interface Entry { id: string; amount: number; tx_type: string; description: string | null; status: string; created_at: string }

const ROLE: Record<string, string> = { user: 'User', sp: 'Service provider', isp: 'Internet provider', store: 'Store', influencer: 'Influencer', admin: 'Admin' };
/** A wallet that was never set up holds its owner's ID in place of an address. */
const address = (w: Wallet) => (w.solana_public_key && !/^[0-9a-f-]{36}$/i.test(w.solana_public_key) ? w.solana_public_key : null);
const frozen = (w: Wallet) => w.status === 'frozen';
const State = ({ w }: { w: Wallet }) => <Tag tone={frozen(w) ? 'bad' : 'good'} icon={frozen(w) ? Lock : undefined}>{frozen(w) ? 'Frozen' : 'Open'}</Tag>;
const load = () => loadAll<Wallet>((a, b) => supabase.from('wallets').select('id, user_id, solana_public_key, nrt_balance, unclaimed_nrt, status, wallet_type, user_email, user_country, user_role, created_at').order('nrt_balance', { ascending: false }).order('id').range(a, b));

export default function AdminWallets() {
  usePageTitle('Admin — Wallets');
  const { showToast } = useToastStore(), navigate = useNavigate(), price = useTokenPrice(), [params] = useSearchParams();
  const data = useRows(load, ['wallets']), rows = data.rows ?? [], [picked, setPicked] = useState<Record<string, string>>({});
  const [openId, setOpenId] = useState<string | null>(null), [last, setLast] = useState<Entry[] | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const w = rows.find(r => r.id === openId) ?? null, held = sum(rows, r => r.nrt_balance), none = rows.filter(r => !address(r)).length, ice = rows.filter(frozen);

  const open = (r: Wallet) => {
    setOpenId(r.id); setLast(null); setError('');
    supabase.from('transactions').select('id, amount, tx_type, description, status, created_at').eq('wallet_id', r.id).order('created_at', { ascending: false }).limit(6)
      .then(({ data, error }) => { if (error) setError(error.message); setLast((data ?? []) as Entry[]); });
  };
  const change = async (x: Wallet) => {
    const stop = !frozen(x);
    setError('');
    if (!(await confirmAction({
      title: stop ? 'Freeze this wallet?' : 'Open this wallet again?', message: stop ? 'The person can still sign in and receive NRT, but cannot spend, trade or withdraw it.' : 'The person can spend, trade and withdraw NRT again.',
      details: [['Owner', x.user_email ?? 'Unknown'], ['Holds', nrt(x.nrt_balance)]], confirmLabel: stop ? 'Freeze wallet' : 'Open wallet', danger: stop,
    }))) return;
    setBusy(true);
    try {
      const { data: done, error } = await supabase.from('wallets').update({ status: stop ? 'frozen' : 'active' }).eq('id', x.id).select('id');
      if (error) throw error;
      if (!done?.length) throw new Error('Nothing was changed. Refresh the page and try again.');
      showToast(stop ? 'Wallet frozen.' : 'Wallet is open again.', 'success');
    } catch (e) { setError(message(e)); } finally { setBusy(false); void data.reload(); }
  };

  return (
    <div className="space-y-5">
      <PageHead title="Wallets" sub="The NRT every account holds in the app, and its Solana address." busy={data.busy} reload={data.reload} />
      <Stats ready={!!data.rows} items={[
        { label: 'NRT in all wallets', value: nrt(held), note: `Worth ${dollars(held * price)} at today's price` }, { label: 'Wallets', value: rows.length.toLocaleString('en-US'), note: `${rows.filter(r => Number(r.nrt_balance) > 0).length} hold NRT` },
        { label: 'Frozen', value: String(ice.length), warn: ice.length > 0, note: ice.length ? `${nrt(sum(ice, r => r.nrt_balance))} inside` : 'Nobody is blocked', pick: () => setPicked({ status: 'Frozen' }) },
        { label: 'No Solana address yet', value: String(none), note: 'They get one when they open their wallet', pick: () => setPicked({ address: 'No address' }) },
      ]} />
      <List data={data} name="Wallets" id={r => r.id} hint="Email, address or country" start={params.get('q') ?? ''} picked={picked} setPicked={setPicked} date={r => r.created_at} find={r => [r.user_email, address(r), r.user_country]}
        filters={[
          { key: 'status', label: 'State', of: r => (frozen(r) ? 'Frozen' : 'Open') }, { key: 'role', label: 'Account type', of: r => r.user_role ?? 'user', names: r => ROLE[r] ?? words(r), order: Object.keys(ROLE) },
          { key: 'country', label: 'Country', of: r => countryOf(r.user_country) }, { key: 'address', label: 'Address', of: r => (address(r) ? 'Has an address' : 'No address') },
        ]}
        total={r => `${count(r.length, 'wallet')} with ${nrt(sum(r, x => x.nrt_balance))}`}
        columns={[
          { head: 'Owner', sort: r => (r.user_email ?? '').toLowerCase(), cell: r => <Two top={r.user_email ?? 'Unknown'} under={countryOf(r.user_country)} /> }, { head: 'State', phone: 'side', sort: r => r.status ?? '', cell: r => <State w={r} /> },
          { head: 'Type', cell: r => <Kind>{ROLE[r.user_role ?? 'user'] ?? words(r.user_role)}</Kind> },
          { head: 'Holds', right: true, sort: r => Number(r.nrt_balance), cell: r => <b>{nrt(r.nrt_balance)}</b> },
          { head: 'Solana address', cell: r => { const a = address(r); return a ? <span className="font-mono text-xs" title={a}>{a.slice(0, 6)}…{a.slice(-6)}</span> : <span className="text-text-secondary">Not made yet</span>; } },
        ]}
        open={open} file={{ name: 'netreward-wallets', head: ['Email', 'Type', 'Country', 'NRT', 'State', 'Solana address', 'Made'], row: r => [r.user_email, ROLE[r.user_role ?? ''] ?? r.user_role, countryOf(r.user_country), Number(r.nrt_balance), frozen(r) ? 'Frozen' : 'Open', address(r), r.created_at] }}
        empty="No wallets yet." />
      <Window open={!!w} close={() => setOpenId(null)} title="Wallet" busy={busy}>
        {w && <>
          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-2xl font-black [overflow-wrap:anywhere]">{nrt(w.nrt_balance)}</p><p className="text-sm text-text-secondary">{dollars(Number(w.nrt_balance) * price)}</p></div><State w={w} /></div>
          {frozen(w) && <Note tone="bad">This person cannot spend, trade or withdraw NRT.</Note>}
          <Facts rows={[
            ['Owner', w.user_email, w.user_email ?? undefined], ['Account type', ROLE[w.user_role ?? 'user'] ?? words(w.user_role)], ['Country', countryOf(w.user_country)], ['Earned, not claimed', Number(w.unclaimed_nrt) > 0 && nrt(Number(w.unclaimed_nrt))], ['Made', when(w.created_at)],
          ]} />
          {address(w) ? <section className="flex flex-wrap items-center gap-4 rounded-xl border border-glass-border p-3.5">
            <span className="rounded-lg bg-white p-2"><QrImage value={address(w)!} label="Solana address as a QR code" className="h-24 w-24" /></span>
            <div className="min-w-0 flex-1 basis-44"><p className={ui.label}>Solana address</p><p className="font-mono text-xs break-all">{address(w)}</p>
              <div className="flex flex-wrap gap-2 mt-3"><button className={`${btn.soft} !px-3`} onClick={() => navigator.clipboard.writeText(address(w)!).then(() => showToast('Copied', 'success'), () => showToast('Could not copy', 'danger'))}>Copy</button><a className={`${btn.soft} !px-3`} href={`https://explorer.solana.com/address/${address(w)}`} target="_blank" rel="noopener noreferrer">See on Solana</a></div></div>
          </section> : <Note tone="plain">This account has no Solana address yet. It is made when the person opens their wallet.</Note>}
          <section><h3 className="font-bold mb-2">Last movements</h3>
            {!last ? <p className="text-sm text-text-secondary">Loading</p> : !last.length ? <p className="text-sm text-text-secondary">Nothing happened in this wallet yet.</p>
              : <ul className="divide-y divide-glass-border text-sm">{last.map(t => <li key={t.id} className="flex justify-between gap-3 py-2.5"><Two top={t.description || words(t.tx_type)} under={when(t.created_at)} /><b className={`whitespace-nowrap ${Number(t.amount) > 0 ? ui.good : ''}`}>{Number(t.amount) > 0 ? '+' : ''}{nrt(t.amount)}</b></li>)}</ul>}
          </section>
          {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
          <div className="flex flex-wrap gap-2 border-t border-glass-border pt-4">
            {w.user_email && <><button className={btn.soft} onClick={() => navigate(`/admin/transactions?q=${encodeURIComponent(w.user_email!)}`)}>All movements</button><button className={btn.soft} onClick={() => navigate(`/admin/users?q=${encodeURIComponent(w.user_email!)}`)}>Account</button></>}
            <button className={`${frozen(w) ? btn.good : btn.bad} sm:ml-auto`} disabled={busy} onClick={() => change(w)}>{frozen(w) ? <Unlock size={16} aria-hidden="true" /> : <Lock size={16} aria-hidden="true" />}{frozen(w) ? 'Open wallet' : 'Freeze wallet'}</button>
          </div>
        </>}
      </Window>
    </div>
  );
}
