import { useState } from 'react';
import { Send } from 'lucide-react';
import { btn, Chat, Facts, Kind, List, PageHead, Stats, Tag, Two, Window, type Tone } from '@/components/admin/list';
import { count, loadAll, useRows, words } from '@/lib/adminList';
import { readableId } from '@/lib/readableId';
import { supabase } from '@/lib/supabase';
import { daysAgo, message, ui, when } from '@/lib/treasury';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';

interface Message { id: string; message: string | null; is_admin: boolean | null; created_at: string }
interface Ticket { id: string; user_id: string | null; category: string | null; subject: string | null; description: string | null; status: string; priority?: string; created_at: string; updated_at: string; reference_id: string | null; users: { email: string; display_name: string | null } | null; ticket_messages: Message[] }
const STATUS: Record<string, [string, Tone]> = { open: ['New', 'bad'], in_progress: ['Being answered', 'warn'], resolved: ['Solved', 'good'], closed: ['Closed', 'plain'] };
const PRIORITY: Record<string, [string, Tone]> = { critical: ['Urgent', 'bad'], high: ['High', 'warn'], medium: ['Normal', 'plain'], low: ['Low', 'plain'] };
const RANK = ['critical', 'high', 'medium', 'low'];
const busyOnes = (t: Ticket) => t.status === 'open' || t.status === 'in_progress';
const last = (t: Ticket) => t.ticket_messages.at(-1);
/** The person wrote last, so an answer is due. */
const due = (t: Ticket) => busyOnes(t) && !last(t)?.is_admin;
const who = (t: Ticket) => t.users?.display_name || t.users?.email || 'Deleted account';

const load = async () => (await loadAll<Ticket>((a, b) => supabase.from('support_tickets').select('*, ticket_messages(*), users(email, display_name)').order('created_at', { ascending: false }).order('id').range(a, b)))
  .map(t => ({ ...t, ticket_messages: [...(t.ticket_messages ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at)) }));
const Status = ({ s }: { s: string }) => { const [l, t] = STATUS[s] ?? [words(s), 'plain' as Tone]; return <Tag tone={t}>{l}</Tag>; };

