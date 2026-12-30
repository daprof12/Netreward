import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';

export interface Choice { value: string; name: string; icon?: ReactNode; /** A short text at the end, such as a number. */ note?: string; lang?: string }
interface PickerProps {
  label: string; value: string; options: Choice[]; onPick: (value: string) => void;
  /** Shown before the name when the choice has no icon of its own. */
  icon?: ReactNode; className?: string; translate?: 'no';
}
const GAP = 6;

/** A dropdown in our own style, with icons or flags. Works with the mouse, touch and the keyboard. Long lists get a search field. */
export default function Picker({ label, value, options, onPick, icon, className = '', translate }: PickerProps) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), [at, setAt] = useState(0), [place, setPlace] = useState<CSSProperties>({});
  const button = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null), list = useRef<HTMLUListElement>(null), typed = useRef({ text: '', at: 0 }), id = useId();
  const long = options.length > 8, now = options.find((o) => o.value === value) ?? options[0];
  const shown = useMemo(() => { const s = q.trim().toLowerCase(); return s ? options.filter((o) => o.name.toLowerCase().includes(s)) : options; }, [options, q]);

  const show = () => { setQ(''); setAt(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true); };
  const hide = (back = true) => { setOpen(false); if (back) button.current?.focus(); };
  const pick = (o?: Choice) => { if (!o) return; hide(); if (o.value !== value) onPick(o.value); };

  useLayoutEffect(() => {
    if (!open) return;
    const put = () => {
      const r = button.current?.getBoundingClientRect(); if (!r) return;
      const width = Math.min(Math.max(r.width, 232), innerWidth - 16), below = innerHeight - r.bottom - GAP - 8, above = r.top - GAP - 8, up = below < 240 && above > below;
      const start = document.documentElement.dir === 'rtl' ? r.right - width : r.left;
      setPlace({ width, left: Math.min(Math.max(8, start), innerWidth - width - 8), maxHeight: Math.min(360, up ? above : below), ...(up ? { bottom: innerHeight - r.top + GAP } : { top: r.bottom + GAP }) });
    };
    const away = (e: Event) => { const n = e.target as Node; if (!box.current?.contains(n) && !button.current?.contains(n)) setOpen(false); };
    put(); (box.current?.querySelector('input') ?? list.current)?.focus({ preventScroll: true });
    addEventListener('resize', put); addEventListener('scroll', put, true); document.addEventListener('pointerdown', away);
    return () => { removeEventListener('resize', put); removeEventListener('scroll', put, true); document.removeEventListener('pointerdown', away); };
  }, [open]);
  useEffect(() => { if (open) list.current?.children[at]?.scrollIntoView({ block: 'nearest' }); }, [open, at, place.width]);

  const keys = (e: KeyboardEvent) => {
    const go = (n: number) => { e.preventDefault(); setAt(Math.min(Math.max(0, n), shown.length - 1)); };
    if (e.key === 'ArrowDown') go(at + 1); else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home' && !long) go(0); else if (e.key === 'End' && !long) go(shown.length - 1);
    else if (e.key === 'Enter' || (e.key === ' ' && !long)) { e.preventDefault(); pick(shown[at]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hide(); } else if (e.key === 'Tab') hide();
    else if (!long && e.key.length === 1 && !e.ctrlKey && !e.metaKey) { // typing the first letters
      const t = typed.current; t.text = Date.now() - t.at > 700 ? e.key : t.text + e.key; t.at = Date.now();
      const i = shown.findIndex((o) => o.name.toLowerCase().startsWith(t.text.toLowerCase())); if (i >= 0) setAt(i);
    }
  };
  const active = shown[at] ? `${id}-${at}` : undefined;
  return <>
    <button ref={button} type="button" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={now ? `${label}: ${now.name}` : label} translate={translate} onClick={() => (open ? hide() : show())} onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); show(); } }}
      className={`inline-flex items-center gap-2 min-h-11 min-w-0 px-3 rounded-xl border text-sm font-bold text-text-primary outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent-primary ${open ? 'border-accent-primary' : 'border-glass-border hover:border-accent-primary/60'} ${className || 'bg-bg-secondary'}`}>
      {now?.icon ?? icon}<span className="flex-1 min-w-0 truncate text-start" translate={translate}>{now?.name}</span><ChevronDown size={16} aria-hidden className={`shrink-0 text-text-secondary transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
    </button>
    {open && createPortal(<div ref={box} style={place} onKeyDown={keys} className="fixed z-[1200] flex flex-col overflow-hidden rounded-2xl border border-glass-border bg-bg-card text-text-primary shadow-2xl">
      {long && <div className="relative p-2 border-b border-glass-border"><Search size={15} aria-hidden className="absolute start-5 top-1/2 -translate-y-1/2 text-text-secondary" />
        <input type="text" role="combobox" aria-expanded aria-controls={id} aria-activedescendant={active} aria-label={`Search: ${label}`} placeholder="Search" autoComplete="off" value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} className="w-full min-h-11 ps-9 pe-3 rounded-xl bg-bg-secondary border border-glass-border text-base sm:text-sm outline-none focus:border-accent-primary" /></div>}
      <ul ref={list} id={id} role="listbox" aria-label={label} aria-activedescendant={active} tabIndex={-1} className="flex-1 overflow-y-auto overscroll-contain p-1.5 outline-none">
        {shown.map((o, i) => { const on = o.value === value; return <li key={o.value} id={`${id}-${i}`} role="option" aria-selected={on} lang={o.lang} translate={translate} onPointerMove={() => { if (at !== i) setAt(i); }} onClick={() => pick(o)}
          className={`flex items-center gap-3 min-h-11 px-3 rounded-xl text-sm cursor-pointer ${i === at ? 'bg-bg-secondary' : ''} ${on ? 'font-bold text-accent-primary' : ''}`}>
          {o.icon}<span className="flex-1 min-w-0 truncate" translate={translate}>{o.name}</span>{o.note && <span className="text-xs font-normal tabular-nums text-text-secondary">{o.note}</span>}{on && <Check size={16} aria-hidden className="shrink-0" />}</li>; })}
      </ul>
      {!shown.length && <p className="px-4 pb-4 text-sm text-text-secondary">Nothing found</p>}
    </div>, document.body)}
  </>;
}
