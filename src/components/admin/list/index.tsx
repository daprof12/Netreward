import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, Circle, Clock, Copy, Download, RefreshCw, Search, X, XCircle, type LucideIcon } from 'lucide-react';
import { ListState, More } from '@/components/admin/treasury/ListParts';
import Flag from '@/components/ui/Flag';
import Modal from '@/components/ui/Modal';
import Picker from '@/components/ui/Picker';
import { countryCode } from '@/lib/countryName';
import { useToastStore } from '@/stores/useToastStore';
import { idMatches } from '@/lib/readableId';
import { saveTable, ui } from '@/lib/treasury';
import { wasCut, type Rows } from '@/lib/adminList';

export type Tone = 'good' | 'warn' | 'bad' | 'plain' | 'info';
const TONE: Record<Tone, [string, LucideIcon]> = {
  good: [ui.good, CheckCircle2], warn: [ui.warn, Clock], bad: [ui.bad, XCircle], info: ['text-blue-700 dark:text-blue-400', AlertTriangle], plain: ['text-text-secondary', Circle],
};
/** A state in words with a sign, so it never depends on colour alone. */
export function Tag({ tone, icon, children }: { tone: Tone; icon?: LucideIcon; children: ReactNode }) {
  const [c, Sign] = TONE[tone], I = icon ?? Sign;
  return <span className={`inline-flex items-center gap-1.5 text-sm font-bold whitespace-nowrap ${c}`}><I size={15} aria-hidden="true" className="shrink-0" />{children}</span>;
}
/** A kind of thing, such as an account type. */
export const Kind = ({ children }: { children: ReactNode }) => <span className="inline-block px-2 py-0.5 rounded-lg bg-bg-secondary border border-glass-border text-xs font-bold whitespace-nowrap">{children}</span>;
export const Two = ({ top, under, title }: { top: ReactNode; under?: ReactNode; title?: string }) => <span className="block min-w-0" title={title}><span className="block font-bold [overflow-wrap:anywhere]">{top}</span>{under && <span className="block text-xs text-text-secondary [overflow-wrap:anywhere]">{under}</span>}</span>;

export function PageHead({ title, sub, busy, reload, children }: { title: string; sub: string; busy?: boolean; reload?: () => void; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0"><h1 className="text-2xl font-black">{title}</h1><p className="text-sm text-text-secondary mt-1 max-w-2xl">{sub}</p></div>
      <div className="flex flex-wrap gap-2">{reload && <button className={ui.soft} disabled={busy} onClick={reload}><RefreshCw size={16} aria-hidden="true" className={busy ? 'animate-spin' : ''} />Refresh</button>}{children}</div>
    </header>
  );
}

export interface Stat { label: string; value: string; note?: string; warn?: boolean; pick?: () => void }
/** Null values mean "not known yet": a dash, never a 0 that is not true. */
export function Stats({ items, ready }: { items: Stat[]; ready: boolean }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{items.map(s => {
      const inside = <><span className="block text-xs font-bold text-text-secondary">{s.label}</span><span className={`block text-xl font-black mt-1 [overflow-wrap:anywhere] tabular-nums ${ready && s.warn ? ui.warn : ''}`}>{ready ? s.value : '–'}</span>{s.note && <span className="block text-xs text-text-secondary mt-1">{ready ? s.note : ' '}</span>}</>;
      return s.pick
        ? <button key={s.label} onClick={s.pick} className={`${ui.card} p-4 text-left hover:border-accent-primary transition-colors`}>{inside}</button>
        : <div key={s.label} className={`${ui.card} p-4`}>{inside}</div>;
    })}</div>
  );
}

export function Tabs<K extends string>({ items, on, pick, label }: { items: [key: K, label: string, waiting?: number][]; on: K; pick: (k: K) => void; label: string }) {
  return <div role="tablist" aria-label={label} className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">{items.map(([k, l, n]) => (
    <button key={k} role="tab" aria-selected={on === k} onClick={() => pick(k)} className={`min-h-11 px-4 rounded-xl text-sm font-bold whitespace-nowrap border ${on === k ? 'bg-accent-primary text-white border-accent-primary' : 'border-glass-border hover:bg-bg-secondary'}`}>{l}{!!n && <span className={`ml-2 px-1.5 py-0.5 rounded-md text-xs ${on === k ? 'bg-black/25' : 'bg-bg-secondary'}`}>{n.toLocaleString('en-US')}</span>}</button>))}</div>;
}

