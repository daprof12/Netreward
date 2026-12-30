// Loaded first (app/_layout.tsx). Every text that the phone draws passes src/lib/i18n.ts, like in the web app.
import * as Updates from 'expo-updates';
import { DevSettings, I18nManager } from 'react-native';
import { dirOf, language, setDictionary, translateDates, translateProps, translating, type Lang } from '@/lib/i18n';
import { useRegionStore } from '@/stores/useRegionStore';

type Make = (type: unknown, props: Record<string, unknown>, ...rest: unknown[]) => unknown;
// require, not import: the change has to be made in the module itself, so that all screens use it.
const runtimes = [require('react/jsx-runtime'), ...(__DEV__ ? [require('react/jsx-dev-runtime')] : [])] as Record<string, Make>[];
for (const r of runtimes) for (const name of ['jsx', 'jsxs', 'jsxDEV']) {
  const make = r[name];
  if (typeof make === 'function') r[name] = (type, props, ...rest) => make(type, translating() ? translateProps(type, props) : props, ...rest);
}
translateDates();

const FILES: Record<Exclude<Lang, 'en'>, () => Record<string, string>> = { fr: () => require('./dict/fr.json'), ar: () => require('./dict/ar.json'), es: () => require('./dict/es.json'), pt: () => require('./dict/pt.json'), zh: () => require('./dict/zh.json') };
const ADDRESSES = ['https://netreward.greatdaprof.workers.dev', 'https://www.cloudflare.com'];

/** Shows a language. The phone turns its whole layout around only when the app starts, so Arabic starts it again. */
export async function showLanguage(lang: Lang) {
  if (language() !== lang) setDictionary(lang, lang === 'en' ? {} : FILES[lang]());
  const rtl = dirOf(lang) === 'rtl';
  if (I18nManager.isRTL === rtl) return;
  I18nManager.allowRTL(rtl); I18nManager.forceRTL(rtl);
  if (__DEV__) DevSettings.reload(); else await Updates.reloadAsync().catch(() => {}); // if it cannot restart, the layout turns at the next start
}
/** Before the first screen. Only the first start waits for the country, and never long. */
export async function prepareLanguage() {
  if (!useRegionStore.persist.hasHydrated()) await new Promise<void>((r) => { const off = useRegionStore.persist.onFinishHydration(() => { off(); r(); }); setTimeout(r, 1500); });
  const s = useRegionStore.getState(), look = s.detect(ADDRESSES);
  if (!s.country && !s.chosen) await Promise.race([look, new Promise((r) => setTimeout(r, 1500))]);
  await showLanguage(useRegionStore.getState().lang);
}
