import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Image, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowLeft, CreditCard, Store } from 'lucide-react-native';
import { subscriptionState, useSubscriptions, type Subscription } from '@/hooks/useSubscriptions';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { confirmAction } from '@/lib/confirm';
import { useThemeColors, shadows } from '@/theme';
import { Button } from '@/components/ui/Kit';

const nrt = (n: number) => `${n.toLocaleString(undefined, { maximumFractionDigits: 8 })} NRT`;
const day = (d: string) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

export default function ManageSubscriptionsScreen() {
  const colors = useThemeColors();
  const styles = createStyles(colors);
  const router = useRouter();
  const role = useAuthStore((s) => s.active_role) as string;
  const sells = ['sp', 'isp', 'store'].includes(role);
  const [view, setView] = useState<'mine' | 'customers'>(sells ? 'customers' : 'mine');
  const { subscriptions, loading, error, refresh, cancel, resume } = useSubscriptions(view);
  const { showToast } = useToastStore();
  const [busy, setBusy] = useState('');
  const [pulling, setPulling] = useState(false);

  const running = useMemo(() => subscriptions.filter((s) => s.auto_renew && s.status !== 'cancelled'), [subscriptions]);
  const monthly = running.reduce((n, s) => n + s.amount_nrt * (s.billing_interval === 'week' ? 52 / 12 : s.billing_interval === 'year' ? 1 / 12 : 1), 0);
  const tone = { good: colors.accentSecondary, warn: colors.warning, off: colors.textSecondary };

  const run = async (s: Subscription, stop: boolean) => {
    const pays = !stop && new Date(s.next_renewal_at).getTime() <= Date.now();
    const yes = await confirmAction(stop
      ? { title: `Cancel ${s.merchant_name}?`, message: `You won't be charged again. What you paid for stays yours until ${day(s.next_renewal_at)}.`, confirmLabel: 'Cancel it', cancelLabel: 'Keep it', danger: true }
      : { title: `Resume ${s.merchant_name}?`, message: pays ? 'You pay for a new period now, and then automatically.' : 'You pay nothing now. It renews automatically again.',
          details: [['Price', `${nrt(s.amount_nrt)} every ${s.billing_interval}`], ['First payment', pays ? 'Now' : day(s.next_renewal_at)]], confirmLabel: pays ? 'Pay and resume' : 'Resume' });
    if (!yes) return;
    setBusy(s.id);
    try {
      const result = await (stop ? cancel : resume)(s.id);
      showToast(stop ? 'Cancelled. You will not be charged again.' : result === 'paid' ? 'Paid. Your subscription is active.' : 'Your subscription renews again.', 'success');
    } catch (e: any) { showToast(e.message || 'That did not work. Try again.', 'danger'); }
    finally { setBusy(''); }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" style={styles.back}><ArrowLeft size={22} color={colors.textPrimary} /></Pressable>
        <Text style={styles.title} accessibilityRole="header">Subscriptions</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body} refreshControl={<RefreshControl refreshing={pulling} tintColor={colors.accentPrimary} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}>
        {sells && (
          <View style={styles.tabs} accessibilityRole="tablist">
            {([['customers', 'My customers'], ['mine', 'What I pay for']] as const).map(([key, label]) => (
              <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: view === key }} onPress={() => setView(key)} style={[styles.tab, view === key && styles.tabOn]}>
                <Text style={[styles.tabText, view === key && { color: colors.textPrimary }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {!loading && !error && subscriptions.length > 0 && (
          <View style={styles.summary}>
            <View style={styles.box}><Text style={styles.muted}>{view === 'mine' ? 'Renewing' : 'Paying customers'}</Text><Text style={styles.number}>{running.length}</Text></View>
            <View style={styles.box}><Text style={styles.muted}>{view === 'mine' ? 'Per month, about' : 'Income per month, about'}</Text><Text style={styles.number}>{nrt(monthly)}</Text></View>
          </View>
        )}
        {loading ? <ActivityIndicator size="large" color={colors.accentText} style={{ marginTop: 48 }} />
          : error || subscriptions.length === 0 ? (
            <View style={styles.empty}>
              <CreditCard size={32} color={colors.textSecondary} />
              <Text style={styles.name}>{error ? 'Something went wrong' : view === 'mine' ? 'No subscriptions' : 'No subscribers yet'}</Text>
              <Text style={[styles.muted, { textAlign: 'center' }]}>{error || (view === 'mine' ? 'When you subscribe to a service with NRT, you can see the next payment here and cancel at any time.' : 'Create a checkout with is_subscription to let customers pay every week, month or year.')}</Text>
              {error ? <Pressable accessibilityRole="button" onPress={refresh} style={[styles.button, { paddingHorizontal: 24 }]}><Text style={styles.buttonText}>Try again</Text></Pressable> : null}
            </View>
          ) : subscriptions.map((s) => {
            const state = subscriptionState(s);
            const renews = s.auto_renew && s.status !== 'cancelled';
            return (
              <View key={s.id} style={styles.card}>
                <View style={styles.row}>
                  {s.merchant_logo ? <Image source={{ uri: s.merchant_logo }} style={styles.logo} /> : <View style={[styles.logo, styles.logoEmpty]}><Store size={22} color={colors.accentText} /></View>}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name} numberOfLines={1}>{s.merchant_name}</Text>
                    <Text style={styles.muted} numberOfLines={1}>{view === 'mine' ? s.description || s.category : `Customer ${s.user_id.slice(-6).toUpperCase()}`}</Text>
                  </View>
                  <Text style={[styles.state, { color: tone[state.tone] }]}>{state.label}</Text>
                </View>
                <View style={[styles.row, { justifyContent: 'space-between' }]}>
                  <Text style={styles.muted}>{state.date}</Text>
                  <Text style={styles.price}>{nrt(s.amount_nrt)} / {s.billing_interval}</Text>
                </View>
                {view === 'mine' && (
                  <View style={styles.row}>
                    <Button kind="secondary" onPress={() => router.push({ pathname: '/transactions', params: { merchant: s.merchant_id } } as any)} style={{ flex: 1 }}>Payments</Button>
                    {renews ? <Pressable accessibilityRole="button" disabled={busy === s.id} style={[styles.button, styles.quiet]} onPress={() => run(s, true)}><Text style={[styles.quietText, { color: colors.error }]}>Cancel</Text></Pressable>
                      : s.session_id ? <Pressable accessibilityRole="button" disabled={busy === s.id} style={styles.button} onPress={() => run(s, false)}><Text style={styles.buttonText}>Resume</Text></Pressable> : null}
                  </View>
                )}
              </View>
            );
          })}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPrimary },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  back: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.bgSecondary, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: 'bold', color: colors.textPrimary },
  body: { padding: 16, paddingBottom: 48, gap: 14 },
  tabs: { flexDirection: 'row', backgroundColor: colors.bgSecondary, borderRadius: 14, padding: 4 },
  tab: { flex: 1, minHeight: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.bgPrimary },
  tabText: { fontSize: 14, fontWeight: 'bold', color: colors.textSecondary },
  summary: { flexDirection: 'row', gap: 12 },
  box: { flex: 1, backgroundColor: colors.glass, ...shadows.glass, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.glassBorder },
  number: { fontSize: 18, fontWeight: '900', color: colors.textPrimary, marginTop: 4 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 48, paddingHorizontal: 20 },
  card: { backgroundColor: colors.glass, ...shadows.glass, borderRadius: 20, padding: 16, gap: 14, borderWidth: 1, borderColor: colors.glassBorder },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 46, height: 46, borderRadius: 14 },
  logoEmpty: { backgroundColor: colors.bgSecondary, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 16, fontWeight: 'bold', color: colors.textPrimary },
  muted: { fontSize: 13, lineHeight: 19, color: colors.textSecondary },
  state: { fontSize: 13, fontWeight: 'bold' },
  price: { fontSize: 14, fontWeight: 'bold', color: colors.textPrimary },
  button: { flex: 1, minHeight: 46, borderRadius: 14, backgroundColor: '#047857', alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  quiet: { backgroundColor: colors.bgSecondary },
  quietText: { color: colors.textPrimary, fontWeight: 'bold', fontSize: 14 },
});
