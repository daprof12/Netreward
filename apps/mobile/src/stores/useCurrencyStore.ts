import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { customStorage } from '@/lib/storage';
import { getTokenPrice } from '@/hooks/useTokenPrice';

export type Currency = {
  code: string;
  symbol: string;
  rate: number; // Rate relative to USD (1 NRT = 1 USD)
};

export const CURRENCIES: Record<string, Currency> = {
  'USD': { code: 'USD', symbol: '$', rate: 0.005 },
  'EUR': { code: 'EUR', symbol: '€', rate: 0.0046 },
  'GBP': { code: 'GBP', symbol: '£', rate: 0.00395 },
  'NGN': { code: 'NGN', symbol: '₦', rate: 7.5 },
};

// Cache the token price so we don't query on every conversion
let cachedNrtPrice = 0.005;
/** Reads the NRT price again and shows the new amounts. */
export const refreshPrice = () => getTokenPrice().then(p => { if (p !== cachedNrtPrice) { cachedNrtPrice = p; useCurrencyStore.setState({}); } });
queueMicrotask(() => void refreshPrice());

interface CurrencyStore {
  selectedCurrency: string; // e.g. "USD ($)"
  setCurrency: (currency: string) => void;
  getCurrencyDetails: () => Currency;
  convertNrt: (nrtAmount: number) => { amount: string; value: number; symbol: string };
}

export const useCurrencyStore = create<CurrencyStore>()(
  persist(
    (set, get) => ({
      selectedCurrency: 'USD ($)',
      setCurrency: (currency) => set({ selectedCurrency: currency }),
      getCurrencyDetails: () => {
        const code = get().selectedCurrency.split(' ')[0];
        return CURRENCIES[code] || CURRENCIES['USD'];
      },
      convertNrt: (nrtAmount) => {
        const { symbol, rate: currencyRate } = get().getCurrencyDetails();
        
        // nrtAmount * (USD / NRT) * (Fiat / USD) = Fiat
        // Here, the rate in CURRENCIES was originally based on USD=0.005
        const converted = nrtAmount * cachedNrtPrice * (currencyRate / 0.005); 
        return {
          amount: converted.toLocaleString(undefined, { 
            minimumFractionDigits: 2, 
            maximumFractionDigits: 7 
          }),
          value: Math.floor(converted * 100 + 1e-6) / 100, // money to pay out, never rounded up (the server refuses more than the rate allows); `amount` is display text like "1,234.50"
          symbol
        };
      }
    }),
    {
      name: 'currency-storage',
      storage: createJSONStorage(() => customStorage),
    }
  )
);
