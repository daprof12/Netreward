import { act, cardCls, db, useLoad, when } from './lib';
import { Problem } from './ui';
import { Button } from '@/components/ui/Button';

interface Audit { id: string; status: string; reason: string; created_at: string; users: { email: string } | null }
const COL: [string, string][] = [['open', 'Open'], ['in_progress', 'Being looked at'], ['closed', 'Closed']];
export default function Compliance() {
  const { data, error, reload } = useLoad<Audit[]>(() => db.from('user_audits').select('*, users!user_audits_user_id_fkey(email)').order('created_at', { ascending: false }));
  return <div className="space-y-4"><p className="text-sm text-text-secondary">Members that were flagged for a check.</p><Problem text={error} retry={reload} /><div className="grid md:grid-cols-3 gap-4">{COL.map(([k, l]) => { const list = data?.filter((a) => a.status === k) ?? []; return <section key={k} className={`${cardCls} p-4`}><h2 className="font-bold text-sm flex justify-between mb-3">{l}<span className="text-text-secondary">{list.length}</span></h2><ul className="space-y-2">{list.map((a) => <li key={a.id} className="rounded-xl bg-bg-secondary p-3 text-sm"><b className="break-all">{a.users?.email ?? 'Deleted account'}</b><p className="mt-1">{a.reason}</p><div className="flex items-center justify-between mt-2 text-xs text-text-secondary"><span>{when(a.created_at)}</span>{k !== 'closed' && <Button variant="secondary" className="!text-xs" onClick={async () => { await act(() => db.from('user_audits').update({ status: k === 'open' ? 'in_progress' : 'closed' }).eq('id', a.id), 'Saved.'); void reload(); }}>{k === 'open' ? 'Start the check' : 'Close'}</Button>}</div></li>)}{data && !list.length && <li className="text-sm text-text-secondary">None</li>}</ul></section>; })}</div></div>;
}
