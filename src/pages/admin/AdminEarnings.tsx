import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Kind, List, PageHead, Stats, Tabs, Two } from '@/components/admin/list';
import { count, countryOf, loadAll, sum, useRows, words, type Rows } from '@/lib/adminList';
import { supabase } from '@/lib/supabase';
import { nrt, when } from '@/lib/treasury';
import { usePageTitle } from '@/hooks/usePageTitle';

interface Joined { id: string; campaign_id: string; user_id: string; user_email: string | null; user_display_name: string | null; user_country: string | null; campaign_title: string | null; category: string | null; status: string | null; data_consumed_gb: number; nrt_earned: number; unclaimed_nrt: number; unclaimed_sp_nrt: number; unclaimed_isp_nrt: number; unclaimed_store_nrt: number; sp_company_name: string | null; sp_email: string | null; isp_name: string | null; isp_email: string | null; enrolled_at: string }
interface Campaign { id: string; title: string; category: string; people: number; gb: number; earned: number; sp: string | null; isp: string | null; wait: number }
interface Paid { id: string; amount: number; description: string | null; status: string; created_at: string; user_email: string | null; user_display_name: string | null }

const loadJoined = () => loadAll<Joined>((a, b) => supabase.from('user_campaigns').select('*').order('enrolled_at', { ascending: false }).order('id').range(a, b));
// claim_rewards writes these words when a provider gets cashback.
const loadPaid = () => loadAll<Paid>((a, b) => supabase.from('transactions').select('id, amount, description, status, created_at, user_email, user_display_name').ilike('description', '%cashback from campaign:%').order('created_at', { ascending: false }).order('id').range(a, b));
const person = (r: { user_display_name: string | null; user_email: string | null }) => r.user_display_name || r.user_email || 'Deleted account';
const cashback = (r: Joined) => Number(r.unclaimed_sp_nrt || 0) + Number(r.unclaimed_isp_nrt || 0) + Number(r.unclaimed_store_nrt || 0);
const gb = (v: number) => `${Number(v).toLocaleString('en-US', { maximumFractionDigits: v >= 10 ? 1 : 3 })} GB`;
const part = (p: Paid) => (/^ISP /i.test(p.description ?? '') ? 'Internet provider' : /^SP /i.test(p.description ?? '') ? 'Service provider' : 'Store');
const title = (p: Paid) => (p.description ?? '').split(/campaign:\s*/i)[1] || 'Unknown';

