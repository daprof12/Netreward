import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import { dirOf, isLang, LANGUAGES, language, pauseTranslation, setDictionary, type Lang } from './i18n';
import { detectCountry, languageFor } from './region';

// The same place and form as the web app uses, so both have one choice when they share an address.
const KEY = 'region-store';
type Saved = { country: string | null; readAt: number; lang: Lang; chosen: boolean };
const read = (): Saved => { try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}').state ?? {}; return { country: s.country ?? null, readAt: s.readAt ?? 0, lang: isLang(s.lang) ? s.lang : languageFor(null), chosen: !!s.chosen }; } catch { return { country: null, readAt: 0, lang: languageFor(null), chosen: false }; } };
const save = (s: Saved) => { try { localStorage.setItem(KEY, JSON.stringify({ state: s, version: 0 })); } catch { /* private window */ } };
const FILES: Record<Exclude<Lang, 'en'>, () => Promise<{ default: Record<string, string> }>> = { fr: () => import('../i18n/dict/fr.json'), ar: () => import('../i18n/dict/ar.json'), es: () => import('../i18n/dict/es.json'), pt: () => import('../i18n/dict/pt.json'), zh: () => import('../i18n/dict/zh.json') };
/** A file can fail to load on a weak connection. Then it is tried once more. */
const twice = <T,>(get: () => Promise<T>): Promise<T> => get().catch(() => new Promise((r) => setTimeout(r, 700)).then(get));

const listeners = new Set<() => void>();
async function show(lang: Lang) {
  if (language() !== lang) try { setDictionary(lang, lang === 'en' ? {} : (await twice(FILES[lang])).default); } catch { return; }
  listeners.forEach((f) => f());
}
export const chooseLanguage = (lang: Lang) => { save({ ...read(), lang, chosen: true }); void show(lang); };
/** Before the first drawing. Only a first visit waits for the country, and never long. */
export async function prepareLanguage(addresses: string[]) {
  const s = read(), old = !s.country || Date.now() - s.readAt > 12 * 3600_000;
  const look = old ? detectCountry(addresses).then((country) => { if (country) { const now = read(); save({ ...now, country, readAt: Date.now(), lang: now.chosen ? now.lang : languageFor(country) }); } }) : Promise.resolve();
  if (!s.country && !s.chosen) await Promise.race([look, new Promise((r) => setTimeout(r, 900))]);
  await show(read().lang);
}
export function Language({ children }: { children: ReactNode }) {
  const shown = useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, language);
  const admin = /^\/admin(\/|$)/.test(location.pathname), now = admin ? 'en' : shown;
  pauseTranslation(admin);
  useLayoutEffect(() => { document.documentElement.lang = now; document.documentElement.dir = dirOf(now); }, [now]);
  return <Fragment key={now}>{children}</Fragment>;
}
const Flag = ({ code }: { code: string }) => <img className="language-flag" src={`${import.meta.env.BASE_URL}flags/${code.toLowerCase()}.webp`} alt="" width={22} height={16.5} />;
/** The languages with their flags. `small` shows only the flag on the button. */
export function LanguageSwitch({ className = '', small }: { className?: string; small?: boolean }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), now = LANGUAGES.find((l) => l.code === language())!, id = useId();
  useEffect(() => {
    if (!open) return;
    (box.current?.querySelector('[aria-selected="true"]') as HTMLElement | null)?.focus();
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away); return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const close = () => { setOpen(false); box.current?.querySelector('button')?.focus(); };
  const keys = (e: KeyboardEvent) => {
    if (!open) return;
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    if (e.key === 'Tab') { setOpen(false); return; }
    const all = [...(box.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])], at = all.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); all[Math.min(Math.max(0, to), all.length - 1)]?.focus(); }
  };
  return <div ref={box} className={`language ${className}`} translate="no" onKeyDown={keys}>
    <button type="button" className={small ? 'language-button small' : 'language-button'} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={`Language: ${now.name}`} onClick={() => setOpen(!open)}>
      <Flag code={now.flag} />{!small && <span translate="no">{now.name}</span>}<svg className="language-arrow" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
    </button>
    {open && <div id={id} role="listbox" aria-label="Language" className="language-list">{LANGUAGES.map((l) => <button key={l.code} type="button" role="option" aria-selected={l.code === now.code} lang={l.code} translate="no" onClick={() => { close(); if (l.code !== now.code) chooseLanguage(l.code); }}><Flag code={l.flag} /><span translate="no">{l.name}</span></button>)}</div>}
  </div>;
}
