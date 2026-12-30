import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Ban, Check, KeyRound, Trash2 } from 'lucide-react';
import { btn, Facts, List, Note, PageHead, Secret, Stats, Tag, Two, Window, type Tone } from '@/components/admin/list';
import { count, countryOf, gigabytes, loadAll, sum, useRows, words } from '@/lib/adminList';
import { adminNetworkApi, adminServiceApi } from '@/lib/adminApi';
import { confirmAction } from '@/lib/confirm';
import { replaceProviderKey } from '@/lib/providerKeys';
import { readableId } from '@/lib/readableId';
import { supabase } from '@/lib/supabase';
import { message, nrt, ui, when } from '@/lib/treasury';
import { webLink } from '@/lib/links';
import { useToastStore } from '@/stores/useToastStore';

interface Campaign { id: string; title: string; status: string; service_id: string | null; network_id: string | null; budget_spent: number }
type Row = Record<string, any> & { id: string; name: string; state: string; kind: string; campaigns: Campaign[] };
const STATE: Record<string, [string, Tone]> = { pending_verification: ['Waiting for you', 'warn'], active: ['Approved', 'good'], suspended: ['Blocked', 'bad'] };
const State = ({ s }: { s: string }) => { const [l, t] = STATE[s] ?? [words(s), 'plain' as Tone]; return <Tag tone={t}>{l}</Tag>; };
const Logo = ({ r }: { r: Row }) => { const [bad, setBad] = useState(false); return r.logo_url && !bad ? <img src={r.logo_url} alt="" loading="lazy" onError={() => setBad(true)} className="w-10 h-10 rounded-xl object-cover bg-bg-secondary shrink-0" /> : <span aria-hidden="true" className="grid place-items-center w-10 h-10 rounded-xl bg-accent-primary/10 text-accent-primary font-black uppercase shrink-0">{r.name?.[0] ?? '?'}</span>; };
const LINKS: [string, string][] = [['web_url', 'Website'], ['android_url', 'Android app'], ['ios_url', 'iPhone app'], ['linux_url', 'Linux app'], ['playstation_url', 'PlayStation'], ['xbox_url', 'Xbox'], ['steam_url', 'Steam'], ['oculus_url', 'Oculus VR'], ['nintendo_url', 'Nintendo Switch']];