export interface Column<T> {
  head: string;
  cell: (r: T) => ReactNode;
  /** Makes the column sortable. */
  sort?: (r: T) => string | number;
  right?: boolean;
  /** On a phone the first column is the title of the card. 'side' stands beside it, 'hide' is left out. */
  phone?: 'side' | 'hide';
}
export interface Filter<T> { key: string; label: string; of: (r: T) => string; names?: Record<string, string> | ((v: string) => string); order?: string[]; /** The values are countries. */ flag?: boolean }
interface ListProps<T> {
  data: Rows<T>;
  name: string;
  columns: Column<T>[];
  id: (r: T) => string;
  /** Words to search in. */
  find: (r: T) => (string | null | undefined)[];
  ids?: (r: T) => (string | null | undefined)[];
  hint: string;
  filters?: Filter<T>[];
  picked?: Record<string, string>;
  setPicked?: (v: Record<string, string>) => void;
  date?: (r: T) => string | null | undefined;
  start?: string;
  open?: (r: T) => void;
  openLabel?: (r: T) => string;
  actions?: (r: T) => ReactNode;
  /** One line under the filters about the rows that are shown. */
  total?: (rows: T[]) => ReactNode;
  file?: { name: string; head: string[]; row: (r: T) => unknown[] };
  empty: string;
}
const DAYS: [string, string][] = [['', 'Any time'], ['1', 'Last 24 hours'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['365', 'Last 12 months']];

/** The list every admin page uses: search, filters, sorting, saving as a file, a table on computers and cards on phones. */
export function List<T>({ data, name, columns, id, find, ids, hint, filters = [], picked: outer, setPicked: setOuter, date, start = '', open, openLabel, actions, total, file, empty }: ListProps<T>) {
  const { showToast } = useToastStore();
  const [q, setQ] = useState(start), [days, setDays] = useState(''), [n, setN] = useState(25);
  const [own, setOwn] = useState<Record<string, string>>({});
  const [by, setBy] = useState<{ i: number; up: boolean } | null>(null);
  const picked = outer ?? own, setPicked = setOuter ?? setOwn;
  const { rows, error, busy, reload } = data;
  const pickedKey = JSON.stringify(picked);
  useEffect(() => { setN(25); }, [q, days, pickedKey]);

  const options = useMemo(() => filters.map(f => {
    const all = [...new Set([...(rows ?? []).map(f.of), ...(picked[f.key] ? [picked[f.key]] : [])])];
    const at = (v: string) => { const i = f.order?.indexOf(v) ?? -1; return i < 0 ? 99 : i; };
    return all.sort((a, b) => at(a) - at(b) || a.localeCompare(b));
  }), [rows, pickedKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const nameOf = (f: Filter<T>, v: string) => (typeof f.names === 'function' ? f.names(v) : f.names?.[v]) ?? v;

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase(), since = days ? Date.now() - Number(days) * 864e5 : 0;
    const out = (rows ?? []).filter(r => filters.every(f => !picked[f.key] || f.of(r) === picked[f.key])
      && (!since || +new Date(date?.(r) ?? 0) >= since)
      && (!s || find(r).some(x => (x ?? '').toLowerCase().includes(s)) || !!ids?.(r).some(x => idMatches(s, x))));
    const key = by && columns[by.i]?.sort;
    if (key) out.sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * (by.up ? 1 : -1); });
    return out;
  }, [rows, q, days, pickedKey, by]); // eslint-disable-line react-hooks/exhaustive-deps

  const narrowed = !!q || !!days || Object.values(picked).some(Boolean);
  const page = shown.slice(0, n), [first, ...rest] = columns, side = rest.find(c => c.phone === 'side'), lines = rest.filter(c => !c.phone);
  const clear = () => { setQ(''); setDays(''); setPicked({}); };
  const save = () => { if (!file) return; saveTable(`${file.name}.csv`, file.head, shown.map(file.row)); showToast('File saved. It can hold personal data, so keep it safe.', 'success'); };
  const select = 'bg-bg-secondary max-w-full flex-1 sm:flex-none min-w-36 sm:max-w-64';

  return (
    <section className={ui.card} aria-label={name}>
      <div className="p-4 border-b border-glass-border space-y-3">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-56"><Search size={16} aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary" /><input type="search" aria-label={`Search ${name.toLowerCase()}`} placeholder={hint} className={`${ui.input} !pl-10`} value={q} onChange={e => setQ(e.target.value)} /></div>
          {file && <button className={ui.soft} disabled={!shown.length} onClick={save}><Download size={16} aria-hidden="true" />Save as a file</button>}
        </div>
        {(filters.length > 0 || date) && <div className="flex flex-wrap gap-2">
          {filters.map((f, i) => <Picker key={f.key} label={f.label} className={select} value={picked[f.key] ?? ''} onPick={v => setPicked({ ...picked, [f.key]: v })} options={[{ value: '', name: `${f.label}: all` }, ...options[i].map(v => ({ value: v, name: nameOf(f, v), icon: f.flag ? <Flag code={countryCode(v)} /> : undefined }))]} />)}
          {date && <Picker label="Time" className={select} value={days} onPick={setDays} options={DAYS.map(([value, name]) => ({ value, name }))} />}
          {narrowed && <button className="inline-flex items-center gap-1.5 min-h-11 px-3 text-sm font-bold text-accent-primary" onClick={clear}><X size={15} aria-hidden="true" />Clear</button>}
        </div>}
        {!!rows?.length && total && <p className="text-sm text-text-secondary" aria-live="polite">{total(shown)}</p>}
        {error && rows && <p role="alert" className={`text-sm ${ui.bad}`}>These rows may be out of date: {error} <button className="underline font-bold" onClick={() => void reload()}>Try again</button></p>}
        {wasCut(rows) && <p className={`text-sm ${ui.warn}`}>Only the newest {rows!.length.toLocaleString('en-US')} rows are loaded. Totals on this page leave out older ones.</p>}
      </div>
      {!shown.length ? <ListState error={rows ? '' : error} loading={!rows && busy} retry={() => void reload()} empty={narrowed ? <>Nothing fits this choice. <button className="font-bold text-accent-primary underline" onClick={clear}>Show everything</button></> : empty} /> : <>
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-text-secondary bg-bg-secondary">
              {columns.map((c, i) => <th key={c.head} scope="col" aria-sort={by?.i === i ? (by.up ? 'ascending' : 'descending') : undefined} className={`px-4 py-3 font-bold whitespace-nowrap ${c.right ? 'text-right' : ''}`}>{c.sort
                ? <button className="inline-flex items-center gap-1 font-bold hover:text-text-primary" onClick={() => setBy(b => (b?.i === i ? (b.up ? null : { i, up: true }) : { i, up: false }))}>{c.head}{by?.i === i ? (by.up ? <ArrowUp size={13} /> : <ArrowDown size={13} />) : <ArrowDown size={13} className="opacity-30" />}</button> : c.head}</th>)}
              {(actions || open) && <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>}
            </tr></thead>
            <tbody className="divide-y divide-glass-border">{page.map(r => (
              <tr key={id(r)} onClick={open ? () => open(r) : undefined} className={open ? 'cursor-pointer hover:bg-bg-secondary/60' : ''}>
                {columns.map(c => <td key={c.head} className={`px-4 py-3 align-middle ${c.right ? 'text-right tabular-nums whitespace-nowrap' : ''}`}>{c.cell(r)}</td>)}
                {(actions || open) && <td className="px-4 py-2" onClick={e => e.stopPropagation()}><div className="flex justify-end gap-2">{actions?.(r)}{open && <button className={`${ui.soft} !min-h-10 !px-3`} onClick={() => open(r)}>{openLabel?.(r) ?? 'Open'}</button>}</div></td>}
              </tr>))}</tbody>
          </table>
        </div>
        <ul className="md:hidden divide-y divide-glass-border">{page.map(r => (
          <li key={id(r)} className="p-4 text-sm">
            <div className="flex justify-between items-start gap-3"><div className="min-w-0">{first.cell(r)}</div>{side && <div className="shrink-0">{side.cell(r)}</div>}</div>
            <dl className="mt-2 space-y-1">{lines.map(c => <div key={c.head} className="flex justify-between gap-4"><dt className="text-text-secondary shrink-0">{c.head}</dt><dd className="text-right min-w-0">{c.cell(r)}</dd></div>)}</dl>
            {(actions || open) && <div className="flex flex-wrap gap-2 mt-3">{open && <button className={`${ui.soft} flex-1`} onClick={() => open(r)}>{openLabel?.(r) ?? 'Open'}</button>}{actions?.(r)}</div>}
          </li>))}</ul>
        <More shown={page.length} total={shown.length} busy={false} next={() => setN(x => x + 50)} />
      </>}
    </section>
  );
}

