// Banks and account names from Paystack. No remote imports, so it can be tested anywhere.

export type Bank = { code: string; name: string };
export type NameCheck = { state: 'checked'; name: string } | { state: 'refused' } | { state: 'unknown' };

const API = 'https://api.paystack.co';
/** The countries Paystack has banks for, as it writes them. */
const COUNTRIES: Record<string, string> = { NG: 'nigeria', GH: 'ghana', KE: 'kenya', ZA: 'south africa', CI: "cote d'ivoire", EG: 'egypt', RW: 'rwanda' };
/** Where Paystack tells whose account a number is. */
const NAMES = ['NG', 'GH'];

const lists = new Map<string, { at: number; banks: Bank[] }>();

/** The banks of a country, by two-letter code. Empty when Paystack has none there. Needs no key. Throws when Paystack does not answer. */
export async function banksOf(country: string | null): Promise<Bank[]> {
  if (!country || !COUNTRIES[country]) return [];
  const kept = lists.get(country);
  if (kept && Date.now() - kept.at < 3_600_000) return kept.banks;
  try {
    const res = await fetch(`${API}/bank?country=${encodeURIComponent(COUNTRIES[country])}`, { signal: AbortSignal.timeout(10_000) });
    const body = await res.json();
    if (!body?.status || !Array.isArray(body.data) || !body.data.length) throw new Error(`Paystack gave no banks (${res.status})`);
    // Paystack lists a bank once per currency.
    const byCode = new Map<string, Bank>();
    for (const b of body.data) if (b.active && b.supports_transfer && !b.is_deleted && b.type !== 'mobile_money_business' && !byCode.has(b.code)) byCode.set(b.code, { code: String(b.code), name: String(b.name).trim() });
    const banks = [...byCode.values()].sort((a, b) => a.name.localeCompare(b.name));
    lists.set(country, { at: Date.now(), banks });
    return banks;
  } catch (e) {
    if (kept) return kept.banks; // An old list is better than none.
    throw e;
  }
}

/** "unknown" when Paystack cannot tell (other country, no key, wrong key, too busy). "refused" only when it says there is no such account. */
export async function checkName(key: string, country: string, bankCode: string, accountNumber: string): Promise<NameCheck> {
  if (!key || !NAMES.includes(country)) return { state: 'unknown' };
  try {
    const res = await fetch(`${API}/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) });
    const body = await res.json();
    const name = String(body?.data?.account_name ?? '').trim();
    if (body?.status && name) return { state: 'checked', name };
    if ((res.status === 400 || res.status === 422) && /could not resolve/i.test(String(body?.message))) return { state: 'refused' };
    console.error(`Paystack could not check an account (${res.status})`);
  } catch (e) {
    console.error('Paystack could not be reached:', (e as Error)?.name);
  }
  return { state: 'unknown' };
}

/** True when two names share a word: banks write "OKEKE ADA MARY" where a person writes "Ada Okeke". */
export function namesAgree(a: string, b: string) {
  const words = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
  const other = new Set(words(b));
  return words(a).some((w) => other.has(w));
}
