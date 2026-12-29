import React, { useEffect, useRef, useState } from 'react';
import { Stack, useGlobalSearchParams, useNavigationContainerRef, usePathname, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAuthStore } from '@/stores/useAuthStore';
import BottomNav from '@/components/BottomNav';
import { useThemeColors } from '@/theme';
import { useLiveData } from '@/hooks/useLiveData';
import { useSecurityStore } from '@/stores/useSecurityStore';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import NetworkStatusManager from '@/components/NetworkStatusManager';
import AppLock from '@/components/AppLock';
import NrtLoader from '@/components/ui/NrtLoader';
import FinishSignup from '@/components/FinishSignup';
import { madeWithSocial } from '@/lib/socialLogin';
import ToastHost from '@/components/ui/ToastHost';
import PushMessages from '@/components/PushMessages';
import ConfirmHost from '@/components/ui/ConfirmHost';

const queryClient = new QueryClient();

function LiveData() { useLiveData(); return null; }

export default function RootLayout() {
  const colors = useThemeColors();
  const { initialize, isLoading, user, isOnboarded } = useAuthStore();
  const segments = useSegments();
  const pathname = usePathname();
  const { session } = useGlobalSearchParams<{ session?: string }>();
  const wanted = useRef<string | undefined>(undefined);
  const router = useRouter();
  const [isReady, setIsReady] = useState(false);
  // Someone new who came with Google or Apple still has to choose a name, country and account type.
  const [signupChecked, setSignupChecked] = useState('');
  const finishing = madeWithSocial(user) && signupChecked !== user?.id;
  const isOpen = useSecurityStore((s) => s.status === 'unlocked');
  const navigation = useNavigationContainerRef();
  const leftScreen = useRef<ReturnType<typeof navigation.getRootState> | undefined>(undefined);

  // Locking takes the screens away. Remember where the person was, to bring them back there.
  useEffect(() => useSecurityStore.subscribe((now, before) => {
    if (before.status === 'unlocked' && now.status === 'locked') leftScreen.current = navigation.getRootState();
  }), [navigation]);

  useEffect(() => {
    initialize();
    setIsReady(true);
  }, []);

  useEffect(() => {
    if (!isReady || isLoading || !isOpen || finishing) return;

    const back = leftScreen.current;
    leftScreen.current = undefined;
    if (back && user) {
      navigation.resetRoot(back);
      return;
    }

    const inAuthGroup = segments[0] === '(auth)';
    // A payment link can open the app for someone who has to sign in first.
    if ((!user || !isOnboarded) && (segments as string[])[1] === 'pay') wanted.current = pathname + (session ? `?session=${session}` : '');
    const isRoot = (segments as string[]).length === 0;

    if (!isOnboarded) {
      if (segments[0] !== 'onboarding') {
        router.replace('/onboarding');
      }
    } else if (!user) {
      if (!inAuthGroup) {
        router.replace('/(auth)');
      }
    } else {
      if (inAuthGroup || isRoot || segments[0] === 'onboarding') {
        const next = wanted.current;
        wanted.current = undefined;
        router.replace('/(tabs)');
        if (next) router.push(next as any);
      }
    }
  }, [user, isOnboarded, isLoading, isReady, isOpen, finishing, segments]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style={colors.isDark ? 'light' : 'dark'} />
        <AppLock>
          {!isReady || isLoading ? (
            <NrtLoader message="Initializing..." size="lg" />
          ) : finishing ? (
            <FinishSignup onDone={() => setSignupChecked(user!.id)} />
          ) : (
            <QueryClientProvider client={queryClient}>
              <NetworkStatusManager />
              <LiveData />
              <PushMessages />
              <ConfirmHost />
              {/* Its own provider: above the bar there is no edge of the screen left to keep free. */}
              <SafeAreaProvider style={{ flex: 1 }}>
                <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />
              </SafeAreaProvider>
              {!!user && isOnboarded && <BottomNav />}
            </QueryClientProvider>
          )}
          <ToastHost root />
        </AppLock>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
