import React, { useEffect, useRef, useState } from 'react';
import { Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Fingerprint, Lock } from 'lucide-react-native';
import PinCheck from '@/components/PinCheck';
import LogoutConfirmModal from '@/components/ui/LogoutConfirmModal';
import { useSecurityStore } from '@/stores/useSecurityStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useThemeColors } from '@/theme';

/** Shown instead of the app. Names no account, because whoever holds the phone can see it. */
export default function LockScreen() {
  const colors = useThemeColors();
  const styles = createStyles(colors);
  const { status, biometricsEnabled, load, unlockWithPin, unlockWithBiometrics } = useSecurityStore();
  const signOut = useAuthStore((s) => s.signOut);
  const [confirming, setConfirming] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  const asked = useRef(false);
  const unreadable = status === 'error';

  const askBiometrics = async () => {
    setError('');
    if (!(await unlockWithBiometrics().catch(() => false))) setError('Could not confirm it was you. Try again or use your PIN.');
  };

  useEffect(() => {
    if (!biometricsEnabled || unreadable || asked.current) return;
    asked.current = true;
    askBiometrics();
  }, [biometricsEnabled, unreadable]);

  const handleSignOut = async () => {
    setConfirming(false);
    setSigningOut(true);
    setError('');
    await signOut().catch(() => setError('Could not sign out. Try again.'));
    setSigningOut(false);
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Lock size={40} color={colors.accentText} />
        <Text style={styles.title}>NetReward is locked</Text>
        <Text style={styles.text}>
          {unreadable ? 'Your lock settings could not be read. Try again, or sign out and log in again.' : 'Enter your PIN to continue.'}
        </Text>

        {unreadable
          ? <Pressable accessibilityRole="button" style={styles.button} onPress={load}><Text style={styles.buttonText}>Try again</Text></Pressable>
          : <PinCheck check={unlockWithPin} />}

        {biometricsEnabled && !unreadable && (
          <Pressable accessibilityRole="button" style={styles.button} onPress={askBiometrics}>
            <Fingerprint size={20} color="#fff" />
            <Text style={styles.buttonText}>Use fingerprint or face</Text>
          </Pressable>
        )}

        {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}

        <Pressable accessibilityRole="button" style={styles.link} disabled={signingOut} onPress={() => setConfirming(true)}>
          <Text style={styles.linkText}>{signingOut ? 'Signing out…' : 'Forgot your PIN? Sign out'}</Text>
        </Pressable>
      </ScrollView>
      <LogoutConfirmModal isOpen={confirming} onClose={() => setConfirming(false)} onConfirm={handleSignOut} />
    </SafeAreaView>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPrimary },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { fontSize: 24, letterSpacing: -0.6, fontWeight: 'bold', color: colors.textPrimary, marginTop: 16, marginBottom: 8, textAlign: 'center' },
  text: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', marginBottom: 24 },
  button: { flexDirection: 'row', gap: 8, width: '100%', maxWidth: 300, backgroundColor: colors.accentFill, padding: 16, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  error: { color: colors.error, fontSize: 14, textAlign: 'center', marginTop: 12 },
  link: { padding: 16, marginTop: 8 },
  linkText: { color: colors.textSecondary, fontSize: 14, textDecorationLine: 'underline' },
});
