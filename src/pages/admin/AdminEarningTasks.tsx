import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Pencil, Plus, Trash2, Users } from 'lucide-react';
import { btn, Facts, Kind, List, Note, PageHead, Stats, Tabs, Tag, Two, Window } from '@/components/admin/list';
import PostWindow from '@/components/admin/tasks/PostWindow';
import { loadPaid, loadPosts, loadTasks, name, POST, TASK, toPay, type Post, type Task } from '@/components/admin/tasks/shared';
import TaskForm from '@/components/admin/tasks/TaskForm';
import { count, countryOf, sum, useRows } from '@/lib/adminList';
import { confirmAction } from '@/lib/confirm';
import { channelName, countriesText, hasEnded } from '@/lib/creatorTasks';
import { supabase } from '@/lib/supabase';
import { nrt, when } from '@/lib/treasury';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';

const DO: Record<string, [string, string, string]> = {
  active: ['Open this task?', 'Influencers can see it and join.', 'The task is open.'], paused: ['Pause this task?', 'New influencers cannot join. You can still check and pay posts.', 'The task is paused.'],
  completed: ['Close this task?', 'New influencers cannot join. You can still check and pay posts.', 'The task is closed.'],
};
const TaskTag = ({ t }: { t: Task }) => { const late = t.status === 'active' && hasEnded(t), [l, tone] = TASK[t.status] ?? [t.status, 'plain' as const]; return <Tag tone={late ? 'plain' : tone}>{late ? 'End date over' : l}</Tag>; };

