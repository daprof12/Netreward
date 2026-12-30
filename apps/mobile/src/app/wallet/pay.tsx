import ToastHost from '@/components/ui/ToastHost';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AlertCircle, CheckCircle2, Store, X } from 'lucide-react-native';
import PinCheck from '@/components/PinCheck';
import { loadCheckout, nextRenewal, payCheckout, readPaymentCode, type Checkout } from '@/lib/checkout';
import { checkBiometrics } from '@/lib/biometrics';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSecurityStore } from '@/stores/useSecurityStore';
import { useThemeColors, shadows } from '@/theme';

const nrt = (n: number) => `${n.toLocaleString(undefined, { maximumFractionDigits: 8 })} NRT`;
const day = (d: Date) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

/** Pays a checkout that was scanned or opened from a link: netreward://wallet/pay?session=… */
export default function PayScreen() {
  const colors = useThemeColors();
  const styles = createStyles(colors);
  const router = useRouter();
  const params = useLocalSearchParams<{ session?: string }>();
  const id = readPaymentCode(params.session ?? '');
  const userId = useAuthStore((s) => s.user?.id);
  const { hasPin, biometricsEnabled, checkPin } = useSecurityStore();

  const [state, setState] = useState<'loading' | 'review' | 'paying' | 'paid' | 'problem'>('loading');
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [balance, setBalance] = useState(0);
  const [problem, setProblem] = useState('');
  const [autoRenew, setAutoRenew] = useState(false); // the buyer must choose this, so never ticked beforehand
  const [askPin, setAskPin] = useState(false);
  const [now, setNow] = useState(Date.now());

  const fail = (text: string) => { setProblem(text); setState('problem'); };

  const load = useCallback(async () => {
    setState('loading');
    if (!id || !userId) return fail('This is not a NetReward payment code.');
    try {
      const [c, wallet] = await Promise.all([loadCheckout(id), supabase.from('wallets').select('nrt_balance').eq('user_id', userId).maybeSingle()]);
      if (!c) return fail('This payment does not exist or somebody else paid it.');
      setCheckout(c);
      setBalance(Number(wallet.data?.nrt_balance ?? 0));
      if (c.status === 'completed') return setState('paid');
      if (c.merchant_id === userId) return fail('This is your own payment request. A customer has to scan it.');
      if (c.status !== 'pending' || new Date(c.expires_at).getTime() < Date.now()) return fail('This payment request has expired. Ask the merchant for a new one.');
      setState('review');
    } catch {
      fail('The payment could not be loaded. Check your connection and try again.');
    }
  }, [id, userId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const pay = async () => {
    setAskPin(false);
    if (!checkout || !userId) return;
    setState('paying');
    try {
      await payCheckout(checkout, userId, autoRenew);
      setState('paid');
    } catch (e: any) {
      // The answer can get lost on a bad connection after the money moved: look before saying it failed.
      const again = await loadCheckout(checkout.id).catch(() => null);
      if (again?.status === 'completed') return setState('paid');
      fail(e?.message || 'The payment did not go through. Nothing was taken.');
    }
  };

  const confirm = async () => {
    if (biometricsEnabled && (await checkBiometrics('Confirm payment'))) return pay();
    if (hasPin) setAskPin(true);
    else void pay();
  };

  const left = checkout ? Math.max(0, Math.floor((new Date(checkout.expires_at).getTime() - now) / 1000)) : 0;
  const tooLittle = !!checkout && balance < checkout.amount_nrt;
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/wallet' as any));

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.headerTitle} accessibilityRole="header">Pay</Text>
        <Pressable onPress={leave} disabled={state === 'paying'} accessibilityRole="button" accessibilityLabel="Close" style={styles.close}><X size={22} color={colors.textPrimary} /></Pressable>
      </View>

      {(state === 'loading' || state === 'paying') && (
        <View style={styles.center}><ActivityIndicator size="large" color={colors.accentText} /><Text style={styles.muted}>{state === 'paying' ? 'Paying…' : 'Loading payment…'}</Text></View>
      )}

      {state === 'problem' && (
        <View style={styles.center}>
          <AlertCircle size={56} color={colors.error} />
          <Text style={styles.big}>That did not work</Text>
          <Text style={styles.muted} accessibilityLiveRegion="polite">{problem}</Text>
          {checkout?.status === 'pending' && left > 0 && <Button label="Try again" onPress={load} styles={styles} />}
          <Button label="Close" onPress={leave} styles={styles} quiet />
        </View>
      )}

      {state === 'paid' && checkout && (
        <View style={styles.center} accessibilityLiveRegion="polite">
          <CheckCircle2 size={72} color={colors.accentSecondary} />
          <Text style={styles.big}>Paid</Text>
          <Text style={styles.muted}>{nrt(checkout.amount_nrt)} to {checkout.merchant_name}</Text>
          {checkout.success_url && /^https:\/\//i.test(checkout.success_url) ? <Button label="Back to the merchant" onPress={() => Linking.openURL(checkout.success_url!)} styles={styles} /> : null}
          <Button label="See my payments" onPress={() => router.replace('/transactions' as any)} styles={styles} quiet />
        </View>
      )}

      {state === 'review' && checkout && (
        <>
          <ScrollView contentContainerStyle={styles.body}>
            <View style={styles.merchant}>
              {checkout.merchant_logo ? <Image source={{ uri: checkout.merchant_logo }} style={styles.logo} /> : <View style={[styles.logo, styles.logoEmpty]}><Store size={26} color={colors.accentText} /></View>}
              <Text style={styles.big}>{checkout.merchant_name}</Text>
              {checkout.description ? <Text style={styles.muted}>{checkout.description}</Text> : null}
              <Text style={styles.amount}>{nrt(checkout.amount_nrt)}</Text>
            </View>
            <View style={styles.card}>
              <View style={styles.line}><Text style={styles.key}>Your balance</Text><Text style={[styles.value, tooLittle && { color: colors.error }]}>{nrt(balance)}</Text></View>
              <View style={styles.line}><Text style={styles.key}>Expires in</Text><Text style={styles.value}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</Text></View>
            </View>
            {checkout.is_subscription && checkout.billing_interval ? (
              <View style={styles.card}>
                <View style={styles.line}>
                  <Text style={[styles.value, { flex: 1, textAlign: 'left' }]}>Pay automatically every {checkout.billing_interval}</Text>
                  <Switch value={autoRenew} onValueChange={setAutoRenew} accessibilityLabel={`Pay automatically every ${checkout.billing_interval}`} trackColor={{ false: colors.glassBorder, true: colors.accentPrimary }} thumbColor="#fff" />
                </View>
                <Text style={styles.small}>{autoRenew
                  ? `The next ${nrt(checkout.amount_nrt)} is taken on ${day(nextRenewal(checkout.billing_interval))}. We remind you before, and you can cancel at any time in Settings, Subscriptions.`
                  : `You pay once, for one ${checkout.billing_interval}. Nothing is taken after that. Turn this on to keep it running.`}</Text>
              </View>
            ) : null}
            {tooLittle ? <Text style={[styles.small, { color: colors.error }]}>Your balance is too low for this payment.</Text> : null}
          </ScrollView>
          <View style={styles.footer}>
            {tooLittle ? <Button label="Top up wallet" onPress={() => router.push('/wallet/deposit' as any)} styles={styles} />
              : <Button label={left <= 0 ? 'Expired' : checkout.is_subscription && autoRenew ? `Subscribe, ${nrt(checkout.amount_nrt)} every ${checkout.billing_interval}` : `Pay ${nrt(checkout.amount_nrt)}`} disabled={left <= 0} onPress={confirm} styles={styles} />}
          </View>
        </>
      )}

      <Modal visible={askPin} transparent animationType="slide" onRequestClose={() => setAskPin(false)}>
        <View style={styles.sheetArea}>
          <View style={styles.sheet} accessibilityViewIsModal>
            <Text style={styles.big}>Enter your PIN</Text>
            <PinCheck check={checkPin} onSuccess={pay} />
            <Button label="Cancel" onPress={() => setAskPin(false)} styles={styles} quiet />
          </View>
        </View>
        <ToastHost />
      </Modal>
    </SafeAreaView>
  );
}

function Button({ label, onPress, styles, quiet, disabled }: { label: string; onPress: () => void; styles: any; quiet?: boolean; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, quiet && styles.quiet, disabled && { opacity: 0.5 }, pressed && { transform: [{ scale: 0.98 }] }]}>
      <Text style={[styles.buttonText, quiet && styles.quietText]}>{label}</Text>
    </Pressable>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPrimary },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  headerTitle: { fontSize: 22, fontWeight: 'bold', color: colors.textPrimary },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.bgSecondary, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  body: { padding: 20, gap: 16 },
  merchant: { alignItems: 'center', gap: 6, paddingVertical: 12 },
  logo: { width: 64, height: 64, borderRadius: 18, marginBottom: 6 },
  logoEmpty: { backgroundColor: colors.bgSecondary, alignItems: 'center', justifyContent: 'center' },
  big: { fontSize: 20, fontWeight: 'bold', color: colors.textPrimary, textAlign: 'center' },
  amount: { fontSize: 30, fontWeight: '900', color: colors.textPrimary, marginTop: 10, textAlign: 'center' },
  muted: { fontSize: 14, lineHeight: 20, color: colors.textSecondary, textAlign: 'center' },
  small: { fontSize: 13, lineHeight: 19, color: colors.textSecondary },
  card: { backgroundColor: colors.glass, ...shadows.glass, borderRadius: 18, borderWidth: 1, borderColor: colors.glassBorder, padding: 16, gap: 12 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  key: { fontSize: 14, color: colors.textSecondary },
  value: { fontSize: 14, fontWeight: 'bold', color: colors.textPrimary, textAlign: 'right' },
  footer: { padding: 20 },
  button: { minHeight: 52, alignSelf: 'stretch', borderRadius: 16, backgroundColor: '#047857', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 16, textAlign: 'center' },
  quiet: { backgroundColor: 'transparent' },
  quietText: { color: colors.textSecondary },
  sheetArea: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: { backgroundColor: colors.bgPrimary, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, paddingBottom: 40, gap: 12, alignItems: 'center' },
});
