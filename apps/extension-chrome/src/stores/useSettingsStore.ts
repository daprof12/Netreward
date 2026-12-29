import { create } from 'zustand';
import { supabase } from '../lib/supabase';

export type Theme = 'System' | 'Light' | 'Dark';
export type Currency = 'USD' | 'EUR' | 'GBP' | 'NGN';
export type Language = 'en' | 'es' | 'fr';

interface SettingsState {
  theme: Theme;
  currency: Currency;
  language: Language;
  nrtPrice: number;
  setTheme: (theme: Theme) => Promise<void>;
  setCurrency: (currency: Currency) => Promise<void>;
  setLanguage: (language: Language) => Promise<void>;
  initializeSettings: () => Promise<void>;
  fetchNrtPrice: () => Promise<void>;
}

const store = typeof chrome !== 'undefined' ? chrome.storage?.local : undefined;
const read = async (): Promise<Record<string, string | undefined>> => store ? await store.get(['theme', 'currency', 'language']) : { theme: localStorage.getItem('theme') ?? undefined, currency: localStorage.getItem('currency') ?? undefined, language: localStorage.getItem('language') ?? undefined };
const save = async (key: string, value: string) => { if (store) await store.set({ [key]: value }); else localStorage.setItem(key, value); };

const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
const paint = (theme: Theme) => document.documentElement.setAttribute('data-theme', theme === 'Dark' || (theme === 'System' && systemDark.matches) ? 'dark' : 'light');

export const useSettingsStore = create<SettingsState>((set, get) => ({
  theme: 'System',
  currency: 'USD',
  language: 'en',
  nrtPrice: 0.005,

  initializeSettings: async () => {
    const saved = await read();
    // Before version 1.1 the theme was saved in small letters.
    const theme = (['System', 'Light', 'Dark'] as const).find((t) => t.toLowerCase() === saved.theme?.toLowerCase()) ?? 'System';
    set({ theme, currency: (saved.currency ?? 'USD') as Currency, language: (saved.language ?? 'en') as Language });
    paint(theme);
    systemDark.addEventListener('change', () => paint(get().theme));
    void get().fetchNrtPrice();
  },

  fetchNrtPrice: async () => {
    const { data } = await supabase.from('kv_settings').select('value').eq('key', 'token_config').maybeSingle();
    try {
      const price = Number((typeof data?.value === 'string' ? JSON.parse(data.value) : data?.value)?.currentValue);
      if (price > 0) set({ nrtPrice: price });
    } catch (e) { console.warn('NRT price', e); }
  },

  setTheme: async (theme) => { set({ theme }); paint(theme); await save('theme', theme); },
  setCurrency: async (currency) => { set({ currency }); await save('currency', currency); },
  setLanguage: async (language) => { set({ language }); await save('language', language); },
}));