export default function AdminSupport() {
  usePageTitle('Admin — Support');
  const { showToast } = useToastStore(), me = useAuthStore(s => s.user?.id);
  const data = useRows(load, ['support_tickets']);
  const rows = data.rows ?? [], open = rows.filter(busyOnes), waiting = rows.filter(due);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [openId, setOpenId] = useState<string | null>(null), [reply, setReply] = useState(''), [busy, setBusy] = useState(false);
  const t = rows.find(x => x.id === openId) ?? null;

  const change = async (x: Ticket, updates: Partial<Ticket>, done: string) => {
    setBusy(true);
    const { data: hit, error } = await supabase.from('support_tickets').update(updates).eq('id', x.id).select('id');
    setBusy(false);
    if (error || !hit?.length) return showToast(error?.message || 'Nothing was changed. Refresh the page and try again.', 'error');
    if (done) showToast(done, 'success');
    await data.reload();
  };
  const send = async () => {
    if (!t || !reply.trim() || busy) return;
    setBusy(true);
    const { error } = await supabase.from('ticket_messages').insert({ ticket_id: t.id, sender_id: me, is_admin: true, message: reply.trim() });
    setBusy(false);
    if (error) return showToast(message(error), 'error');
    setReply('');
    if (t.status === 'in_progress') { showToast('Answer sent.', 'success'); await data.reload(); } else await change(t, { status: 'in_progress' }, 'Answer sent.');
  };

  return (
    <div className="space-y-5">
      <PageHead title="Support Tickets" sub="Questions from people who use NetReward. They get a notice when you answer." busy={data.busy} reload={data.reload} />
      <Stats ready={!!data.rows} items={[
        { label: 'Waiting for an answer', value: String(waiting.length), warn: waiting.length > 0, note: waiting.length ? `Oldest: ${daysAgo(waiting.at(-1)!.created_at)}` : 'Nothing to do', pick: () => setPicked({ turn: 'us' }) },
        { label: 'Still open', value: String(open.length), note: 'New or being answered' },
        { label: 'Solved', value: String(rows.filter(x => x.status === 'resolved').length), pick: () => setPicked({ status: 'resolved' }) },
        { label: 'All tickets', value: String(rows.length), pick: () => setPicked({}) },
      ]} />
      <List data={data} name="Tickets" id={x => x.id} hint="Subject, text, person or ticket number" picked={picked} setPicked={setPicked} date={x => x.created_at}
        find={x => [x.subject, x.description, x.users?.email, x.users?.display_name]} ids={x => [x.id, x.reference_id]}
        filters={[
          { key: 'turn', label: 'Turn', of: x => (due(x) ? 'us' : busyOnes(x) ? 'them' : 'none'), names: { us: 'We answer next', them: 'The person answers next', none: 'Finished' }, order: ['us', 'them', 'none'] },
          { key: 'status', label: 'Status', of: x => x.status, names: s => STATUS[s]?.[0] ?? words(s), order: Object.keys(STATUS) },
          { key: 'priority', label: 'Priority', of: x => x.priority ?? 'medium', names: s => PRIORITY[s]?.[0] ?? words(s), order: RANK },
          { key: 'category', label: 'Topic', of: x => x.category ?? 'other', names: words },
        ]}
        total={x => `${count(x.length, 'ticket')}, ${x.filter(due).length} waiting for an answer`}
        columns={[
          { head: 'Question', sort: x => (x.subject ?? '').toLowerCase(), cell: x => <Two top={x.subject || 'No subject'} under={`${readableId('TKT', x.id)}, ${who(x)}`} /> },
          { head: 'Status', phone: 'side', sort: x => x.status, cell: x => <Status s={x.status} /> },
          { head: 'Priority', sort: x => RANK.indexOf(x.priority ?? 'medium'), cell: x => { const [l, tone] = PRIORITY[x.priority ?? 'medium'] ?? ['Normal', 'plain' as Tone]; return <Tag tone={tone}>{l}</Tag>; } },
          { head: 'Topic', sort: x => x.category ?? '', cell: x => <Kind>{words(x.category ?? 'other')}</Kind> },
          { head: 'Asked', sort: x => x.created_at, cell: x => when(x.created_at) },
          { head: 'Last message', sort: x => last(x)?.created_at ?? x.created_at, cell: x => { const m = last(x); return m ? <Two top={m.is_admin ? 'From us' : 'From the person'} under={when(m.created_at)} /> : 'None yet'; } },
        ]}
        open={x => { setOpenId(x.id); setReply(''); }} openLabel={x => (due(x) ? 'Answer' : 'Open')}
        file={{ name: 'netreward-support', head: ['Ticket', 'Person', 'Email', 'Topic', 'Subject', 'Text', 'Status', 'Priority', 'Messages', 'Asked'], row: x => [readableId('TKT', x.id), x.users?.display_name, x.users?.email, x.category, x.subject, x.description, x.status, x.priority, x.ticket_messages.length, x.created_at] }}
        empty="No questions yet." />

      <Window open={!!t} close={() => setOpenId(null)} title={t?.subject || 'Ticket'} busy={busy} wide>
        {t && <>
          <div className="flex flex-wrap items-end justify-between gap-3"><Status s={t.status} />{t.priority && <div><label className={ui.label} htmlFor="s-pr">Priority</label><select id="s-pr" className={`${ui.input} !w-auto`} disabled={busy} value={t.priority} onChange={e => change(t, { priority: e.target.value }, 'Priority changed.')}>{RANK.map(p => <option key={p} value={p}>{PRIORITY[p][0]}</option>)}</select></div>}</div>
          <Facts rows={[['Ticket', readableId('TKT', t.id), t.id], ['From', who(t)], ['Email', t.users?.email], ['Topic', words(t.category ?? 'other')], ['About', t.reference_id ? t.reference_id.slice(0, 8).toUpperCase() : null, t.reference_id ?? undefined], ['Asked', when(t.created_at)]]} />
          {t.description && <section><h3 className="font-bold mb-2">Question</h3><p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere] rounded-xl bg-bg-secondary border border-glass-border px-4 py-3">{t.description}</p></section>}
          <section><h3 className="font-bold mb-2">Messages</h3><Chat items={t.ticket_messages.filter((m, i) => !(i === 0 && !m.is_admin && m.message === t.description)).map(m => ({ who: m.is_admin ? 'Support' : who(t), mine: !!m.is_admin, text: m.message ?? '', at: when(m.created_at) }))} /></section>
          {t.status !== 'closed' && <div><label className={ui.label} htmlFor="s-reply">Your answer</label><textarea id="s-reply" rows={3} maxLength={4000} className={`${ui.input} py-3`} value={reply} onChange={e => setReply(e.target.value)} />{!busyOnes(t) && <p className="text-xs text-text-secondary mt-1.5">Sending an answer opens the ticket again.</p>}</div>}
          <div className="flex flex-wrap gap-2 justify-end">
            {busyOnes(t) ? <><button className={btn.soft} disabled={busy} onClick={() => change(t, { status: 'closed' }, 'Ticket closed.')}>Close without a solution</button><button className={btn.soft} disabled={busy} onClick={() => change(t, { status: 'resolved' }, 'Marked as solved. The person was told.')}>Mark as solved</button></>
              : <button className={btn.soft} disabled={busy} onClick={() => change(t, { status: 'in_progress' }, 'Ticket is open again.')}>Open again</button>}
            {t.status !== 'closed' && <button className={btn.strong} disabled={busy || !reply.trim()} onClick={send}><Send size={16} aria-hidden="true" />{busy ? 'Sending' : 'Send'}</button>}
          </div>
        </>}
      </Window>
    </div>
  );
}
