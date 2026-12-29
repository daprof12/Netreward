import React, { useEffect, useState } from 'react';
import { AppState, Modal, Platform, StyleSheet, View } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';
import { Lock } from 'lucide-react-native';
import LockScreen from '@/components/LockScreen';
import NrtLoader from '@/components/ui/NrtLoader';
import { LOCK_AFTER_MS, useSecurityStore } from '@/stores/useSecurityStore';
import { useThemeColors } from '@/theme';

/**
 * Asks for the PIN or fingerprint on start and after a minute in the background.
 * While locked the app itself is not on screen at all, so no open window or sheet can show through.
 */
export default function AppLock({ children }: { children: React.ReactNode }) {
  const { status, hasPin, load, reset, lock } = useSecurityStore();
  const [away, setAway] = useState(false);

  useEffect(() => {
    load();
    return reset; // Android can rebuild the screen while the code keeps running: that counts as a new start
  }, [load, reset]);

  useEffect(() => {
    let leftAt: number | null = null;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        const gone = leftAt === null ? 0 : Date.now() - leftAt;
        leftAt = null;
        // Less than zero: the clock was set back while the app was away.
        if (gone < 0 || gone >= LOCK_AFTER_MS) lock();
        if (useSecurityStore.getState().status === 'error') load();
        setAway(false);
      } else {
        if (state === 'background') leftAt ??= Date.now();
        setAway(true);
      }
    });
    return () => subscription.remove();
  }, [load, lock]);

  if (status === 'loading') return <NrtLoader message="Initializing..." size="lg" />;
  if (status !== 'unlocked') return <LockScreen />;
  return (
    <>
      {children}
      {away && hasPin && <Cover />}
    </>
  );
}

/** Hides the app in the app switcher, and until we know whether to lock on return. Sits above open windows too. */
function Cover() {
  const colors = useThemeColors();
  const cover = (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgPrimary, alignItems: 'center', justifyContent: 'center' }]}>
      <Lock size={40} color={colors.accentText} />
    </View>
  );
  if (Platform.OS === 'ios') return <FullWindowOverlay>{cover}</FullWindowOverlay>;
  return <Modal visible animationType="none" onRequestClose={() => {}}>{cover}</Modal>;
}
