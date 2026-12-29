/** What the launch page asks for. Kept apart from solana-deploy.ts, so the page can use it without loading the Solana libraries. */
export interface TokenLaunchConfig {
  name: string;
  symbol: string;
  uri: string;
  decimals: number;
  /** Whole NRT, as written by the admin. */
  supply: string;
  /** 100 is 1%. */
  transferFeeBasisPoints: number;
  /** The most NRT one transfer can cost, as written by the admin. */
  maxFee: string;
  /** 100 is 1% a year. */
  interestBasisPoints: number;
  buckets: { name: string; address: string; percentage: number }[];
  /** Gets every right over the token after the launch. Empty: the launching wallet keeps them. */
  owner: string;
}

/** "1234.5" to the smallest unit. Works on the text, because a JavaScript number loses digits above 9 million NRT. */
export function toRaw(text: string, decimals: number): bigint | null {
  const m = text.replace(/[\s,]/g, '').match(/^(\d+)(?:\.(\d+))?$/);
  if (!m || (m[2]?.length ?? 0) > decimals) return null;
  return BigInt(m[1] + (m[2] ?? '').padEnd(decimals, '0'));
}
export function fromRaw(raw: bigint, decimals: number): string {
  const s = raw.toString().padStart(decimals + 1, '0'), whole = s.slice(0, s.length - decimals), rest = decimals ? s.slice(-decimals).replace(/0+$/, '') : '';
  return whole.replace(/\B(?=(\d{3})+$)/g, ',') + (rest && `.${rest}`);
}
/** Solana counts in 64 bits. */
export const MOST_RAW = 18446744073709551615n;

/** Splits the supply. The last part gets what rounding leaves over, so the parts always add up. */
export function split(total: bigint, percentages: number[]): bigint[] {
  const parts = percentages.map(p => (total * BigInt(Math.round(p * 100))) / 10000n);
  if (parts.length) parts[parts.length - 1] += total - parts.reduce((a, b) => a + b, 0n);
  return parts;
}