/** Services and internet networks: the same work for an admin, so one page serves both. */
export default function Providers({ kind }: { kind: 'service' | 'network' }) {
  const S = kind === 'service', table = S ? 'services' : 'networks', one = S ? 'service' : 'network';
  const { showToast } = useToastStore(), navigate = useNavigate();
  const data = useRows<Row>(async () => {
    const [rows, camps] = await Promise.all([
      S ? adminServiceApi.fetchAll() : adminNetworkApi.fetchAll(),
      loadAll<Campaign>((a, b) => supabase.from('campaigns').select('id, title, status, service_id, network_id, budget_spent').not(`${one}_id`, 'is', null).order('created_at', { ascending: false }).order('id').range(a, b)),
    ]);
    return rows.map((r: any) => ({ ...r, state: S ? r.status || 'pending_verification' : r.verified ? 'active' : 'pending_verification', kind: S ? (r.service_type === 'store' ? 'Store service' : 'Online service') : words(r.category), campaigns: camps.filter(c => c[S ? 'service_id' : 'network_id'] === r.id) }));
  }, [table, 'campaigns']);
  const okRanges = useRows<{ network_id: string; range: string }>(async () => { if (S) return []; const { data, error } = await supabase.from('network_ranges').select('network_id, range'); if (error) throw error; return data ?? []; }, ['networks']);
  const rows = data.rows ?? [], [picked, setPicked] = useState<Record<string, string>>({}), [openId, setOpenId] = useState<string | null>(null), [use, setUse] = useState<{ gb: number; nrt: number; n: number; last: string | null } | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const r = rows.find(x => x.id === openId) ?? null, n = (s: string) => rows.filter(x => x.state === s).length, running = (x: Row) => x.campaigns.filter(c => c.status === 'active').length;

  const open = async (x: Row) => {
    setOpenId(x.id); setUse(null); setError('');
    try {
      const all = await loadAll<any>((a, b) => supabase.from('tracking_sessions').select('data_rx_bytes, data_tx_bytes, nrt_awarded, created_at').eq(`${one}_id`, x.id).eq('status', 'verified').order('created_at', { ascending: false }).order('id').range(a, b));
      setUse({ gb: sum(all, s => Number(s.data_rx_bytes) + Number(s.data_tx_bytes)) / 1e9, nrt: sum(all, s => s.nrt_awarded), n: all.length, last: all[0]?.created_at ?? null });
    } catch { setUse({ gb: -1, nrt: 0, n: 0, last: null }); }
  };
  const run = async (ask: Parameters<typeof confirmAction>[0], what: () => Promise<string>, close = false) => {
    setError('');
    if (!(await confirmAction(ask))) return;
    setBusy(true);
    try { showToast(await what(), 'success'); if (close) setOpenId(null); } catch (e) { setError(message(e)); } finally { setBusy(false); void data.reload(); }
  };
  const changed = (x: { data: unknown[] | null; error: { message: string } | null }) => { if (x.error) throw x.error; if (!x.data?.length) throw new Error('Nothing was changed. Refresh the page and try again.'); };
  const set = (x: Row, to: 'active' | 'suspended' | 'pending_verification') => run({
    title: to === 'active' ? `Approve this ${one}?` : to === 'suspended' ? `Block this ${one}?` : 'Take the approval back?',
    message: to === 'active' ? 'It gets an API key and its owner can start campaigns.' : `People no longer see it in the app.${running(x) ? ` ${count(running(x), 'running campaign')} go on until you pause ${running(x) === 1 ? 'it' : 'them'} under Campaigns.` : ''}`,
    details: [[S ? 'Service' : 'Network', x.name], ['Owner', x.provider_name]], confirmLabel: to === 'active' ? 'Approve' : to === 'suspended' ? 'Block' : 'Take back', danger: to !== 'active',
  }, async () => {
    changed(await supabase.from(table).update(S ? { status: to, verified: to === 'active' } : { verified: to === 'active' }).eq('id', x.id).select('id'));
    // An approved provider needs a key. Look first, so a key that works is never replaced.
    if (to === 'active') {
      const { data: keys, error } = await supabase.rpc('get_provider_keys');
      if (error) throw new Error(`Approved, but its API key could not be checked: ${error.message}`);
      if (!(keys ?? []).some((k: { owner_id: string }) => k.owner_id === x.id)) await replaceProviderKey(kind, x.id);
    }
    return to === 'active' ? 'Approved.' : to === 'suspended' ? 'Blocked.' : 'Approval taken back.';
  });
  const newKey = (x: Row) => run({ title: 'Make a new API key?', message: `The old key stops at once. Reports from ${x.name} fail until its owner puts the new key in.`, details: [[S ? 'Service' : 'Network', x.name], ['Owner', x.provider_name]], confirmLabel: 'Make a new key', danger: true }, async () => { await replaceProviderKey(kind, x.id); return 'New key made. Its owner sees it in their account.'; });
  const remove = (x: Row) => run({ title: `Delete this ${one}?`, message: 'It is removed for good, with its API key and the links to its members.', details: [[S ? 'Service' : 'Network', x.name], ['Owner', x.provider_name]], confirmLabel: 'Delete', danger: true, typeToConfirm: 'DELETE' }, async () => { changed(await supabase.from(table).delete().eq('id', x.id).select('id')); return 'Deleted.'; }, true);
  const links = r ? LINKS.map(([k, l]) => [l, webLink(r[k])] as const).filter(x => x[1]) : [], ranges: unknown[] = Array.isArray(r?.ip_ranges) ? r!.ip_ranges : [], approved = (okRanges.rows ?? []).filter(x => x.network_id === r?.id).map(x => x.range), waitingRanges = !S && r?.state === 'active' && !!okRanges.rows && (ranges.length !== approved.length || ranges.some(x => !approved.includes(String(x).trim())));

  return (
    <div className="space-y-5">
      <PageHead title={S ? 'Services' : 'Networks'} sub={S ? 'Apps, websites and store services that reward their users.' : 'Internet providers that reward their customers.'} busy={data.busy} reload={data.reload} />
      <Stats ready={!!data.rows} items={[
        { label: S ? 'Services' : 'Networks', value: String(rows.length), note: S ? `${rows.filter(x => x.service_type === 'store').length} from stores` : `${new Set(rows.map(x => x.isp_id)).size} providers` }, { label: 'Waiting for you', value: String(n('pending_verification')), warn: n('pending_verification') > 0, pick: () => setPicked({ state: 'pending_verification' }) },
        { label: 'Approved', value: String(n('active')), note: S && n('suspended') ? `${n('suspended')} blocked` : undefined, pick: () => setPicked({ state: 'active' }) }, { label: 'Running campaigns', value: String(sum(rows, running)), note: `${nrt(sum(rows, x => sum(x.campaigns, c => c.budget_spent)))} given out` },
      ]} />
      <List data={data} name={S ? 'Services' : 'Networks'} id={x => x.id} hint="Name, owner or topic" picked={picked} setPicked={setPicked} date={x => x.created_at} find={x => [x.name, x.provider_name, x.category]} ids={x => [x.id]}
        filters={[{ key: 'state', label: 'State', of: x => x.state, names: s => STATE[s]?.[0] ?? words(s), order: Object.keys(STATE) }, { key: 'kind', label: S ? 'Kind' : 'Topic', of: x => x.kind }, { key: 'country', label: 'Country', of: x => countryOf(x.country) }]}
        columns={[
          { head: S ? 'Service' : 'Network', sort: x => x.name.toLowerCase(), cell: x => <span className="flex items-center gap-3 min-w-0"><Logo r={x} /><Two top={x.name} under={S ? x.category : x.kind} /></span> }, { head: 'State', phone: 'side', sort: x => x.state, cell: x => <State s={x.state} /> },
          { head: 'Owner', sort: x => x.provider_name.toLowerCase(), cell: x => <Two top={x.provider_name} under={countryOf(x.country)} /> }, { head: 'Campaigns', right: true, sort: x => x.campaigns.length, cell: x => <Two top={String(x.campaigns.length)} under={running(x) ? `${running(x)} running` : undefined} /> },
          { head: 'Given out', right: true, sort: x => sum(x.campaigns, c => c.budget_spent), cell: x => nrt(sum(x.campaigns, c => c.budget_spent)) }, { head: 'Added', sort: x => x.created_at, cell: x => <span className="whitespace-nowrap">{when(x.created_at)}</span> },
        ]}
        open={x => void open(x)} openLabel={x => (x.state === 'pending_verification' ? 'Check' : 'Open')}
        file={{ name: `netreward-${table}`, head: ['Name', 'Owner', 'Topic', 'Kind', 'Country', 'State', 'Campaigns', 'Running', 'NRT given out', 'Added'], row: x => [x.name, x.provider_name, x.category, x.kind, countryOf(x.country), STATE[x.state]?.[0] ?? x.state, x.campaigns.length, running(x), sum(x.campaigns, c => c.budget_spent), x.created_at] }}
        empty={S ? 'No services yet.' : 'No networks yet.'} />
      <Window open={!!r} close={() => setOpenId(null)} title={r?.name ?? ''} busy={busy}>
        {r && <>
          <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-3 min-w-0"><Logo r={r} /><Two top={r.provider_name} under={r.kind} /></span><State s={r.state} /></div>
          {r.description && <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{r.description}</p>}
          <Facts rows={[
            ...(S ? [['Number', readableId('SVC', r.id)]] : []) as [string, ReactNode][], ['Topic', r.category], ['Country', countryOf(r.country)], ['Address', r.business_address], ['Registration number', r.business_reg_number], ['Covers', r.coverage], ['Network number (ASN)', r.asn], ['IP ranges', ranges.length ? ranges.map(String).join(', ') : null], ['Added', when(r.created_at)],
            ['Reported use', !use ? 'Loading' : use.gb < 0 ? 'Could not load' : use.n ? `${gigabytes(use.gb)} in ${count(use.n, 'report')}` : 'Nothing yet'], ['People earned', use && use.n > 0 && nrt(use.nrt)], ['Last report', use?.last && when(use.last)],
          ]} />
          {waitingRanges && <Note>These IP ranges are not the ones you approved ({approved.join(', ') || 'none'}). NetReward pays this provider its share for people on approved ranges only. Check in a public register that the ranges belong to {r.name}. Ranges that are not valid or far too big are left out.</Note>}
          {links.length > 0 && <div className="flex flex-wrap gap-2">{links.map(([l, u]) => <a key={l} className={`${btn.soft} !px-3`} href={u!} target="_blank" rel="noopener noreferrer">{l}</a>)}</div>}
          {S && !links.length && r.state === 'pending_verification' && <Note>The owner gave no website or app address, so there is nothing to check it against.</Note>}
          <section><h3 className="font-bold mb-2">Campaigns</h3>{r.campaigns.length ? <ul className="divide-y divide-glass-border text-sm max-h-48 overflow-y-auto pr-1">{r.campaigns.map(c => <li key={c.id} className="flex justify-between items-center gap-3 py-2.5"><Two top={c.title} under={`${nrt(c.budget_spent)} given out`} /><Tag tone={c.status === 'active' ? 'good' : 'plain'}>{c.status === 'active' ? 'Running' : c.status === 'completed' ? 'Ended' : words(c.status)}</Tag></li>)}</ul> : <p className="text-sm text-text-secondary">No campaigns yet.</p>}</section>
          {r.api_key ? <Secret key={r.api_key} label="API key" value={r.api_key} /> : r.state === 'active' && <Note>This {one} has no API key, so it cannot report use. Make one below.</Note>}
          {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
          {r.campaigns.length > 0 && <Note tone="plain">It has campaigns, so it cannot be deleted. {S ? 'Block it' : 'Take the approval back'} instead.</Note>}
          <div className="flex flex-wrap gap-2 border-t border-glass-border pt-4">
            {r.state !== 'active' && <button className={btn.good} disabled={busy} onClick={() => set(r, 'active')}><Check size={16} aria-hidden="true" />Approve</button>}
            {r.state !== 'suspended' && (S || r.state === 'active') && <button className={btn.bad} disabled={busy} onClick={() => set(r, S ? 'suspended' : 'pending_verification')}><Ban size={16} aria-hidden="true" />{S ? 'Block' : 'Take approval back'}</button>}
            {waitingRanges && <button className={btn.good} disabled={busy} onClick={() => run({ title: 'Approve these IP ranges?', message: 'From now on, use from these addresses counts as use of this network, and its owner gets a share of it.', details: [['Network', r.name], ['IP ranges', ranges.map(String).join(', ') || 'None']], confirmLabel: 'Approve ranges' }, async () => { const { data: n, error } = await supabase.rpc('approve_network_ranges', { p_network_id: r.id }); if (error) throw error; void okRanges.reload(); return `${n} ${n === 1 ? 'range' : 'ranges'} approved.`; })}><Check size={16} aria-hidden="true" />Approve IP ranges</button>}
            {r.state === 'active' && <button className={btn.soft} disabled={busy} onClick={() => newKey(r)}><KeyRound size={16} aria-hidden="true" />New API key</button>}
            <button className={btn.soft} onClick={() => navigate('/admin/campaigns')}>Campaigns</button>
            {!r.campaigns.length && <button className={`${btn.bad} sm:ml-auto`} disabled={busy} onClick={() => remove(r)}><Trash2 size={16} aria-hidden="true" />Delete</button>}
          </div>
        </>}
      </Window>
    </div>
  );
}
