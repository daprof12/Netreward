import React, { useState } from 'react';
import { View, Text, StyleSheet, Switch } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ChevronLeft, Fingerprint, KeyRound, LockOpen, ShieldCheck } from 'lucide-react-native';

import { useThemeColors, shadows } from '@/theme';
import { useSecurityStore } from '@/stores/useSecurityStore';
import { biometricsAvailable, checkBiometrics } from '@/lib/biometrics';
import BottomSheet from '@/components/ui/BottomSheet';
import PinCheck from '@/components/PinCheck';

export default function SecurityScreen() {
  const colors = useThemeColors();
  const styles = createStyles(colors);
  const router = useRouter();
  const { hasPin, biometricsEnabled, setBiometricsEnabled, checkPin, clear } = useSecurityStore();

  // What the person is entering their PIN for.
  const [asking, setAsking] = useState<'biometrics' | 'off' | null>(null);
  const [message, setMessage] = useState('');

  const handleToggleBiometrics = async (on: boolean) => {
    setMessage('');
    try {
      if (!on) await setBiometricsEnabled(false);
      else if (!hasPin) setMessage('Set a PIN first');
      else if (!(await biometricsAvailable())) setMessage('Set up a fingerprint or face in your phone settings first');
      else setAsking('biometrics');
    } catch {
      setMessage('Could not save. Try again.');
    }
  };

  const handlePinConfirmed = async () => {
    const reason = asking;
    setAsking(null);
    try {
      if (reason === 'off') {
        await clear();
        setMessage('App lock is off');
      } else if (await checkBiometrics('Turn on fingerprint or face unlock')) {
        await setBiometricsEnabled(true);
        setMessage('Fingerprint or face unlock is on');
      } else {
        setMessage('Could not confirm it was you');
      }
    } catch {
      setMessage('Could not save. Try again.');
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.backBtn}>
          <ChevronLeft size={24} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>Security & 2FA</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.content}>
        <View style={styles.card}>
          <View style={[styles.row, styles.borderBottom]}>
            <View style={styles.rowLeft}>
              <View style={styles.iconContainer}>
                <Fingerprint size={24} color={colors.accentText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Fingerprint or face</Text>
                <Text style={styles.rowDesc}>{hasPin ? 'Unlock without typing your PIN' : 'Set a PIN first'}</Text>
              </View>
            </View>
            <Switch
              value={biometricsEnabled}
              onValueChange={handleToggleBiometrics}
              trackColor={{ false: colors.bgPrimary, true: colors.accentPrimary }}
              thumbColor="#fff"
            />
          </View>

          <Pressable 
            style={[styles.row, hasPin && styles.borderBottom]}
            onPress={() => router.push('/settings/pin')}
          >
            <View style={styles.rowLeft}>
              <View style={[styles.iconContainer, { backgroundColor: 'rgba(249, 115, 22, 0.1)' }]}>
                <KeyRound size={24} color="#f97316" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>App lock PIN</Text>
                <Text style={styles.rowDesc}>{hasPin ? 'Asked on start and after a minute away' : 'Lock the app with a 4-digit PIN'}</Text>
              </View>
            </View>
            <View style={styles.actionBtn}>
              <Text style={styles.actionBtnText}>{hasPin ? 'Change' : 'Set PIN'}</Text>
            </View>
          </Pressable>

          {hasPin && (
            <Pressable accessibilityRole="button" style={styles.row} onPress={() => { setMessage(''); setAsking('off'); }}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconContainer, { backgroundColor: 'rgba(239, 68, 68, 0.1)' }]}>
                  <LockOpen size={24} color={colors.error} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Turn off app lock</Text>
                  <Text style={styles.rowDesc}>Needs your PIN</Text>
                </View>
              </View>
            </Pressable>
          )}
        </View>

        {message ? <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text> : null}

        <View style={styles.infoBox}>
          <View style={styles.infoIcon}>
            <ShieldCheck size={24} color="#22c55e" />
          </View>
          <Text style={styles.infoText}>
            Your PIN stays on this phone, and only in scrambled form. After 10 wrong tries you are signed out. If you forget it, sign out and log in again.
          </Text>
        </View>
      </View>

      <BottomSheet visible={!!asking} onClose={() => setAsking(null)} title="Enter your PIN">
        <Text style={styles.sheetDesc}>
          {asking === 'off' ? 'Enter your PIN to turn off the app lock.' : 'Enter your PIN to turn on fingerprint or face unlock.'}
        </Text>
        <PinCheck check={checkPin} onSuccess={handlePinConfirmed} />
      </BottomSheet>
    </SafeAreaView>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPrimary },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.glassBorder },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bgSecondary, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: colors.textPrimary },
  content: { padding: 16, flex: 1 },
  
  card: { backgroundColor: colors.glass, ...shadows.glass, borderRadius: 20, borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden', marginBottom: 24 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20 },
  borderBottom: { borderBottomWidth: 1, borderBottomColor: colors.glassBorder },
  rowLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 16 },
  iconContainer: { width: 48, height: 48, borderRadius: 16, backgroundColor: 'rgba(139, 92, 246, 0.1)', alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 16, fontWeight: 'bold', color: colors.textPrimary },
  rowDesc: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  actionBtn: { backgroundColor: 'rgba(139, 92, 246, 0.1)', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  actionBtnText: { color: colors.accentText, fontSize: 12, fontWeight: 'bold' },

  message: { fontSize: 14, color: colors.textPrimary, textAlign: 'center', marginBottom: 24 },

  infoBox: { flexDirection: 'row', gap: 16, backgroundColor: 'rgba(34, 197, 94, 0.05)', padding: 20, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(34, 197, 94, 0.2)' },
  infoIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(34, 197, 94, 0.1)', alignItems: 'center', justifyContent: 'center' },
  infoText: { flex: 1, fontSize: 14, color: colors.textSecondary, lineHeight: 22 },

  sheetDesc: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', marginBottom: 24, lineHeight: 22 },
});
