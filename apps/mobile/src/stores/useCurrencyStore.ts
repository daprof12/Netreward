import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { customStorage } from '@/lib/storage';
import { getTokenPrice } from '@/hooks/useTokenPrice';
import { ALL_CURRENCIES, currencyOf, symbolOf } from '@/lib/region';
import { supabase } from '@/lib/supabase';

export type Currency = {
  code: string;
  symbol: string;
  rate: number; // Value of one NRT at the first price of $0.005. Use convertNrt for amounts.
};

const usd = (code: string, perUsd: number): Currency => ({ code, symbol: symbolOf(code), rate: perUsd * 0.005 });
/** Currencies with a rate now. These four are always there, the others come with the daily rates. */
export const CURRENCIES: Record<string, Currency> = Object.fromEntries([['USD', 1], ['EUR', 0.92], ['GBP', 0.79], ['NGN', 1500]].map(([c, r]) => [c, usd(c as string, r as number)]));
/** Money can only be bought or paid out in these. An admin sets their rates. */
let payable = new Set(['USD', 'EUR', 'GBP', 'NGN']);

// Cache the token price so we don't query on every conversion
let cachedNrtPrice = 0.005;
const obj = (v: unknown) => (typeof v === 'string' ? JSON.parse(v) : v) as Record<string, unknown> | null;
/** Reads the NRT price and the rates again and shows the new amounts. */
export async function refreshPrice() {
  const [price, shown, pay] = await Promise.all([getTokenPrice(), supabase.from('display_rates').select('rates').maybeSingle(), supabase.from('kv_settings').select('value').eq('key', 'fx_rates').maybeSingle()]);
  cachedNrtPrice = price;
  const mine = obj(shown.data?.rates) ?? {}, paid = obj(pay.data?.value) ?? {};
  for (const c of ALL_CURRENCIES) { const r = Number(mine[c]); if (r > 0) CURRENCIES[c] = usd(c, r); }
  // Where NetReward pays out itself, people see the same rate that they are paid.
  const set = Object.entries(paid).filter(([, r]) => Number(r) > 0);
  for (const [c, r] of set) CURRENCIES[c] = usd(c, Number(r));
  if (set.length) payable = new Set(['USD', ...set.map(([c]) => c)]);
  useCurrencyStore.setState((s) => ({ ratesAt: s.ratesAt + 1 }));
}
queueMicrotask(() => void refreshPrice().catch(() => {}));

const label = (code: string) => `${code} (${symbolOf(code)})`;
interface CurrencyStore {
  selectedCurrency: string; // e.g. "USD ($)"
  /** The person chose it. If not, it follows the country. */
  chosen: boolean;
  ratesAt: number;
  setCurrency: (currency: string) => void;
  /** Follows the country, unless the person chose a currency. */
  followCountry: (country: string | null) => void;
  /** Back to the currency of the country. */
  automatic: (country: string | null) => void;
  getCurrencyDetails: () => Currency;
  /** The currency for buying and withdrawing. It is the shown one, or dollars where we cannot pay in it. */
  payCurrency: () => Currency;
  convertNrt: (nrtAmount: number, code?: string) => { amount: string; value: number; symbol: string };
}

export const useCurrencyStore = create<CurrencyStore>()(
  persist(
    (set, get) => ({
      selectedCurrency: 'USD ($)',
      chosen: false,
      ratesAt: 0,
      setCurrency: (currency) => set({ selectedCurrency: label(currency.slice(0, 3)), chosen: true }),
      followCountry: (country) => { if (!get().chosen && country) set({ selectedCurrency: label(currencyOf(country)) }); },
      automatic: (country) => set({ chosen: false, selectedCurrency: label(currencyOf(country)) }),
      getCurrencyDetails: () => CURRENCIES[get().selectedCurrency.slice(0, 3)] || CURRENCIES['USD'],
      payCurrency: () => { const c = get().getCurrencyDetails(); return payable.has(c.code) ? c : CURRENCIES['USD']; },
      convertNrt: (nrtAmount, code) => {
        const { symbol, rate: currencyRate } = (code && CURRENCIES[code]) || get().getCurrencyDetails();
        
        // nrtAmount * (USD / NRT) * (Fiat / USD) = Fiat
        // Here, the rate in CURRENCIES was originally based on USD=0.005
        const converted = nrtAmount * cachedNrtPrice * (currencyRate / 0.005); 
        return {
          amount: converted.toLocaleString('en-US', { 
            minimumFractionDigits: 2, 
            maximumFractionDigits: 7 
          }),
          value: Math.floor(converted * 100 + 1e-6) / 100, // money to pay out, never rounded up (the server refuses more than the rate allows); `amount` is display text like "1,234.50"
          symbol
        };
      }
    }),
    {
      name: 'currency-store',
      version: 1,
      // Before this, dollars were the start for everybody, so only another currency was a choice.
      migrate: (old) => { const o = old as Partial<CurrencyStore>; return { ...o, chosen: !!o.selectedCurrency && !o.selectedCurrency.startsWith('USD') } as CurrencyStore; },
      partialize: (s) => ({ selectedCurrency: s.selectedCurrency, chosen: s.chosen }) as CurrencyStore,
      storage: createJSONStorage(() => customStorage),
    }
  )
);
