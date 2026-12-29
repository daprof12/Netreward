import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import { useQueryClient } from '@tanstack/react-query';
import { useWalletStore } from '@/stores/useWalletStore';

/**
 * Hook that ensures a user has a Solana wallet assigned.
 * If not, the server creates one. Private keys are never made in, or sent to, the browser.
 */
export function useWalletAutomation() {
  const { user } = useAuthStore();
  const [isSyncing, setIsSyncing] = useState(false);
  const queryClient = useQueryClient();
  const { fetchBalance } = useWalletStore();

  useEffect(() => {
    if (!user) return;

    const checkAndGenerateWallet = async () => {
      try {
        // 1. Check if wallet already has a public key
        const { data: wallet, error: fetchError } = await supabase
          .from('wallets')
          .select('solana_public_key')
          .eq('user_id', user.id)
          .maybeSingle();

        if (fetchError) throw fetchError;

        // 2. If it exists and has a key, we are done
        if (wallet?.solana_public_key) return;

        // 3. Ask the server to create one
        setIsSyncing(true);
        const { data, error } = await supabase.functions.invoke('auto-generate-wallet', { body: {} });
        if (error || !data?.success) throw new Error(data?.error || error?.message || 'Could not create wallet');

        // 4. Invalidate cache and update store to reflect new address/balance
        queryClient.invalidateQueries({ queryKey: ['wallet', user.id] });
        await fetchBalance(user.id);
        
        console.log('Automated Wallet Generation: Success', data.publicKey);
      } catch (e) {
        console.error('Automated Wallet Generation: Failed', e);
      } finally {
        setIsSyncing(false);
      }
    };

    checkAndGenerateWallet();
  }, [user]);

  return { isSyncing };
}
