import { COUNTRIES } from './countries';
import { dateLocale } from './i18n';

let names: Intl.DisplayNames | null = null;

/** "NG" to "Nigeria". Anything that is not a country code comes back as it is. */
export function countryName(code: string) {
  try {
    names ??= new Intl.DisplayNames(['en'], { type: 'region' });
    return /^[A-Z]{2}$/.test(code) ? names.of(code) || code : code;
  } catch { return code; }
}

let codes: Map<string, string> | null = null;
/** "Nigeria" or "ng" to "NG". Null when it is not a country we know. */
export function countryCode(name?: string | null): string | null {
  const v = (name ?? '').trim();
  if (/^[A-Za-z]{2}$/.test(v)) return v.toUpperCase();
  codes ??= new Map(COUNTRIES.map((c) => [c.name.toLowerCase(), c.code]));
  return codes.get(v.toLowerCase()) ?? null;
}

let own: { tag: string; names: Intl.DisplayNames } | null = null;
/** The name in the language on screen. English keeps the name of our own list, which is also what we save. */
export function shownCountry(c: { code: string; name: string }) {
  const tag = dateLocale();
  if (!tag) return c.name;
  try {
    if (own?.tag !== String(tag)) own = { tag: String(tag), names: new Intl.DisplayNames(tag, { type: 'region' }) };
    const n = own.names.of(c.code);
    return n && n !== c.code ? n : c.name;
  } catch { return c.name; }
}
