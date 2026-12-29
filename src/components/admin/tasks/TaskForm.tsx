import { useState, type FormEvent, type ReactNode } from 'react';
import { ImagePlus, Paperclip, X } from 'lucide-react';
import { btn } from '@/components/admin/list';
import { COUNTRIES } from '@/lib/countries';
import { channelName } from '@/lib/creatorTasks';
import { webLink } from '@/lib/links';
import { supabase } from '@/lib/supabase';
import { message, readNumber, ui } from '@/lib/treasury';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { CHANNELS, METRICS, type Resource, type Task } from './shared';

const field = (iso?: string | null) => { if (!iso) return ''; const d = new Date(iso); return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const num = (v?: number | null) => (Number(v) ? String(Number(v)) : '');
const PICTURES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
/** Files that run as a page or a program are refused, because everybody can open this folder. */
const FILES: Record<string, string> = { ...PICTURES, 'application/pdf': 'pdf', 'video/mp4': 'mp4', 'application/zip': 'zip', 'application/x-zip-compressed': 'zip', 'text/plain': 'txt' };

export default function TaskForm({ task, spent, close, saved }: { task: Task | null; spent: number; close: () => void; saved: () => void }) {
  const { user } = useAuthStore(), { showToast } = useToastStore();
  const [f, setF] = useState({
    title: task?.title ?? '', description: task?.description ?? '', script_example: task?.script_example ?? '', instructions: task?.instructions ?? '', cover_video_url: task?.cover_video_url ?? '',
    price: num(task?.price_nrt), day: num(task?.bonus_24h_nrt), week: num(task?.bonus_7d_nrt), start: field(task?.start_date ?? new Date().toISOString()), end: field(task?.end_date), most: num(task?.max_submissions), cap: num(task?.payout_cap_nrt),
  });
  const [cover, setCover] = useState(task?.cover_image_url ?? ''), [files, setFiles] = useState<Resource[]>(task?.resources ?? []), [channels, setChannels] = useState(task?.promotion_channels ?? []);
  const [countries, setCountries] = useState((task?.target_countries ?? []).filter(c => c.toLowerCase() !== 'global')), [per, setPer] = useState<Record<string, string>>(Object.fromEntries(METRICS.map(([, , c]) => [c, num(task?.performance_config?.[c])])));
  const [error, setError] = useState(''), [busy, setBusy] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setError(''); setF(o => ({ ...o, [k]: e.target.value })); };
  const input = (k: keyof typeof f, label: string, more: object = {}) => <div><label className={ui.label} htmlFor={`t-${k}`}>{label}</label><input id={`t-${k}`} className={ui.input} value={f[k]} onChange={set(k)} {...more} /></div>;
  const area = (k: keyof typeof f, label: string, rows: number) => <div><label className={ui.label} htmlFor={`t-${k}`}>{label}</label><textarea id={`t-${k}`} rows={rows} maxLength={4000} className={`${ui.input} py-3`} value={f[k]} onChange={set(k)} /></div>;

  const upload = async (list: FileList | null, picture: boolean) => {
    if (!list?.length) return;
    setError(''); setBusy(picture ? 'cover' : 'files');
    try {
      for (const file of Array.from(list)) {
        const ext = (picture ? PICTURES : FILES)[file.type];
        if (!ext) throw new Error(picture ? 'Choose a PNG, JPG or WebP picture.' : `${file.name}: choose a picture, PDF, MP4, ZIP or text file.`);
        if (file.size > (picture ? 5e6 : 25e6)) throw new Error(`${file.name} is larger than ${picture ? 5 : 25} MB.`);
        const path = `${picture ? 'covers' : 'resources'}/${crypto.randomUUID()}.${ext}`, { error: e } = await supabase.storage.from('earning-tasks').upload(path, file, { contentType: file.type });
        if (e) throw e;
        const url = supabase.storage.from('earning-tasks').getPublicUrl(path).data.publicUrl;
        if (picture) setCover(url); else setFiles(o => [...o, { name: file.name, url, type: file.type }]);
      }
    } catch (e) { setError(message(e)); } finally { setBusy(''); }
  };
  const submit = async (status?: 'active' | 'draft') => {
    const money = (v: string) => (v.trim() ? readNumber(v) : 0), price = readNumber(f.price), day = money(f.day), week = money(f.week), cap = money(f.cap), most = f.most.trim() ? Number(f.most) : null;
    const start = new Date(f.start), end = f.end ? new Date(f.end) : null, rates = Object.entries(per).map(([k, v]) => [k, money(v)] as const);
    if (f.title.trim().length < 3) return setError('Write a title of at least 3 letters.');
    if (!price) return setError('Write how much NRT one post pays.');
    if (day == null || week == null || cap == null || rates.some(([, v]) => v == null)) return setError('Write the amounts in digits, or leave them empty.');
    if (most != null && (!Number.isInteger(most) || most < 1)) return setError('The highest number of influencers must be a whole number.');
    if (isNaN(+start)) return setError('Choose when the task starts.');
    if (end && (isNaN(+end) || end <= start)) return setError('The task must end after it starts.');
    if (cap && cap < price) return setError('The spending limit is smaller than the pay for one post.');
    if (cap && cap < spent) return setError(`${spent} NRT was already paid for this task. The limit cannot be smaller.`);
    if (f.cover_video_url.trim() && !webLink(f.cover_video_url.trim())) return setError('The video must be a whole web address, starting with https://.');
    if (!channels.length) return setError('Choose at least one channel.');
    setBusy('save');
    const row = {
      title: f.title.trim(), description: f.description.trim(), script_example: f.script_example.trim(), instructions: f.instructions.trim(), cover_image_url: cover, cover_video_url: f.cover_video_url.trim(), resources: files, price_nrt: price, bonus_24h_nrt: day, bonus_7d_nrt: week,
      start_date: start.toISOString(), end_date: end?.toISOString() ?? null, promotion_channels: channels, target_countries: countries, max_submissions: most, payout_cap_nrt: cap || null, performance_config: Object.fromEntries(rates), ...(status ? { status } : {}),
    };
    const { data, error: e } = await (task ? supabase.from('earning_tasks').update(row).eq('id', task.id).select('id') : supabase.from('earning_tasks').insert({ ...row, created_by: user?.id }).select('id'));
    setBusy('');
    if (e || !data?.length) return setError(e?.message || 'Nothing was changed. Refresh the page and try again.');
    showToast(task ? 'Changes saved.' : status === 'active' ? 'The task is open. Influencers can join.' : 'Saved as a draft.', 'success'); saved();
  };
  const part = (title: string, children: ReactNode, note?: string) => <fieldset className="border-t border-glass-border pt-4 space-y-3"><legend className="sr-only">{title}</legend><h3 className="font-bold">{title}</h3>{note && <p className="text-sm text-text-secondary !mt-1">{note}</p>}{children}</fieldset>;
  const pick = 'min-h-10 px-3 rounded-lg border text-sm font-bold';
  return <form className="space-y-4" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); void submit(task ? undefined : 'active'); }}>
    {input('title', 'Title', { 'data-autofocus': true, maxLength: 120 })}{area('description', 'What it is about', 3)}{area('instructions', 'What the influencer has to do', 4)}{area('script_example', 'Example text for the post', 3)}
    {part('Picture, video and files', <>
      {cover && <div className="relative"><img src={cover} alt="Cover of the task" className="w-full h-40 object-cover rounded-xl border border-glass-border" /><button type="button" aria-label="Remove the picture" className="absolute top-2 right-2 w-10 h-10 rounded-xl bg-black/70 text-white flex items-center justify-center" onClick={() => setCover('')}><X size={18} /></button></div>}
      <div className="flex flex-wrap gap-2">
        <label className={`${ui.soft} cursor-pointer focus-within:ring-2`}><ImagePlus size={16} aria-hidden="true" />{busy === 'cover' ? 'Uploading' : cover ? 'Change picture' : 'Add a picture'}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={e => { void upload(e.target.files, true); e.target.value = ''; }} /></label>
        <label className={`${ui.soft} cursor-pointer focus-within:ring-2`}><Paperclip size={16} aria-hidden="true" />{busy === 'files' ? 'Uploading' : 'Add files for influencers'}<input type="file" multiple accept={Object.keys(FILES).join(',')} className="sr-only" onChange={e => { void upload(e.target.files, false); e.target.value = ''; }} /></label></div>
      {files.length > 0 && <ul>{files.map((x, i) => <li key={x.url} className="flex items-center justify-between gap-3 text-sm border-b border-glass-border"><span className="min-w-0 truncate">{x.name}</span><button type="button" className="w-11 h-11 flex items-center justify-center shrink-0" aria-label={`Remove ${x.name}`} onClick={() => setFiles(o => o.filter((_, j) => j !== i))}><X size={16} /></button></li>)}</ul>}
      {input('cover_video_url', 'Video address', { type: 'url', placeholder: 'https://' })}</>)}
    {part('Pay, in NRT', <>
      <div className="grid sm:grid-cols-3 gap-3">{input('price', 'For one post', { inputMode: 'decimal' })}{input('day', 'Bonus after 24 hours', { inputMode: 'decimal' })}{input('week', 'Bonus after 7 days', { inputMode: 'decimal' })}</div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">{METRICS.map(([k, l, c]) => <div key={c}><label className={ui.label} htmlFor={`t-${c}`}>Per {l === 'Friends invited' ? 'friend' : l.slice(0, -1).toLowerCase()}</label><input id={`t-${c}`} inputMode="decimal" className={ui.input} value={per[c]} onChange={e => { setError(''); setPer(o => ({ ...o, [c]: e.target.value })); }} data-k={k} /></div>)}</div>
      <div className="grid sm:grid-cols-2 gap-3">{input('cap', 'Spend at most', { inputMode: 'decimal', placeholder: 'No limit' })}{input('most', 'Influencers at most', { inputMode: 'numeric', placeholder: 'No limit' })}</div></>)}
    {part('When and where', <>
      <div className="grid sm:grid-cols-2 gap-3">{input('start', 'Starts, your time', { type: 'datetime-local' })}{input('end', 'Ends, your time (can be empty)', { type: 'datetime-local' })}</div>
      <div><p className={ui.label}>Channels</p><div className="flex flex-wrap gap-2">{CHANNELS.map(c => { const on = channels.includes(c); return <button key={c} type="button" aria-pressed={on} className={`${pick} ${on ? 'bg-accent-primary text-white border-transparent' : 'border-glass-border'}`} onClick={() => { setError(''); setChannels(o => (on ? o.filter(x => x !== c) : [...o, c])); }}>{channelName(c)}</button>; })}</div></div>
      <div><label className={ui.label} htmlFor="t-country">Countries. Empty means everywhere.</label><select id="t-country" className={ui.input} value="" onChange={e => { const c = e.target.value; if (c) setCountries(o => (o.includes(c) ? o : [...o, c])); }}><option value="">Add a country</option>{COUNTRIES.filter(c => !countries.includes(c.name)).map(c => <option key={c.code}>{c.name}</option>)}</select>
        {countries.length > 0 && <div className="flex flex-wrap gap-2 mt-2">{countries.map(c => <button key={c} type="button" className={`${pick} border-glass-border inline-flex items-center gap-1.5`} aria-label={`Remove ${c}`} onClick={() => setCountries(o => o.filter(x => x !== c))}>{c}<X size={14} aria-hidden="true" /></button>)}</div>}</div></>)}
    {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
    <div className="flex flex-wrap gap-2 justify-end border-t border-glass-border pt-4"><button type="button" className={btn.soft} onClick={close}>Cancel</button>{!task && <button type="button" className={btn.soft} disabled={!!busy} onClick={() => submit('draft')}>Save as a draft</button>}<button className={btn.strong} disabled={!!busy}>{busy === 'save' ? 'Saving' : task ? 'Save' : 'Open the task'}</button></div>
  </form>;
}
