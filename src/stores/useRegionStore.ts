import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { customStorage } from '@/lib/storage';
import { detectCountry, languageFor } from '@/lib/region';
import type { Lang } from '@/lib/i18n';
import { useCurrencyStore } from '@/stores/useCurrencyStore';

interface RegionStore {
  /** Two letters, from the internet address. Null until it is known. */
  country: string | null;
  readAt: number;
  lang: Lang;
  /** The person chose the language. If not, it follows the country. */
  chosen: boolean;
  setLang: (lang: Lang) => void;
  automatic: () => void;
  /** Looks up the country, at most twice a day, and lets language and currency follow it. */
  detect: (addresses: string[], wait?: number) => Promise<void>;
}

export const useRegionStore = create<RegionStore>()(persist((set, get) => ({
  country: null, readAt: 0, lang: languageFor(null), chosen: false,
  setLang: (lang) => set({ lang, chosen: true }),
  automatic: () => set((s) => ({ chosen: false, lang: languageFor(s.country) })),
  detect: async (addresses, wait) => {
    if (get().country && Date.now() - get().readAt < 12 * 3600_000) return;
    const country = await detectCountry(addresses, wait);
    if (!country) return;
    set((s) => ({ country, readAt: Date.now(), lang: s.chosen ? s.lang : languageFor(country) }));
    useCurrencyStore.getState().followCountry(country);
  },
}), { name: 'region-store', storage: createJSONStorage(() => customStorage) }));
