import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { btn, Facts, List, PageHead, Stats, Tabs, Tag, Two, Window, type Tone } from '@/components/admin/list';
import { byIds, count, countryOf, loadAll, sum, useRows, words } from '@/lib/adminList';
import { supabase } from '@/lib/supabase';
import { nrt, ui, when } from '@/lib/treasury';
import { usePageTitle } from '@/hooks/usePageTitle';

interface Person { id: string; email: string | null; display_name: string | null; country: string | null }
interface Row { id: string; referrer_id: string; referred_id: string; reward_nrt: number; status: string; created_at: string; by?: Person; who?: Person }
interface Inviter { id: string; person?: Person; all: number; paid: number; waiting: number; earned: number; last: string }

const STATUS: Record<string, [string, Tone]> = { active: ['Bonus paid', 'good'], pending: ['Waiting to earn', 'warn'], expired: ['Ended', 'plain'] };
const Status = ({ s }: { s: string }) => { const [l, t] = STATUS[s] ?? [words(s), 'plain' as Tone]; return <Tag tone={t}>{l}</Tag>; };
const paid = (r: Row) => r.status === 'active';
const mail = (p?: Person) => p?.email ?? 'Deleted account';

async function load(): Promise<Row[]> {
  const rows = await loadAll<Row>((a, b) => supabase.from('referrals').select('id, referrer_id, referred_id, reward_nrt, status, created_at').order('created_at', { ascending: false }).order('id').range(a, b));
  const people = await byIds<Person>(rows.flatMap(r => [r.referrer_id, r.referred_id]), ids => supabase.from('users').select('id, email, display_name, country').in('id', ids));
  return rows.map(r => ({ ...r, by: people.get(r.referrer_id), who: people.get(r.referred_id) }));
}

