// The language of the app. Texts stay in English in the code. When something is drawn, src/i18n/jsx-runtime.ts asks here for the same text in
// the chosen language. What has no translation stays English. The translations are in /i18n, see i18n/README.md.
export type Lang = 'en' | 'fr' | 'ar' | 'es' | 'pt' | 'zh';
/** `flag` is the country whose flag stands before the name. The Portuguese is written the Brazilian way. */
export const LANGUAGES: { code: Lang; name: string; dir: 'ltr' | 'rtl'; flag: string }[] = [
  { code: 'en', name: 'English', dir: 'ltr', flag: 'GB' }, { code: 'fr', name: 'Français', dir: 'ltr', flag: 'FR' }, { code: 'ar', name: 'العربية', dir: 'rtl', flag: 'SA' }, { code: 'es', name: 'Español', dir: 'ltr', flag: 'ES' }, { code: 'pt', name: 'Português', dir: 'ltr', flag: 'BR' },
  { code: 'zh', name: '简体中文', dir: 'ltr', flag: 'CN' },
];
export const isLang = (v: unknown): v is Lang => LANGUAGES.some((l) => l.code === v);
export const dirOf = (l: Lang) => LANGUAGES.find((x) => x.code === l)!.dir;

/** A text with gaps: "You have {0} NRT". `parts` is ['You have ', 0, ' NRT']. */
type Gap = { parts: (string | number)[]; to: (string | number)[]; re: RegExp; order: number[]; weak: boolean };
let lang: Lang = 'en', paused = false, words = new Map<string, string>(), lists = new Map<string, Gap[]>(), starts = new Map<string, Gap[]>(), seen = new Map<string, string>();
/** Tests set this to find texts without a translation. */
export const missing: { on: boolean; texts: Set<string> } = { on: false, texts: new Set() };

const split = (s: string): (string | number)[] => s.split(/(\{\d+\})/).filter(Boolean).map((p) => (/^\{\d+\}$/.test(p) ? Number(p.slice(1, -1)) : p));
const squeeze = (s: string) => s.replace(/\s+/g, ' ');
const listKey = (parts: unknown[]) => { const i = parts.findIndex((p) => typeof p === 'string'); return `${parts.length}:${i}:${parts[i] as string}`; };
const add = (m: Map<string, Gap[]>, k: string, g: Gap) => { const a = m.get(k); if (a) a.push(g); else m.set(k, [g]); };

