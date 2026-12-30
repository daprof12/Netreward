import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';

/** A bank from the payment provider. */
export interface Bank {
  code: string;
  name: string;
}

export interface UserPaymentMethod {
  id: string;
  bank_name: string | null;
  account_number: string;
  account_name: string;
  /** False: the bank did not confirm the name, it is what the person typed. */
  name_checked: boolean;
  is_default: boolean;
}

/** The server's own words, or a general message when it could not be reached. */
async function askBankServer(body: object) {
  const { data, error } = await supabase.functions.invoke('validate-bank-account', { body });
  if (!error && data?.success) return data;
  const reply = data ?? await error?.context?.json?.().catch(() => null);
  throw new Error(reply?.error || 'The bank service could not be reached. Check your connection and try again.');
}

/** `open`: the banks are only loaded while the withdrawal window is open. */
export function useWithdrawals(open: boolean) {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();

  // 1. The banks of this person's country, from the payment provider. message says why there are none.
  const { data: choice, error: banksError } = useQuery({
    queryKey: ['banks', user?.id],
    queryFn: async (): Promise<{ banks: Bank[]; message: string | null }> => askBankServer({ list: true }),
    enabled: !!user && open,
    staleTime: 60 * 60 * 1000,
    retry: 1,
  });

  // Whether this person may withdraw to a bank, and the name on their ID. The database checks it again.
  const { data: identity } = useQuery({
    queryKey: ['withdrawal_identity', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_withdrawal_identity');
      if (error) throw error;
      return data as { bank_identity: boolean; verified: boolean; name: string | null };
    },
    enabled: !!user && open,
    retry: 1,
  });

  // 2. Fetch user's saved payment methods
  const { data: paymentMethods, isLoading: isMethodsLoading } = useQuery({
    queryKey: ['payment_methods', user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from('user_payment_methods')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as UserPaymentMethod[];
    },
    enabled: !!user,
  });

  // 3. Add a bank account. The server checks the name with the bank where it can, and saves the account itself.
  const addPaymentMethodMutation = useMutation({
    mutationFn: async (params: { bank_code: string; account_number: string; account_name: string }) =>
      (await askBankServer(params)).account as UserPaymentMethod,
    // Wait for the new list, because the next step shows the account from it.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['payment_methods', user?.id] }),
  });

  // 4. Request withdrawal
  const requestWithdrawalMutation = useMutation({
    mutationFn: async (params: { amountNrt: number; paymentMethodId: string; fiatAmount: number; currency: string }) => {
      if (!user) throw new Error('Not authenticated');
      const { data, error } = await supabase.rpc('request_fiat_withdrawal', {
        p_amount_nrt: params.amountNrt,
        p_payment_method_id: params.paymentMethodId,
        p_fiat_amount: params.fiatAmount,
        p_currency: params.currency
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      // Invalidate everything related to balance and history
      queryClient.invalidateQueries({ queryKey: ['wallet', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['transactions', user?.id] });
    }
  });

  return {
    /** True: they have to verify their identity before a bank withdrawal. */
    mustVerify: !!identity?.bank_identity && !identity.verified,
    /** The name on their ID, when they are verified. A bank account has to be in this name. */
    verifiedName: identity?.bank_identity && identity.verified ? identity.name : null,
    banks: choice?.banks,
    /** Why no account can be added now, or null. */
    noBanks: choice ? choice.message : banksError?.message ?? null,
    paymentMethods,
    isMethodsLoading,
    addPaymentMethod: addPaymentMethodMutation.mutateAsync,
    isAddingMethod: addPaymentMethodMutation.isPending,
    requestWithdrawal: requestWithdrawalMutation.mutateAsync,
    isRequestingWithdrawal: requestWithdrawalMutation.isPending
  };
}