export default function AdminReferrals() {
  usePageTitle('Admin — Referrals');
  const navigate = useNavigate(), data = useRows(load, ['referrals']), rows = data.rows ?? [];
  const [tab, setTab] = useState<'invites' | 'people'>('invites'), [picked, setPicked] = useState<Record<string, string>>({}), [openId, setOpenId] = useState<string | null>(null);
  const people = useMemo(() => {
    const m = new Map<string, Inviter>();
    for (const r of rows) {
      const x = m.get(r.referrer_id) ?? { id: r.referrer_id, person: r.by, all: 0, paid: 0, waiting: 0, earned: 0, last: r.created_at };
      x.all++; if (paid(r)) { x.paid++; x.earned += Number(r.reward_nrt) || 0; } else if (r.status === 'pending') x.waiting++;
      if (r.created_at > x.last) x.last = r.created_at;
      m.set(r.referrer_id, x);
    }
    return [...m.values()].sort((a, b) => b.paid - a.paid || b.all - a.all);
  }, [rows]);
  const one = people.find(p => p.id === openId) ?? null, theirs = rows.filter(r => r.referrer_id === openId), done = rows.filter(paid), wait = rows.filter(r => r.status === 'pending');

  return (
    <div className="space-y-5">
      <PageHead title="Referrals" sub="Who invited whom, and the bonus paid for it. A bonus is paid when the invited person starts to earn." busy={data.busy} reload={data.reload}><button className={ui.soft} onClick={() => navigate('/admin/config/rewards')}>Change the bonus</button></PageHead>
      <Stats ready={!!data.rows} items={[
        { label: 'People invited', value: rows.length.toLocaleString('en-US'), note: `by ${count(people.length, 'person', 'people')}` }, { label: 'Started to earn', value: String(done.length), note: rows.length ? `${Math.round((done.length / rows.length) * 100)}% of all invites` : undefined, pick: () => { setTab('invites'); setPicked({ status: 'active' }); } },
        { label: 'Not earning yet', value: String(wait.length), note: wait.length ? `${nrt(sum(wait, r => r.reward_nrt))} if all start` : undefined, pick: () => { setTab('invites'); setPicked({ status: 'pending' }); } }, { label: 'Bonus paid', value: nrt(sum(done, r => r.reward_nrt)) },
      ]} />
      <Tabs label="Referrals" on={tab} pick={setTab} items={[['invites', 'Invites'], ['people', 'Inviters']]} />
      {tab === 'invites' ? <List key="invites" data={data} name="Invites" id={r => r.id} hint="Email or name" picked={picked} setPicked={setPicked} date={r => r.created_at} find={r => [r.by?.email, r.by?.display_name, r.who?.email, r.who?.display_name]}
        filters={[{ key: 'status', label: 'State', of: r => r.status, names: s => STATUS[s]?.[0] ?? words(s), order: Object.keys(STATUS) }, { key: 'country', label: 'Country of the new person', of: r => countryOf(r.who?.country) }]}
        total={r => `${count(r.length, 'invite')}, ${nrt(sum(r.filter(paid), x => x.reward_nrt))} paid`}
        columns={[
          { head: 'New person', sort: r => mail(r.who), cell: r => <Two top={mail(r.who)} under={countryOf(r.who?.country)} /> }, { head: 'State', phone: 'side', sort: r => r.status, cell: r => <Status s={r.status} /> },
          { head: 'Invited by', sort: r => mail(r.by), cell: r => <Two top={mail(r.by)} under={r.by?.display_name} /> }, { head: 'Bonus', right: true, sort: r => Number(r.reward_nrt), cell: r => <b>{nrt(r.reward_nrt)}</b> },
          { head: 'Joined', sort: r => r.created_at, cell: r => <span className="whitespace-nowrap">{when(r.created_at)}</span> },
        ]}
        open={r => setOpenId(r.referrer_id)} openLabel={() => 'See inviter'} file={{ name: 'netreward-invites', head: ['Invited by', 'New person', 'Country', 'State', 'Bonus NRT', 'Joined'], row: r => [mail(r.by), mail(r.who), countryOf(r.who?.country), STATUS[r.status]?.[0] ?? r.status, Number(r.reward_nrt), r.created_at] }}
        empty="Nobody was invited yet." />
        : <List key="people" data={{ ...data, rows: data.rows && people } as any} name="Inviters" id={(p: Inviter) => p.id} hint="Email or name" find={p => [p.person?.email, p.person?.display_name]} filters={[{ key: 'country', label: 'Country', of: p => countryOf(p.person?.country) }]}
          columns={[
            { head: 'Person', sort: p => mail(p.person), cell: p => <Two top={mail(p.person)} under={countryOf(p.person?.country)} /> }, { head: 'Invited', right: true, sort: p => p.all, cell: p => p.all }, { head: 'Started to earn', right: true, sort: p => p.paid, cell: p => p.paid },
            { head: 'Bonus received', right: true, sort: p => p.earned, cell: p => <b>{nrt(p.earned)}</b> }, { head: 'Last invite', sort: p => p.last, cell: p => <span className="whitespace-nowrap">{when(p.last)}</span> },
          ]}
          open={p => setOpenId(p.id)} file={{ name: 'netreward-inviters', head: ['Email', 'Country', 'Invited', 'Started to earn', 'Bonus NRT', 'Last invite'], row: p => [mail(p.person), countryOf(p.person?.country), p.all, p.paid, p.earned, p.last] }} empty="Nobody has invited anyone yet." />}
      <Window open={!!one} close={() => setOpenId(null)} title={one?.person?.display_name || 'Inviter'}>
        {one && <>
          <Facts rows={[['Email', mail(one.person), one.person?.email ?? undefined], ['Country', countryOf(one.person?.country)], ['Invited', String(one.all)], ['Started to earn', String(one.paid)], ['Not earning yet', one.waiting > 0 && String(one.waiting)], ['Bonus received', nrt(one.earned)]]} />
          <section><h3 className="font-bold mb-2">People they invited</h3><ul className="divide-y divide-glass-border text-sm max-h-72 overflow-y-auto pr-1">{theirs.map(r => <li key={r.id} className="flex justify-between items-center gap-3 py-2.5"><Two top={mail(r.who)} under={when(r.created_at)} /><Status s={r.status} /></li>)}</ul></section>
          {one.person?.email && <button className={btn.soft} onClick={() => navigate(`/admin/users?q=${encodeURIComponent(one.person!.email!)}`)}>Open the account</button>}
        </>}
      </Window>
    </div>
  );
}