export function setDictionary(next: Lang, dictionary: Record<string, string>) {
  lang = next; words = new Map(); lists = new Map(); starts = new Map(); seen = new Map();
  for (const [en, to] of Object.entries(dictionary)) {
    if (!to) continue;
    if (!/\{\d+\}/.test(en)) { words.set(en, to); continue; }
    const parts = split(en), order: number[] = [];
    const re = new RegExp('^' + parts.map((p) => (typeof p === 'number' ? (order.push(p), '(.+?)') : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('') + '$', 's');
    const fixed = en.replace(/\{\d+\}/g, ' ');
    // "Show {0}" must not touch a title somebody wrote, such as "Show how you earn".
    const g: Gap = { parts, to: split(to), re, order, weak: !/[.,:!?•·]/.test(fixed) && fixed.trim().split(/\s+/).length < 2 };
    add(lists, listKey(parts), g);
    add(starts, typeof parts[0] === 'string' && parts[0].length > 1 ? parts[0].slice(0, 2) : '*', g);
  }
  // The most exact text wins.
  for (const a of starts.values()) a.sort((x, y) => size(y) - size(x));
}
const size = (g: Gap) => g.parts.reduce<number>((n, p) => n + (typeof p === 'string' ? p.length : 0), 0);
export const language = () => lang;
/** The admin pages are in English. */
export const pauseTranslation = (on: boolean) => { paused = on; };
export const translating = () => (lang !== 'en' && !paused) || missing.on;

/** One text in the chosen language. */
export function t(text: string): string {
  if (!translating() || !/\p{L}{2}/u.test(text)) return text;
  const known = seen.get(text);
  if (known !== undefined) return known;
  const from = text.search(/\S/), end = text.trimEnd().length, core = squeeze(text.slice(from, end));
  let out = words.get(core);
  if (out === undefined) for (const g of [...(starts.get(core.slice(0, 2)) ?? []), ...(starts.get('*') ?? [])]) {
    const m = g.re.exec(core);
    if (m && !(g.weak && m.slice(1).some((v) => v.trim().split(/\s+/).length > 3))) { out = g.to.map((p) => (typeof p === 'string' ? p : t(m[g.order.indexOf(p) + 1] ?? ''))).join(''); break; }
  }
  if (out === undefined && missing.on && missing.texts.size < 5000) missing.texts.add(core);
  const result = out === undefined ? text : text.slice(0, from) + out + text.slice(end);
  if (seen.size > 4000) seen.clear();
  seen.set(text, result);
  return result;
}

const same = (a: unknown, b: string) => typeof a === 'string' && (a === b || squeeze(a) === b);
/** The children of one element, such as ['You have ', 5, ' NRT']. Words may change places. */
export function tList(all: unknown[]): unknown[] {
  if (!all.some((c) => typeof c === 'string' && /\p{L}/u.test(c))) return all;
  for (let i = 0; i < all.length; i++) {
    const c = all[i];
    if (typeof c !== 'string') continue;
    for (const g of lists.get(`${all.length}:${i}:${squeeze(c)}`) ?? []) {
      if (!g.parts.every((p, k) => typeof p === 'number' || same(all[k], p))) continue;
      const at = new Map(g.parts.flatMap((p, k) => (typeof p === 'number' ? [[p, all[k]] as const] : [])));
      return g.to.map((p) => { if (typeof p === 'string') return p; const v = at.get(p); return typeof v === 'string' ? t(v) : v; });
    }
  }
  return all.map((c) => (typeof c === 'string' ? t(c) : c));
}

const ATTRIBUTES = ['placeholder', 'title', 'alt', 'aria-label', 'aria-description', 'aria-valuetext', 'aria-roledescription', 'label', 'accessibilityLabel', 'accessibilityHint'];
/** A component of a library, such as a link, hands these on to its element without asking here again. */
const NAMES = ['placeholder', 'alt', 'aria-label', 'accessibilityLabel'];
/** What one element gets, in the chosen language. An element with translate="no" keeps its own words, such as a chat message. */
export function translateProps(type: unknown, props: Record<string, unknown>): Record<string, unknown> {
  const c = props.children, host = typeof type === 'string';
  if (props.translate === 'no') return props;
  let next: Record<string, unknown> | null = null;
  if (Array.isArray(c)) { const to = tList(c); if (to !== c) next = { ...props, children: to }; }
  else if (typeof c === 'string') { const to = t(c); if (to !== c) next = { ...props, children: to }; }
  for (const a of host ? ATTRIBUTES : NAMES) { const v = props[a]; if (typeof v === 'string') { const to = t(v); if (to !== v) (next ??= { ...props })[a] = to; } }
  return next ?? props;
}

/** Dates follow the language. The digits stay 0 to 9, like all amounts in the app. */
const TAG: Record<Lang, string> = { en: '', fr: 'fr-FR', ar: 'ar-EG-u-nu-latn-ca-gregory', es: 'es-ES', pt: 'pt-BR', zh: 'zh-CN' };
export const dateLocale = (asked?: Intl.LocalesArgument) => (translating() && lang !== 'en' && (asked === undefined || (Array.isArray(asked) && !asked.length) || /^en(-US|-GB)?$/.test(String(asked))) ? TAG[lang] : asked);
export function translateDates() {
  for (const f of ['toLocaleDateString', 'toLocaleTimeString', 'toLocaleString'] as const) {
    const old = Date.prototype[f] as (l?: Intl.LocalesArgument, o?: Intl.DateTimeFormatOptions) => string;
    Date.prototype[f] = function (this: Date, l?: Intl.LocalesArgument, o?: Intl.DateTimeFormatOptions) { return old.call(this, dateLocale(l), o); } as never;
  }
}