/** Label and value lines inside a window. Empty values are left out. */
export function Facts({ rows }: { rows: [label: string, value: ReactNode, copy?: string][] }) {
  const { showToast } = useToastStore();
  return <dl className="divide-y divide-glass-border border border-glass-border rounded-xl">{rows.filter(([, v]) => v !== null && v !== undefined && v !== false && v !== '').map(([l, v, copy]) => (
    <div key={l} className="flex justify-between items-center gap-4 px-3.5 py-2.5 text-sm"><dt className="text-text-secondary shrink-0">{l}</dt><dd className="font-bold text-right min-w-0 [overflow-wrap:anywhere]">{v}{copy && <button aria-label={`Copy ${l.toLowerCase()}`} className="ml-2 p-1.5 -my-1.5 align-middle text-text-secondary hover:text-accent-primary" onClick={() => navigator.clipboard.writeText(copy).then(() => showToast('Copied', 'success'), () => showToast('Could not copy', 'danger'))}><Copy size={14} /></button>}</dd></div>))}</dl>;
}
export function Window({ open, close, title, busy, wide, children }: { open: boolean; close: () => void; title: string; busy?: boolean; wide?: boolean; children: ReactNode }) {
  return <Modal isOpen={open} onClose={close} title={title} busy={busy} className={wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}><div className="space-y-4 mt-4">{children}</div></Modal>;
}
export const Note = ({ tone = 'warn', children }: { tone?: 'warn' | 'bad' | 'plain'; children: ReactNode }) => <p className={`text-sm rounded-xl border px-3.5 py-3 ${tone === 'plain' ? 'border-glass-border bg-bg-secondary text-text-secondary' : tone === 'bad' ? `border-red-500/30 bg-red-500/10 ${ui.bad}` : `border-amber-500/30 bg-amber-500/10 ${ui.warn}`}`}>{children}</p>;

