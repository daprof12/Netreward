/** Short IDs people can read out, such as TRD-CD9687D2. The full ID stays in the database. */
export type IdKind = 'TRD' | 'OFR' | 'DSP' | 'TXN' | 'WDR' | 'DEP' | 'PAY' | 'TKT' | 'SVC' | 'SES' | 'AUD';

const UUID = /\b([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

export const readableId = (kind: IdKind, id?: string | null) => (id ? `${kind}-${id.slice(0, 8).toUpperCase()}` : '—');

/** Shortens full IDs inside a sentence: "Escrow Locked (Order 1f0c…)" becomes "Escrow Locked (Order TRD-1F0CA2B3)". */
export const readableText = (text?: string | null) =>
  (text ?? '').replace(UUID, (_, start, at, all) => (/order $/i.test(all.slice(0, at)) ? 'TRD-' : '') + start.toUpperCase());

/** Search by the short ID, with or without its prefix, or by the full one. */
export const idMatches = (query: string, id?: string | null) => {
  const q = query.trim().toLowerCase().replace(/^(trd|ofr|dsp|txn|wdr|dep|pay|tkt|svc|ses|aud)-/, '');
  return !!q && (id ?? '').toLowerCase().includes(q);
};