export default function AdminEarningTasks() {
  usePageTitle('Admin — Earning Tasks');
  const { showToast } = useToastStore();
  const [params, setParams] = useSearchParams(), tab = params.get('tab') === 'posts' ? 'posts' : 'tasks', go = (k: string) => setParams(k === 'posts' ? { tab: k } : {}, { replace: true });
  const tasks = useRows(loadTasks), posts = useRows(loadPosts), paid = useRows(loadPaid);
  const [picked, setPicked] = useState<Record<string, string>>({}), [openTask, setOpenTask] = useState<string | null>(null), [openPost, setOpenPost] = useState<string | null>(null), [edit, setEdit] = useState<Task | 'new' | null>(null);
  const all = tasks.rows ?? [], sent = posts.rows ?? [], money = paid.rows ?? [], byId = new Map(all.map(t => [t.id, t])), ready = !!tasks.rows && !!posts.rows && !!paid.rows;
  const t = all.find(x => x.id === openTask) ?? null, p = sent.find(x => x.id === openPost) ?? null;
  const n = (s: string, id?: string) => sent.filter(x => x.status === s && (!id || x.task_id === id)).length, spent = (id: string) => sum(money.filter(m => m.task_id === id), m => m.amount_nrt), joined = (id: string) => sent.filter(x => x.task_id === id).length;
  const reload = async () => { await Promise.all([tasks.reload(), posts.reload(), paid.reload()]); };
  const show = (filter: Record<string, string>) => { setPicked(filter); setOpenTask(null); go('posts'); };
  const due = sent.filter(x => x.status === 'approved');

  const change = async (x: Task, status: string) => {
    if (!(await confirmAction({ title: DO[status][0], message: DO[status][1], details: [['Task', x.title]], confirmLabel: 'Yes' }))) return;
    const { data, error } = await supabase.from('earning_tasks').update({ status }).eq('id', x.id).select('id');
    showToast(error?.message || (data?.length ? DO[status][2] : 'Nothing was changed. Refresh the page and try again.'), error || !data?.length ? 'error' : 'success'); void tasks.reload();
  };
  const remove = async (x: Task) => {
    if (!(await confirmAction({ title: 'Delete this task?', message: 'Nobody has joined it yet. This cannot be undone.', details: [['Task', x.title]], confirmLabel: 'Delete', danger: true }))) return;
    // Asked again now, because deleting a task also deletes the posts and payments that belong to it.
    const { count: now, error: e } = await supabase.from('earning_task_enrollments').select('id', { count: 'exact', head: true }).eq('task_id', x.id);
    if (e || now) { showToast(e?.message || 'Somebody just joined this task. Close it instead.', 'error'); return void reload(); }
    const { data, error } = await supabase.from('earning_tasks').delete().eq('id', x.id).select('id');
    showToast(error?.message || (data?.length ? 'Task deleted.' : 'Nothing was changed. Refresh the page and try again.'), error || !data?.length ? 'error' : 'success'); setOpenTask(null); void tasks.reload();
  };
  return (
    <div className="space-y-5">
      <PageHead title="Earning Tasks" sub="Paid posts by influencers: make a task, check the posts, pay them." busy={tasks.busy || posts.busy || paid.busy} reload={reload}><button className={btn.strong} onClick={() => setEdit('new')}><Plus size={16} aria-hidden="true" />New task</button></PageHead>
      <Stats ready={ready} items={[
        { label: 'Posts to check', value: String(n('submitted')), warn: n('submitted') > 0, note: n('submitted') ? undefined : 'Nothing to do', pick: () => show({ status: 'submitted' }) }, { label: 'Approved, not paid', value: String(due.length), warn: due.length > 0, note: due.length ? nrt(sum(due, x => toPay(x, byId.get(x.task_id)))) : 'Nothing to do', pick: () => show({ status: 'approved' }) },
        { label: 'Paid to influencers', value: nrt(sum(money, m => m.amount_nrt)), note: count(new Set(money.map(m => m.enrollment_id)).size, 'post') }, { label: 'Open tasks', value: String(all.filter(x => x.status === 'active' && !hasEnded(x)).length), note: `${count(sent.length, 'time joined', 'times joined')}` },
      ]} />
      <Tabs label="Earning tasks" on={tab} pick={go} items={[['tasks', 'Tasks'], ['posts', 'Influencers and posts', n('submitted') + due.length]]} />
      {tab === 'tasks' ? <List key="t" data={tasks} name="Tasks" id={x => x.id} hint="Title" find={x => [x.title, x.description]} date={x => x.created_at}
        filters={[{ key: 'status', label: 'Status', of: x => x.status, names: s => TASK[s]?.[0] ?? s, order: ['active', 'draft', 'paused', 'completed'] }]}
        columns={[
          { head: 'Task', sort: x => x.title.toLowerCase(), cell: x => <Two top={x.title} under={(x.promotion_channels ?? []).map(channelName).join(', ')} /> }, { head: 'Status', phone: 'side', sort: x => x.status, cell: x => <TaskTag t={x} /> },
          { head: 'Pay per post', right: true, sort: x => Number(x.price_nrt), cell: x => nrt(x.price_nrt) }, { head: 'Joined', right: true, sort: x => joined(x.id), cell: x => <Two top={joined(x.id)} under={n('submitted', x.id) ? `${n('submitted', x.id)} to check` : undefined} /> },
          { head: 'Paid', right: true, sort: x => spent(x.id), cell: x => nrt(spent(x.id)) }, { head: 'Ends', sort: x => x.end_date ?? '9', cell: x => <span className="whitespace-nowrap">{x.end_date ? when(x.end_date) : 'No end date'}</span> },
        ]}
        total={r => count(r.length, 'task')} open={x => setOpenTask(x.id)}
        file={{ name: 'netreward-tasks', head: ['Task', 'Status', 'Pay per post', 'Joined', 'Paid NRT', 'Limit NRT', 'Starts', 'Ends'], row: x => [x.title, x.status, Number(x.price_nrt), joined(x.id), spent(x.id), x.payout_cap_nrt, x.start_date, x.end_date] }} empty="No tasks yet. Make the first one." />
      : <List key="p" data={posts} name="Influencers and posts" id={x => x.id} hint="Influencer, email or task" picked={picked} setPicked={setPicked} date={x => x.submitted_at ?? x.enrolled_at} find={x => [x.person?.display_name, x.person?.email, byId.get(x.task_id)?.title]}
        filters={[
          { key: 'status', label: 'Status', of: x => x.status, names: s => POST[s]?.[0] ?? s, order: ['submitted', 'approved', 'enrolled', 'rejected', 'paid'] }, { key: 'task', label: 'Task', of: x => x.task_id, names: v => byId.get(v)?.title ?? 'Unknown' },
          { key: 'channel', label: 'Channel', of: x => x.promotion_channel || 'None', names: channelName }, { key: 'country', label: 'Country', of: x => countryOf(x.country || x.person?.country) },
        ]}
        columns={[
          { head: 'Influencer', sort: x => name(x).toLowerCase(), cell: x => <Two top={name(x)} under={x.person?.display_name ? x.person.email : undefined} /> }, { head: 'Status', phone: 'side', sort: x => x.status, cell: x => <Tag tone={POST[x.status]?.[1] ?? 'plain'}>{POST[x.status]?.[0] ?? x.status}</Tag> },
          { head: 'Task', cell: x => byId.get(x.task_id)?.title ?? 'Unknown' }, { head: 'Channel', cell: x => <Kind>{channelName(x.promotion_channel || 'None')}</Kind> },
          { head: 'Pay', right: true, sort: x => amount(x), cell: x => <Two top={nrt(amount(x))} under={x.status === 'paid' ? 'Paid' : undefined} /> }, { head: 'Last step', sort: x => x.submitted_at ?? x.enrolled_at, cell: x => <span className="whitespace-nowrap">{when(x.submitted_at ?? x.enrolled_at)}</span> },
        ]}
        total={r => count(r.length, 'influencer')} open={(x: Post) => setOpenPost(x.id)} openLabel={x => (x.status === 'submitted' ? 'Check' : x.status === 'approved' ? 'Pay' : 'Open')}
        file={{ name: 'netreward-posts', head: ['Influencer', 'Email', 'Country', 'Task', 'Channel', 'Post', 'Status', 'NRT', 'Views', 'Likes', 'Comments', 'Shares', 'Joined', 'Sent'], row: x => [x.person?.display_name, x.person?.email, countryOf(x.country || x.person?.country), byId.get(x.task_id)?.title, x.promotion_channel, x.submission_url, x.status, amount(x), x.views, x.likes, x.comments, x.shares, x.enrolled_at, x.submitted_at] }} empty="No influencer has joined a task yet." />}

      <Window open={!!t && !edit} close={() => setOpenTask(null)} title={t?.title ?? 'Task'}>{t && <>
        <div className="flex items-center justify-between gap-3"><Two top={`${nrt(t.price_nrt)} per post`} under={countriesText(t)} /><TaskTag t={t} /></div>
        {t.cover_image_url && <img src={t.cover_image_url} alt="" className="w-full h-40 object-cover rounded-xl border border-glass-border" />}
        {t.description && <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{t.description}</p>}
        <Facts rows={[['Channels', (t.promotion_channels ?? []).map(channelName).join(', ')], ['Bonus after 24 hours', Number(t.bonus_24h_nrt) > 0 && nrt(t.bonus_24h_nrt!)], ['Bonus after 7 days', Number(t.bonus_7d_nrt) > 0 && nrt(t.bonus_7d_nrt!)], ['Joined', `${joined(t.id)}${t.max_submissions ? ` of ${t.max_submissions}` : ''}`], ['Posts to check', String(n('submitted', t.id))], ['Paid', `${nrt(spent(t.id))}${t.payout_cap_nrt ? ` of ${nrt(t.payout_cap_nrt)}` : ''}`], ['Starts', when(t.start_date)], ['Ends', t.end_date ? when(t.end_date) : 'No end date']]} />
        <button className={`${btn.strong} w-full`} onClick={() => show({ task: t.id })}><Users size={16} aria-hidden="true" />Influencers and posts</button>
        {joined(t.id) > 0 && <Note tone="plain">People joined this task, so it cannot be deleted. Close it instead.</Note>}
        <div className="flex flex-wrap gap-2 border-t border-glass-border pt-4">
          {t.status !== 'active' && <button className={btn.good} onClick={() => change(t, 'active')}>Open</button>}{t.status === 'active' && <button className={btn.soft} onClick={() => change(t, 'paused')}>Pause</button>}{(t.status === 'active' || t.status === 'paused') && <button className={btn.soft} onClick={() => change(t, 'completed')}>Close</button>}
          <button className={btn.soft} onClick={() => setEdit(t)}><Pencil size={16} aria-hidden="true" />Edit</button>{posts.rows && joined(t.id) === 0 && <button className={`${btn.bad} sm:ml-auto`} onClick={() => remove(t)}><Trash2 size={16} aria-hidden="true" />Delete</button>}
        </div></>}</Window>
      <Window open={!!p} close={() => setOpenPost(null)} title="Post">{p && <PostWindow key={`${p.id}${p.status}`} p={p} task={byId.get(p.task_id)} paid={money.filter(m => m.enrollment_id === p.id)} reload={reload} />}</Window>
      <Window open={!!edit} close={() => setEdit(null)} title={edit === 'new' ? 'New task' : 'Edit task'} wide>{edit && <TaskForm task={edit === 'new' ? null : edit} spent={edit === 'new' ? 0 : spent(edit.id)} close={() => setEdit(null)} saved={() => { setEdit(null); void tasks.reload(); }} />}</Window>
    </div>
  );
  function amount(x: Post) { return x.status === 'paid' ? sum(money.filter(m => m.enrollment_id === x.id), m => m.amount_nrt) || Number(x.nrt_earned) : toPay(x, byId.get(x.task_id)); }
}