/** Messages between an admin and people. */
export function Chat({ items }: { items: { who: string; mine: boolean; text: string; at: string }[] }) {
  return items.length ? <ol className="space-y-3 max-h-80 overflow-y-auto pr-1">{items.map((m, i) => (
    <li key={i} className={`flex flex-col ${m.mine ? 'items-end' : 'items-start'}`}><span className="text-xs text-text-secondary mb-1">{m.who}, {m.at}</span><p className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-sm whitespace-pre-wrap [overflow-wrap:anywhere] ${m.mine ? 'bg-accent-primary text-white' : 'bg-bg-secondary border border-glass-border'}`}>{m.text}</p></li>))}</ol>
    : <p className="text-sm text-text-secondary">No messages yet.</p>;
}
/** A secret key: hidden until the admin asks to see it. */
export function Secret({ label, value }: { label: string; value: string }) {
  const { showToast } = useToastStore(), [seen, setSeen] = useState(false);
  return <div className="rounded-xl border border-glass-border p-3.5"><p className={ui.label}>{label}</p><p className="font-mono text-xs break-all">{seen ? value : `${value.slice(0, 6)}${'•'.repeat(12)}${value.slice(-4)}`}</p>
    <div className="flex flex-wrap gap-2 mt-3"><button className={`${ui.soft} !px-3`} onClick={() => setSeen(v => !v)}>{seen ? 'Hide' : 'Show'}</button><button className={`${ui.soft} !px-3`} onClick={() => navigator.clipboard.writeText(value).then(() => showToast('Copied. Send it to nobody but its owner.', 'success'), () => showToast('Could not copy', 'danger'))}>Copy</button></div></div>;
}
export const btn = {
  good: 'inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl text-sm font-bold bg-emerald-700 text-white disabled:opacity-50',
  bad: `inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl text-sm font-bold border border-red-500/40 ${ui.bad} hover:bg-red-500/10 disabled:opacity-50`,
  soft: ui.soft, strong: ui.strong,
};
