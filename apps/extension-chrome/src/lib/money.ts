import { useSettingsStore } from '../stores/useSettingsStore';

const RATES = { USD: ['$', 0.005], EUR: ['€', 0.0046], GBP: ['£', 0.00395], NGN: ['₦', 7.5] } as const;

/** Writes an NRT amount in the chosen currency, as the web app does. */
export function useMoney() {
  const { currency, nrtPrice } = useSettingsStore();
  const [symbol, rate] = RATES[currency] ?? RATES.USD;
  return (nrt: number) => `≈ ${symbol}${(nrt * nrtPrice * (rate / 0.005)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 7 })} ${currency}`;
}