export default function AdminEarnings() {
  usePageTitle('Admin — Earnings');
  const [params, setParams] = useSearchParams();
  const tab = (['people', 'campaigns', 'cashback'].find(t => t === params.get('tab')) ?? 'people') as 'people' | 'campaigns' | 'cashback';
  const joined = useRows(loadJoined, ['user_campaigns']), paid = useRows(loadPaid, ['transactions']);
  const shares = useRows(() => loadAll<{ id: string; owner_id: string | null; earned: number; paid: number }>((a, b) => supabase.from('partner_shares').select('id, owner_id, earned, paid').order('id').range(a, b)), ['user_campaigns']);
  const rows = joined.rows ?? [], noOwner = sum((shares.rows ?? []).filter(s => !s.owner_id), s => Number(s.earned) - Number(s.paid));
  const campaigns = useMemo<Rows<Campaign>>(() => {
    const by = new Map<string, Campaign>();
    const who = new Map<string, Set<string>>();
    for (const r of joined.rows ?? []) {
      const c = by.get(r.campaign_id) ?? { id: r.campaign_id, title: r.campaign_title || 'Deleted campaign', category: r.category || 'other', people: 0, gb: 0, earned: 0, sp: r.sp_company_name || r.sp_email, isp: r.isp_name || r.isp_email, wait: 0 };
      c.gb += Number(r.data_consumed_gb) || 0; c.earned += Number(r.nrt_earned) || 0; c.wait += cashback(r);
      by.set(c.id, c); who.set(c.id, (who.get(c.id) ?? new Set()).add(r.user_id)); c.people = who.get(c.id)!.size;
    }
    return { ...joined, rows: joined.rows && [...by.values()], setRows: () => {} };
  }, [joined.rows, joined.error, joined.busy]); // eslint-disable-line react-hooks/exhaustive-deps
  const waiting = sum(rows, r => r.unclaimed_nrt), cash = (paid.rows ?? []).filter(p => p.status === 'completed');
  return (
    <div className="space-y-5">
      <PageHead title="Earnings & Cashback" sub="What people earn by using data in campaigns, and the cashback providers get from it. Cashback is paid when the person or the provider collects it." busy={joined.busy || paid.busy} reload={() => { void joined.reload(); void paid.reload(); }} />
      <Stats ready={!!joined.rows && !!paid.rows} items={[
        { label: 'Earned by people', value: nrt(sum(rows, r => r.nrt_earned)), note: `${count(new Set(rows.map(r => r.user_id)).size, 'person', 'people')}, all campaigns` },
        { label: 'Not collected yet', value: nrt(waiting), note: 'Still waits for the person' },
        { label: 'Cashback paid', value: nrt(sum(cash, p => p.amount)), note: count(cash.length, 'payment') },
        { label: 'Cashback waiting', value: nrt(Math.max(sum(rows, cashback) - noOwner, 0)), note: noOwner > 0 ? `And ${nrt(noOwner)} for networks or services that are not on NetReward yet` : 'Paid when people or providers collect' },
      ]} />
      <Tabs label="Earnings" on={tab} pick={k => setParams({ tab: k }, { replace: true })} items={[['people', 'People'], ['campaigns', 'Campaigns'], ['cashback', 'Cashback paid']]} />
      {tab === 'people' && <List key="p" data={joined} name="Earnings of people" id={r => r.id} hint="Person or campaign" date={r => r.enrolled_at}
        find={r => [person(r), r.user_email, r.campaign_title]}
        filters={[{ key: 'cat', label: 'Topic', of: r => r.category || 'other', names: words }, { key: 'country', label: 'Country', of: r => countryOf(r.user_country) }, { key: 'camp', label: 'Campaign', of: r => r.campaign_title || 'Deleted campaign' }]}
        total={r => `${count(r.length, 'row')}, ${nrt(sum(r, x => x.nrt_earned))} earned with ${gb(sum(r, x => x.data_consumed_gb))}`}
        columns={[
          { head: 'Person', sort: r => person(r).toLowerCase(), cell: r => <Two top={person(r)} under={r.user_display_name ? r.user_email : undefined} /> },
          { head: 'Campaign', sort: r => r.campaign_title ?? '', cell: r => r.campaign_title || 'Deleted campaign' },
          { head: 'Data used', right: true, sort: r => Number(r.data_consumed_gb), cell: r => gb(r.data_consumed_gb) },
          { head: 'Earned', right: true, sort: r => Number(r.nrt_earned), cell: r => <b>{nrt(r.nrt_earned)}</b> },
          { head: 'Not collected', right: true, sort: r => Number(r.unclaimed_nrt), cell: r => nrt(r.unclaimed_nrt || 0) },
          { head: 'Country', phone: 'hide', sort: r => countryOf(r.user_country), cell: r => countryOf(r.user_country) },
          { head: 'Joined', sort: r => r.enrolled_at, cell: r => <span className="whitespace-nowrap">{when(r.enrolled_at)}</span> },
        ]}
        file={{ name: 'netreward-earnings', head: ['Person', 'Email', 'Country', 'Campaign', 'Topic', 'GB', 'Earned NRT', 'Not collected NRT', 'Joined'], row: r => [person(r), r.user_email, countryOf(r.user_country), r.campaign_title, r.category, Number(r.data_consumed_gb), Number(r.nrt_earned), Number(r.unclaimed_nrt), r.enrolled_at] }}
        empty="Nobody has joined a campaign yet." />}
      {tab === 'campaigns' && <List key="c" data={campaigns} name="Earnings of campaigns" id={c => c.id} hint="Campaign or provider" find={c => [c.title, c.sp, c.isp]}
        filters={[{ key: 'cat', label: 'Topic', of: c => c.category, names: words }]}
        total={r => `${count(r.length, 'campaign')}, ${nrt(sum(r, x => x.earned))} earned`}
        columns={[
          { head: 'Campaign', sort: c => c.title.toLowerCase(), cell: c => <Two top={c.title} under={[c.sp, c.isp].filter(Boolean).join(' and ') || undefined} /> },
          { head: 'Topic', phone: 'side', sort: c => c.category, cell: c => <Kind>{words(c.category)}</Kind> },
          { head: 'People', right: true, sort: c => c.people, cell: c => c.people.toLocaleString('en-US') },
          { head: 'Data used', right: true, sort: c => c.gb, cell: c => gb(c.gb) },
          { head: 'Earned by people', right: true, sort: c => c.earned, cell: c => <b>{nrt(c.earned)}</b> },
          { head: 'Cashback waiting', right: true, sort: c => c.wait, cell: c => nrt(c.wait) },
        ]}
        file={{ name: 'netreward-campaign-earnings', head: ['Campaign', 'Service provider', 'Internet provider', 'Topic', 'People', 'GB', 'Earned NRT', 'Cashback waiting NRT'], row: c => [c.title, c.sp, c.isp, c.category, c.people, c.gb, c.earned, c.wait] }}
        empty="Nobody has joined a campaign yet." />}
      {tab === 'cashback' && <List key="b" data={paid} name="Cashback paid" id={p => p.id} hint="Provider or campaign" date={p => p.created_at} find={p => [person(p), p.user_email, p.description]}
        filters={[{ key: 'part', label: 'Paid to', of: part }]}
        total={r => `${count(r.length, 'payment')}, ${nrt(sum(r, x => x.amount))}`}
        columns={[
          { head: 'Paid to', sort: p => person(p).toLowerCase(), cell: p => <Two top={person(p)} under={p.user_display_name ? p.user_email : undefined} /> },
          { head: 'Kind', phone: 'side', cell: p => <Kind>{part(p)}</Kind> }, { head: 'Campaign', sort: title, cell: title },
          { head: 'Amount', right: true, sort: p => Number(p.amount), cell: p => <b>{nrt(p.amount)}</b> }, { head: 'Date', sort: p => p.created_at, cell: p => <span className="whitespace-nowrap">{when(p.created_at)}</span> },
        ]}
        file={{ name: 'netreward-cashback', head: ['Paid to', 'Email', 'Kind', 'Campaign', 'NRT', 'Date'], row: p => [person(p), p.user_email, part(p), title(p), Number(p.amount), p.created_at] }}
        empty="No cashback has been paid yet. It is paid when a person collects a reward." />}
    </div>
  );
}
