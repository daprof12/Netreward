import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ChevronLeft, CheckCircle2, Shield } from 'lucide-react-native';

import { useThemeColors } from '@/theme';
import { useSecurityStore } from '@/stores/useSecurityStore';
import PinCheck from '@/components/PinCheck';
import PinPad from '@/components/PinPad';

export default function PinScreen() {
  const colors = useThemeColors();
  const styles = createStyles(colors);
  const router = useRouter();
  const { hasPin, checkPin, setPin: savePin } = useSecurityStore();

  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [changing] = useState(hasPin); // stays the same after saving
  const [step, setStep] = useState<'current' | 'enter' | 'confirm' | 'success'>(hasPin ? 'current' : 'enter');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleChange = async (next: string) => {
    setError('');
    setPin(next);
    if (next.length < 4) return;
    if (step === 'enter') {
      setFirstPin(next);
      setStep('confirm');
    } else if (next !== firstPin) {
      setError('PINs do not match. Try again.');
      setStep('enter');
    } else {
      setSaving(true);
      try {
        await savePin(next);
        setStep('success');
      } catch {
        setError('Could not save your PIN. Try again.');
        setStep('enter');
      }
      setSaving(false);
    }
    setPin('');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.backBtn}>
          <ChevronLeft size={24} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>{changing ? 'Change PIN' : 'Set PIN'}</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.content}>
        {step !== 'success' ? (
          <View style={styles.setupView}>
            <View style={styles.iconContainer}>
              <Shield size={32} color="#f97316" />
            </View>
            
            <Text style={styles.title}>
              {step === 'current' ? 'Enter your current PIN' : step === 'enter' ? 'Create a 4-digit PIN' : 'Confirm your PIN'}
            </Text>
            <Text style={styles.desc}>
              {step === 'current' ? 'We ask for it before you choose a new one.'
                : step === 'enter' ? 'The app will ask for it when you open it.'
                : 'Enter it once more.'}
            </Text>

            {step === 'current' ? (
              <PinCheck check={checkPin} onSuccess={() => setStep('enter')} />
            ) : (
              <>
                <PinPad value={pin} onChange={handleChange} disabled={saving} />
                <Text accessibilityLiveRegion="polite" style={styles.errorText}>{error}</Text>
              </>
            )}
          </View>
        ) : (
          <View style={styles.successView}>
            <View style={styles.successIcon}>
              <CheckCircle2 size={40} color="#22c55e" />
            </View>
            <Text style={styles.title}>PIN Set Successfully!</Text>
            <Text style={styles.desc}>The app now asks for it on start and after a minute in the background.</Text>
            
            <Pressable 
              style={styles.doneBtn}
              onPress={() => router.back()}
            >
              <Text style={styles.doneBtnText}>Done</Text>
            </Pressable>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPrimary },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bgSecondary, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: colors.textPrimary },
  content: { flex: 1, justifyContent: 'center', padding: 24 },
  
  setupView: { alignItems: 'center', width: '100%' },
  iconContainer: { width: 64, height: 64, borderRadius: 16, backgroundColor: 'rgba(249, 115, 22, 0.1)', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  title: { fontSize: 24, letterSpacing: -0.6, fontWeight: 'bold', color: colors.textPrimary, marginBottom: 8, textAlign: 'center' },
  desc: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', marginBottom: 32 },
  
  errorText: { color: colors.error, fontSize: 14, fontWeight: '500', minHeight: 40 },

  successView: { alignItems: 'center', width: '100%' },
  successIcon: { width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(34, 197, 94, 0.1)', borderWidth: 4, borderColor: 'rgba(34, 197, 94, 0.2)', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  doneBtn: { width: '100%', backgroundColor: colors.accentFill, padding: 16, borderRadius: 16, alignItems: 'center', marginTop: 32 },
  doneBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});
