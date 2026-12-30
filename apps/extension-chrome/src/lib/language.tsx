import { Fragment, useSyncExternalStore, useLayoutEffect, type ReactNode } from 'react';
import { dirOf, isLang, LANGUAGES, language, pauseTranslation, setDictionary, type Lang } from './i18n';
import { detectCountry, languageFor } from './region';

// The same place and form as the web app uses, so both have one choice when they share an address.
const KEY = 'region-store';
type Saved = { country: string | null; readAt: number; lang: Lang; chosen: boolean };
const read = (): Saved => { try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}').state ?? {}; return { country: s.country ?? null, readAt: s.readAt ?? 0, lang: isLang(s.lang) ? s.lang : languageFor(null), chosen: !!s.chosen }; } catch { return { country: null, readAt: 0, lang: languageFor(null), chosen: false }; } };
const save = (s: Saved) => { try { localStorage.setItem(KEY, JSON.stringify({ state: s, version: 0 })); } catch { /* private window */ } };
const FILES: Record<Exclude<Lang, 'en'>, () => Promise<{ default: Record<string, string> }>> = { fr: () => import('../i18n/dict/fr.json'), ar: () => import('../i18n/dict/ar.json'), es: () => import('../i18n/dict/es.json'), pt: () => import('../i18n/dict/pt.json') };

const listeners = new Set<() => void>();
async function show(lang: Lang) {
  if (language() !== lang) try { setDictionary(lang, lang === 'en' ? {} : (await FILES[lang]()).default); } catch { return; }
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
/** With an icon, only the icon shows and the list opens over it. */
export function LanguageSwitch({ className, icon }: { className?: string; icon?: ReactNode }) {
  const list = <select className={icon ? undefined : className} translate="no" aria-label="Language" value={language()} onChange={(e) => chooseLanguage(e.target.value as Lang)}>{LANGUAGES.map((l) => <option key={l.code} value={l.code} lang={l.code} translate="no">{l.name}</option>)}</select>;
  return icon ? <span className={className}>{icon}{list}</span> : list;
}
