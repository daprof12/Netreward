import { create } from 'zustand';
import { supabase } from '@/lib/supabase';

interface WalletState {
  balanceNRT: number;
  fiatValue: number; 
  isLoading: boolean;
  walletId: string | null;
  fetchBalance: (userId: string) => Promise<void>;
  setLoading: (state: boolean) => void;
}

export const useWalletStore = create<WalletState>((set, get) => ({
  balanceNRT: 0,
  fiatValue: 0.005, 
  isLoading: false,
  walletId: null,
  fetchBalance: async (userId: string) => {
    set({ isLoading: true });
    const { data, error } = await supabase
      .from('wallets')
      .select('id, nrt_balance')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      console.error('Error fetching wallet:', error);
    } else if (data) {
      set({ balanceNRT: data.nrt_balance, walletId: data.id });
    } else {
      // No wallet found, don't throw 406
      set({ balanceNRT: 0, walletId: null });
    }
    set({ isLoading: false });
  },
  setLoading: (state: boolean) => set({ isLoading: state }),
}));
