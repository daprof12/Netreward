let names: Intl.DisplayNames | null = null;

/** "NG" to "Nigeria". Anything that is not a country code comes back as it is. */
export function countryName(code: string) {
  try {
    names ??= new Intl.DisplayNames(['en'], { type: 'region' });
    return /^[A-Z]{2}$/.test(code) ? names.of(code) || code : code;
  } catch { return code; }
}
