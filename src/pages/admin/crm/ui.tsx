import type { ReactNode } from 'react';
import { ModalFrame } from '@/components/ui/Modal';
import { X } from 'lucide-react';
import { labelCls } from './lib';
import { Button } from '@/components/ui/Button';

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) { return <label className="block"><span className={labelCls}>{label}</span>{children}{hint && <span className="block text-xs text-text-secondary mt-1">{hint}</span>}</label>; }
const TONE = { gray: 'bg-gray-500/15 text-text-secondary', green: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400', amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-400', red: 'bg-red-500/15 text-red-700 dark:text-red-400', blue: 'bg-blue-500/15 text-blue-700 dark:text-blue-400' };
export type Tone = keyof typeof TONE;
export function Pill({ tone = 'gray', children }: { tone?: Tone; children: ReactNode }) { return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap ${TONE[tone]}`}>{children}</span>; }
export function Chips<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string, number?][]; onChange: (v: T) => void; label: string }) {
  return <div role="group" aria-label={label} className="flex flex-wrap gap-1.5 pb-1 -mx-1 px-1">{options.map(([k, l, n]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={`min-h-11 px-3.5 rounded-xl text-sm font-bold whitespace-nowrap border ${value === k ? 'bg-accent-primary text-white border-transparent' : 'bg-bg-card border-glass-border text-text-secondary hover:text-text-primary'}`}>{l}{n !== undefined && <span className="opacity-70 font-medium"> {n}</span>}</button>)}</div>;
}
export function Multi({ value, options, onChange, label }: { value: string[]; options: [string, string][]; onChange: (v: string[]) => void; label: string }) {
  return <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">{options.map(([k, l]) => { const on = value.includes(k); return <button key={k} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== k) : [...value, k])} className={`min-h-11 px-3 rounded-xl text-sm border ${on ? 'bg-accent-primary/15 border-accent-primary font-bold' : 'border-glass-border bg-bg-secondary text-text-secondary'}`}>{l}</button>; })}</div>;
}
/** The window for contacts, posts and forms: from the right on a computer, full width on a phone. */
export function Side({ title, onClose, children, busy, wide, foot }: { title: string; onClose: () => void; children: ReactNode; busy?: boolean; wide?: boolean; foot?: ReactNode }) {
  return <ModalFrame onClose={onClose} busy={busy} position="side" backdropCloses={false} className={`w-full ${wide ? 'sm:max-w-4xl' : 'sm:max-w-lg'} h-dvh bg-bg-card text-text-primary border-l border-glass-border flex flex-col`}>
    <div className="flex items-center gap-2 pl-5 pr-2 h-16 border-b border-glass-border shrink-0"><h2 className="font-bold text-lg truncate flex-1">{title}</h2><button type="button" aria-label="Close" disabled={busy} onClick={onClose} className="w-11 h-11 grid place-items-center rounded-full hover:bg-bg-secondary"><X size={20} /></button></div>
    <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">{children}</div>{foot && <div className="border-t border-glass-border p-4 flex flex-wrap gap-2 justify-end shrink-0 pb-safe">{foot}</div>}
  </ModalFrame>;
}
export function Empty({ title, text, children }: { title: string; text: string; children?: ReactNode }) { return <div className="rounded-2xl border border-dashed border-glass-border p-8 text-center"><p className="font-bold">{title}</p><p className="text-sm text-text-secondary mt-1 max-w-md mx-auto">{text}</p>{children && <div className="mt-4 flex flex-wrap gap-2 justify-center">{children}</div>}</div>; }
export function Problem({ text, retry }: { text: string; retry: () => void }) { return text ? <div role="alert" className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-sm flex flex-wrap items-center gap-3"><span className="flex-1">{text}</span><Button variant="secondary" onClick={retry}>Try again</Button></div> : null; }
export function Stat({ label, value, note, onClick }: { label: string; value: ReactNode; note?: string; onClick?: () => void }) { const T = onClick ? 'button' : 'div'; return <T onClick={onClick} className={`bg-bg-card border border-glass-border rounded-2xl p-4 text-left ${onClick ? 'hover:border-accent-primary' : ''}`}><p className="text-xs text-text-secondary">{label}</p><p className="text-2xl font-black mt-1">{value}</p>{note && <p className="text-xs text-text-secondary mt-1">{note}</p>}</T>; }
