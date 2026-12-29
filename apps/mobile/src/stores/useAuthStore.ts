import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import type { User, Session } from '@supabase/supabase-js';
import { endSession, supabase } from '@/lib/supabase';
import { useWalletStore } from './useWalletStore';
import { useP2PStore } from './useP2PStore';
import { useNotificationStore } from './useNotificationStore';
import { useSpStore } from './useSpStore';
import { useIspStore } from './useIspStore';
import { useStoreStore } from './useStoreStore';
import { useSecurityStore } from './useSecurityStore';
import { useMeasureStore } from './useMeasureStore';
import { forgetPush } from '@/lib/push';

export type UserRole = 'user' | 'sp' | 'isp' | 'store' | 'influencer' | 'admin';

interface UserProfile {
  id: string;
  email: string;
  phone: string | null;
  role: UserRole;
  active_role: UserRole;
  display_name: string | null;
  avatar_url: string | null;
  kyc_verified: boolean;
  kyc_status: 'none' | 'pending' | 'verified' | 'rejected';
  kyc_user_status: 'none' | 'pending' | 'verified' | 'rejected';
  kyc_sp_status:   'none' | 'pending' | 'verified' | 'rejected';
  kyc_isp_status:  'none' | 'pending' | 'verified' | 'rejected';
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
  isOnboarded: false,
  isLoading: true,
  setUser: (user, role) => {
    const targetRole = role || (user?.user_metadata?.role as UserRole) || 'user';
    const targetActiveRole = (user?.user_metadata?.active_role as UserRole) || role || (user?.user_metadata?.role as UserRole) || 'user';
    set({ 
      user, 
      role: targetRole,
      active_role: targetActiveRole
    });
    if (user?.id) {
      if (targetActiveRole === 'sp') {
        useSpStore.getState().initialize(user.id).catch(console.error);
      } else if (targetActiveRole === 'isp') {
        useIspStore.getState().initialize(user.id).catch(console.error);
      } else if (targetActiveRole === 'store') {
        useStoreStore.getState().initialize(user.id).catch(console.error);
      }
    }
  },
  setSession: (session) => set({ session }),
  setHasOnboarded: (status) => {
    SecureStore.setItemAsync('hasOnboarded', String(status));
    set({ isOnboarded: status });
  },
  setLoading: (status) => set({ isLoading: status }),
  initialize: () => {
    SecureStore.getItemAsync('hasOnboarded').then((val) => {
      if (val === 'true') set({ isOnboarded: true });
    });
    const fetchProfile = async (session: Session | null) => {
      if (!session?.user) {
        set({ session: null, user: null, profile: null, role: 'user', active_role: 'user', isLoading: false });
        return;
      }
      
      const { profile, role: currentRole, active_role: currentActiveRole } = get();
      
      // If we already have a profile in state, preserve the current role to prevent UI flashing
      // Otherwise, try to get it from JWT metadata, fallback to 'user'
      const role = profile ? currentRole : ((session.user.user_metadata?.role as UserRole) || 'user');
      const active_role = profile ? currentActiveRole : ((session.user.user_metadata?.active_role as UserRole) || role);
      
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
          set({ profile: data, role: data.role as UserRole, active_role: (data.active_role || data.role) as UserRole });
          
          // Fetch and subscribe to wallet
          await useWalletStore.getState().fetchBalance(session.user.id);

          // Fetch and subscribe to P2P
          await useP2PStore.getState().fetchOffers();
          await useP2PStore.getState().fetchOrders(session.user.id);
          await useP2PStore.getState().fetchPaymentAccounts(session.user.id);
          await useNotificationStore.getState().fetchNotifications(session.user.id);
          
          // Initialize Role-specific stores
          const targetActiveRole = (data.active_role || data.role) as UserRole;
          if (targetActiveRole === 'sp') {
            await useSpStore.getState().initialize(session.user.id);
          } else if (targetActiveRole === 'isp') {
            await useIspStore.getState().initialize(session.user.id);
          } else if (targetActiveRole === 'store') {
            await useStoreStore.getState().initialize(session.user.id);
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
      fetchProfile(session);
      // The PIN belongs to the account that was signed in, not to whoever signs in next.
      if (event === 'SIGNED_OUT') {
        useSecurityStore.getState().clear().catch(console.error);
        // Nor do the seller's services, campaigns and key.
        useSpStore.setState({ services: [], campaigns: [], checkoutSessions: [], profileId: null, profileLogo: null, error: null });
        useIspStore.setState({ networks: [], campaigns: [], profileId: null, profileLogo: null, error: null });
        useStoreStore.getState().clear();
      }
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
        const targetActiveRole = (data.active_role || data.role) as UserRole;
        set({ profile: data, role: data.role as UserRole, active_role: targetActiveRole });
        if (targetActiveRole === 'sp') {
          await useSpStore.getState().initialize(session.user.id);
        } else if (targetActiveRole === 'isp') {
          await useIspStore.getState().initialize(session.user.id);
        } else if (targetActiveRole === 'store') {
          await useStoreStore.getState().initialize(session.user.id);
        }
      }
    } catch (e) {
      console.error('Error refreshing profile', e);
    }
  },
  signOut: async () => {
    set({ isLoading: true });
    try {
      await forgetPush();
      useMeasureStore.getState().leave();
      await endSession();
      set({ user: null, profile: null, session: null, role: 'user', active_role: 'user' });
      // Only once the session is gone, because this also opens the app lock.
      await useSecurityStore.getState().clear();
    } finally {
      set({ isLoading: false });
    }
  }
}));
