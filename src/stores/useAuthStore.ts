import { useSecurityStore } from '@/stores/useSecurityStore';
import { create } from 'zustand';
import type { User, Session } from '@supabase/supabase-js';
import { endSession, supabase } from '@/lib/supabase';
import { useWalletStore } from './useWalletStore';
import { useP2PStore } from './useP2PStore';
import { useNotificationStore } from './useNotificationStore';
import { useSpStore } from './useSpStore';
import { useIspStore } from './useIspStore';
import { useStoreStore } from './useStoreStore';

export type UserRole = 'user' | 'sp' | 'isp' | 'store' | 'influencer' | 'admin';

interface UserProfile {
  id: string;
  email: string;
  role: UserRole;
  active_role: UserRole;
  display_name: string | null;
  avatar_url: string | null;
  phone?: string | null;
  kyc_verified: boolean;
  kyc_status: 'none' | 'pending' | 'verified' | 'rejected';
  kyc_user_status: 'none' | 'pending' | 'verified' | 'rejected';
  kyc_sp_status:   'none' | 'pending' | 'verified' | 'rejected';
  kyc_isp_status:  'none' | 'pending' | 'verified' | 'rejected';
  kyc_store_status: 'none' | 'pending' | 'verified' | 'rejected';
  country: string | null;
}

interface AuthState {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
  active_role: UserRole;
  session: Session | null;
  isOnboarded: boolean;
  isLoading: boolean;
  setUser: (user: User | null, role?: UserRole) => void;
  setSession: (session: Session | null) => void;
  setHasOnboarded: (status: boolean) => void;
  setLoading: (status: boolean) => void;
  initialize: () => void;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  profile: null,
  role: 'user',
  active_role: 'user',
  session: null,
  isOnboarded: localStorage.getItem('hasOnboarded') === 'true',
  isLoading: true,
  setUser: (user, role) => set((state) => ({ 
    user, 
    role: role || (user?.user_metadata?.role as UserRole) || 'user',
    active_role: role || (user?.user_metadata?.active_role as UserRole) || (user?.user_metadata?.role as UserRole) || 'user'
  })),
  setSession: (session) => set({ session }),
  setHasOnboarded: (status) => {
    localStorage.setItem('hasOnboarded', String(status));
    set({ isOnboarded: status });
  },
  setLoading: (status) => set({ isLoading: status }),
  initialize: () => {
    const fetchProfile = async (session: Session | null) => {
      if (!session?.user) {
        set({ session: null, user: null, profile: null, role: 'user', active_role: 'user', isLoading: false });
        return;
      }
      
      const { profile, role: currentRole, active_role: currentActiveRole } = get();
      
      // If we already have a profile in state, preserve the current role to prevent UI flashing
      // Or if a role was explicitly set (e.g. by AdminLogin before DB fetch), preserve it.
      const role = (profile || currentRole !== 'user') ? currentRole : ((session.user.user_metadata?.role as UserRole) || 'user');
      const active_role = (profile || currentActiveRole !== 'user') ? currentActiveRole : ((session.user.user_metadata?.active_role as UserRole) || role);
      
      // ONLY set isLoading to true if we don't have a profile yet.
      // This prevents the global "spinner" from clearing the UI during navigations.
      if (!profile) {
        set({ session, user: session.user, role, active_role, isLoading: true });
      } else {
        set({ session, user: session.user, role, active_role });
      }
      
      try {
        const { data, error } = await supabase
          .from('users')
          .select('*')
          .eq('id', session.user.id)
          .maybeSingle();
          
        if (!error && data) {
          // Admin users always enter admin mode — active_role switching is only for non-admin multi-role users
          const resolvedActiveRole = data.role === 'admin' ? 'admin' : ((data.active_role || data.role) as UserRole);
          set({ profile: data, role: data.role as UserRole, active_role: resolvedActiveRole });
          
          // Fetch and subscribe to wallet
          await useWalletStore.getState().fetchBalance(session.user.id);

          // Fetch and subscribe to P2P
          await useP2PStore.getState().fetchOffers();
          await useP2PStore.getState().fetchOrders(session.user.id);
          await useP2PStore.getState().fetchPaymentAccounts(session.user.id);
          await useNotificationStore.getState().fetchNotifications(session.user.id);
          
          // Initialize Role-specific stores
          if (role === 'sp' || role === 'store') {
            await useSpStore.getState().initialize(session.user.id);
          } else if (role === 'isp') {
            await useIspStore.getState().initialize(session.user.id);
          }
        }
      } catch (e) {
        console.error('Error fetching profile', e);
      } finally {
        set({ isLoading: false });
      }
    };

    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      fetchProfile(session);
    });

    // Listen for auth changes
    supabase.auth.onAuthStateChange((event, session) => {
      // Also when another tab signed out or the server ended the session.
      if (event === 'SIGNED_OUT') useSecurityStore.getState().clear();
      fetchProfile(session);
    });
  },
  refreshProfile: async () => {
    const { session } = get();
    if (!session?.user) return;
    
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', session.user.id)
        .single();
        
      if (!error && data) {
        set({ profile: data, role: data.role as UserRole, active_role: data.role === 'admin' ? 'admin' : (data.active_role || data.role) as UserRole });
      }
    } catch (e) {
      console.error('Error refreshing profile', e);
    }
  },
  signOut: async () => {
    set({ isLoading: true });
    try {
      await endSession();
    } catch (err) {
      console.warn("Server sign-out failed, clearing local state:", err);
    }
    useSecurityStore.getState().clear(); // the next person on this device sets their own PIN
    useSpStore.getState().clear?.();
    useIspStore.getState().clear?.();
    useStoreStore.getState().clear();
    set({ user: null, profile: null, session: null, role: 'user', active_role: 'user', isLoading: false });
  }
}));
