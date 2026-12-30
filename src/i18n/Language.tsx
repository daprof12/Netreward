import { Fragment, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { dirOf, language, pauseTranslation, setDictionary, type Lang } from '@/lib/i18n';
import { APP_ADDRESS, isDesktopApp } from '@/lib/appAddress';
import { useRegionStore } from '@/stores/useRegionStore';

const FILES: Record<Exclude<Lang, 'en'>, () => Promise<{ default: Record<string, string> }>> = { fr: () => import('./dict/fr.json'), ar: () => import('./dict/ar.json'), es: () => import('./dict/es.json'), pt: () => import('./dict/pt.json'), zh: () => import('./dict/zh.json') };
/** A file can fail to load on a weak connection. Then it is tried once more. */
const twice = <T,>(get: () => Promise<T>): Promise<T> => get().catch(() => new Promise((r) => setTimeout(r, 700)).then(get));
export async function loadLanguage(lang: Lang) {
  if (language() === lang) return;
  try { setDictionary(lang, lang === 'en' ? {} : (await twice(FILES[lang])).default); } catch { /* offline and never loaded: the app stays as it is */ }
}
/** Before the first drawing. Only a first visit waits for the country, and never long. */
export async function prepareLanguage() {
  const store = useRegionStore.getState();
  const look = store.detect(isDesktopApp ? [APP_ADDRESS, 'https://www.cloudflare.com'] : [APP_ADDRESS, 'https://www.cloudflare.com']);
  if (!store.country && !store.chosen) await Promise.race([look, new Promise((r) => setTimeout(r, 900))]);
  await loadLanguage(useRegionStore.getState().lang);
}

/** Draws the app again in another language. The admin pages stay in English, from left to right. */
export function Language({ children }: { children: ReactNode }) {
  const lang = useRegionStore((s) => s.lang), [shown, setShown] = useState(language());
  const admin = /^\/admin(\/|$)/.test(useLocation().pathname);
  useEffect(() => { let on = true; void loadLanguage(lang).then(() => { if (on) setShown(language()); }); return () => { on = false; }; }, [lang]);
  pauseTranslation(admin); // before the children draw
  const now = admin ? 'en' : shown;
  useLayoutEffect(() => { document.documentElement.lang = now; document.documentElement.dir = dirOf(now); }, [now]);
  return <Fragment key={now}>{children}</Fragment>;
}
