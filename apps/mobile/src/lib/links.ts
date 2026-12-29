/** The address if it is a normal web address, otherwise undefined. Use before opening an address that somebody else typed in. */
export function webLink(url: string | null | undefined): string | undefined {
  try {
    const u = new URL(url ?? '');
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined;
  } catch { return undefined; }
}
