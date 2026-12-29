import { confirmAction } from '@/lib/confirm';
import { confirmIdentity } from '@/lib/identity';
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, ShieldAlert, Clock, Check, X, CreditCard } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { useP2PStore } from '@/stores/useP2PStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { useTokenPrice } from '@/hooks/useTokenPrice';
import { useThemeColors, shadows } from '@/theme';
import NrtAmount from '@/components/ui/NrtAmount';
import { onLive } from '@/lib/liveSync';

type PaymentDetails = { provider: string; account_name: string; account_number: string };

/** Everything after the amount follows the order's real status in the database. */
export default function P2PFlowScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ offerId?: string; orderId?: string }>();
  const colors = useThemeColors();
  const styles = createStyles(colors);

  const { user } = useAuthStore();
  const { showToast } = useToastStore();
  const { offers, paymentAccounts, fetchPaymentAccounts, acceptOrder, markOrderPaid } = useP2PStore();
  const NRT_LIVE_PRICE = useTokenPrice();

  const [orderId, setOrderId] = useState<string | null>(params.orderId || null);
  const [order, setOrder] = useState<any>(null);
  const [details, setDetails] = useState<PaymentDetails | null>(null);
  const [detailsChecked, setDetailsChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState('');
  const [paymentMethodId, setPaymentMethodId] = useState('');
  const [now, setNow] = useState(Date.now());

  const selectedOffer: any = offers.find((o: any) => o.id === params.offerId) || order?.p2p_offers;
  const isSelling = order ? order.seller_id === user?.id : selectedOffer?.type === 'buy';
  const currentPrice = selectedOffer?.price || selectedOffer?.price_per_nrt || NRT_LIVE_PRICE;
  const entered = parseFloat(amount || '0') || 0;
  const nrtValue = order ? Number(order.nrt_amount) : isSelling ? entered : entered / currentPrice;
  const usdValue = order ? Number(order.fiat_amount) : isSelling ? entered * currentPrice : entered;
  const otherSide = isSelling ? 'buyer' : 'seller';

  useEffect(() => { if (user?.id) fetchPaymentAccounts(user.id); }, [user?.id, fetchPaymentAccounts]);
  useEffect(() => { if (!paymentMethodId && paymentAccounts[0]) setPaymentMethodId(paymentAccounts[0].id); }, [paymentAccounts, paymentMethodId]);

  const loadOrder = useCallback(async () => {
    if (!orderId) return;
    const { data, error } = await supabase.from('p2p_orders').select('*, p2p_offers(*, users(display_name))').eq('id', orderId).single();
    if (error) showToast('Could not load this order', 'danger');
    else setOrder(data);
  }, [orderId, showToast]);

  const isOpen = !order || ['pending', 'accepted', 'paid', 'disputed'].includes(order.status);
  useEffect(() => {
    if (!orderId || !isOpen) return;
    loadOrder();
    const poll = setInterval(loadOrder, 15_000), off = onLive(['p2p_orders', 'p2p_disputes'], () => void loadOrder());
    return () => { clearInterval(poll); off(); };
  }, [orderId, isOpen, loadOrder]);

  const status: string | undefined = order?.status;
  useEffect(() => {
    if (!orderId || isSelling || status !== 'accepted') return;
    supabase.rpc('get_p2p_payment_details', { p_order_id: orderId }).then(({ data, error }) => {
      if (error) { showToast('Could not load the seller\'s account. Do not pay yet.', 'danger'); return; }
      setDetails(data as PaymentDetails | null);
      setDetailsChecked(true);
    });
  }, [orderId, isSelling, status, showToast]);

  useEffect(() => {
    if (!order) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [order]);
  const limit = status === 'pending' ? 600 : 900;
  const remaining = order ? Math.max(0, limit - Math.floor((now - new Date(order.updated_at).getTime()) / 1000)) : limit;
  const clock = `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`;

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      await loadOrder();
    } catch (e: any) {
      showToast(e.message || 'Something went wrong. Nothing was changed.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  const callRpc = (name: 'cancel_p2p_order' | 'release_p2p_escrow' | 'auto_dispute_p2p_order') => run(async () => {
    const { error } = await supabase.rpc(name, { p_order_id: orderId });
    if (error) throw error;
  });

  const askFirst = async (name: 'cancel_p2p_order' | 'release_p2p_escrow' | 'auto_dispute_p2p_order') => {
    const yes = await confirmAction(name === 'release_p2p_escrow'
      ? { title: 'Did the money arrive?', message: 'Open your bank app and check that the full amount is there. A picture from the buyer is not proof. After this the NRT belongs to the buyer and we cannot get it back.', confirmLabel: 'Release NRT', cancelLabel: 'Not yet', danger: true }
      : name === 'cancel_p2p_order' ? { title: 'Cancel this trade?', message: 'Do not cancel if you already paid.', confirmLabel: 'Cancel trade', cancelLabel: 'Keep it', danger: true }
      : { title: 'Open a dispute?', message: 'Our team decides who gets the NRT. It stays locked until then.', confirmLabel: 'Open dispute', danger: true });
    if (yes && (name !== 'release_p2p_escrow' || (await confirmIdentity('Release the NRT')))) callRpc(name);
  };

  const handleStartTrade = () => run(async () => {
    if (!selectedOffer || !user) throw new Error('Please sign in again');
    const { data, error } = await supabase.rpc('create_p2p_order', {
      p_offer_id: selectedOffer.id,
      p_buyer_id: isSelling ? selectedOffer.user_id : user.id,
      p_nrt_amount: nrtValue,
      p_fiat_amount: usdValue,
      p_payment_method: paymentAccounts.find(a => a.id === paymentMethodId)?.provider || 'Bank Transfer',
    });
    if (error) throw error;
    setOrderId(data as string);
  });

  const iAccept = !!order && order.p2p_offers?.user_id === user?.id;
  const canCancel = status === 'pending' || (status === 'accepted' && (!isSelling || remaining === 0));
  const canStart = entered > 0 && !busy && (!isSelling || !!paymentMethodId);

  const summary = (
    <View style={styles.detailsCard}>
      <View style={styles.detailRow}>
        <Text style={styles.detailLabel}>{isSelling ? 'You will receive' : 'Amount to pay'}</Text>
        <Text style={styles.detailValuePrimary}>${usdValue.toFixed(2)}</Text>
      </View>
      <View style={styles.detailRow}>
        <Text style={styles.detailLabel}>{isSelling ? 'You sell' : 'You will receive'}</Text>
        <NrtAmount value={nrtValue} style={styles.detailValue} />
      </View>
    </View>
  );
  const timer = (
    <View style={styles.timerBadgeLarge}>
      <Clock size={20} color={colors.accentText} />
      <Text style={styles.timerTextLarge}>{clock}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.backBtn}>
              <ChevronLeft size={24} color={colors.textPrimary} />
            </Pressable>
            <View>
              <Text style={styles.headerTitle}>P2P Trading</Text>
              <Text style={styles.headerSubtitle}>{orderId ? `Trade ID: ${orderId.slice(0, 8).toUpperCase()}` : selectedOffer?.userName}</Text>
            </View>
          </View>
          {canCancel && (
            <Pressable onPress={() => askFirst('cancel_p2p_order')} disabled={busy} style={styles.cancelBtn}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
          )}
        </View>

        <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 60 }} keyboardShouldPersistTaps="handled">

          {orderId && !order && <ActivityIndicator size="large" color={colors.accentText} style={{ marginTop: 60 }} />}
          {!orderId && !selectedOffer && <Text style={[styles.subtitle, { textAlign: 'center', marginTop: 60 }]}>This offer is no longer available.</Text>}

          {!orderId && selectedOffer && (
            <View style={styles.stepContainer}>
              <View style={styles.titleSection}>
                <Text style={styles.title}>{isSelling ? 'Enter Sell Amount' : 'Enter Buy Amount'}</Text>
                <Text style={styles.subtitle}>{isSelling ? `Amount in NRT to sell` : `Amount in USD to pay`}</Text>
              </View>

              <View style={styles.calcCard}>
                <View style={styles.calcRow}>
                  <Text style={styles.calcLabel}>{isSelling ? 'You sell (NRT)' : 'You pay (USD)'}</Text>
                  <View style={styles.inputWrapper}>
                    {!isSelling && <Text style={styles.currencySymbol}>$</Text>}
                    <TextInput
                      style={styles.amountInput}
                      value={amount}
                      onChangeText={setAmount}
                      placeholder="0.00"
                      keyboardType="numeric"
                      placeholderTextColor={colors.textTertiary}
                    />
                    {isSelling && <Text style={styles.currencySymbolRight}>NRT</Text>}
                  </View>
                </View>
                <View style={styles.calcRowBottom}>
                  <Text style={styles.calcLabel}>{isSelling ? 'You receive (USD)' : 'You receive (NRT)'}</Text>
                  {isSelling ? (
                    <Text style={styles.receiveValue}>${usdValue.toFixed(2)}</Text>
                  ) : (
                    <NrtAmount value={nrtValue} style={styles.receiveValue} />
                  )}
                  <Text style={styles.rateText}>Rate: 1 NRT = ${Number(currentPrice).toLocaleString(undefined, { maximumFractionDigits: 6 })}</Text>
                </View>
              </View>

              <View style={styles.presetsRow}>
                {(isSelling ? ['100', '500', '1000', '5000'] : ['10', '25', '50', '100']).map(q => (
                  <Pressable key={q} onPress={() => setAmount(q)} style={[styles.presetBtn, amount === q && styles.presetBtnActive]}>
                    <Text style={[styles.presetText, amount === q && styles.presetTextActive]}>{isSelling ? '' : '$'}{q}</Text>
                  </Pressable>
                ))}
              </View>

              {isSelling && (
                <View style={styles.paymentSection}>
                  <Text style={styles.sectionLabel}>Receiving Payment Method</Text>
                  {paymentAccounts.length === 0 && (
                    <Pressable onPress={() => router.push('/wallet/deposit/p2p/accounts')} style={styles.paymentCard}>
                      <Text style={styles.paymentProvider}>Add a payment account to continue</Text>
                    </Pressable>
                  )}
                  {paymentAccounts.map((acc: any) => (
                    <Pressable
                      key={acc.id}
                      onPress={() => setPaymentMethodId(acc.id)}
                      style={[styles.paymentCard, paymentMethodId === acc.id && styles.paymentCardActive]}
                    >
                      <View style={styles.paymentCardLeft}>
                        <CreditCard size={16} color={colors.textSecondary} />
                        <View style={{ marginLeft: 12 }}>
                          <Text style={styles.paymentProvider}>{acc.provider}</Text>
                          <Text style={styles.paymentAccount}>{acc.accountNumber}</Text>
                        </View>
                      </View>
                      {paymentMethodId === acc.id && <Check size={16} color={colors.accentText} />}
                    </Pressable>
                  ))}
                </View>
              )}

              <Pressable style={[styles.actionBtn, !canStart && styles.actionBtnDisabled]} disabled={!canStart} onPress={handleStartTrade}>
                <Text style={styles.actionBtnText}>{busy ? 'Please wait...' : `${isSelling ? 'Sell NRT' : 'Buy NRT'} · 0 Fee`}</Text>
              </Pressable>
            </View>
          )}

          {status === 'pending' && !iAccept && (
            <View style={styles.centeredContainer}>
              <ActivityIndicator size="large" color={colors.accentText} style={{ marginBottom: 24 }} />
              <Text style={styles.title}>Waiting for the {otherSide}</Text>
              <Text style={[styles.subtitle, { textAlign: 'center' }]}>
                {remaining > 0 ? 'They have been asked to accept your order.' : 'They have not answered. You can cancel this order.'}
              </Text>
              <View style={styles.timerBadge}>
                <Clock size={16} color={colors.accentText} />
                <Text style={styles.timerText}>{clock}</Text>
              </View>
            </View>
          )}

          {status === 'pending' && iAccept && (
            <View style={styles.stepContainer}>
              <View style={styles.titleSection}>
                <Text style={styles.title}>New Order</Text>
                <Text style={styles.subtitle}>Review it, then accept or decline.</Text>
              </View>
              {summary}
              <Pressable style={styles.actionBtn} disabled={busy} onPress={() => run(() => acceptOrder(orderId!))}>
                <Text style={styles.actionBtnText}>Accept Order</Text>
              </Pressable>
              <Pressable style={[styles.cancelBtn, { marginTop: 12, paddingVertical: 14, alignItems: 'center' }]} disabled={busy} onPress={() => askFirst('cancel_p2p_order')}>
                <Text style={styles.cancelBtnText}>Decline</Text>
              </Pressable>
            </View>
          )}

          {status === 'accepted' && !isSelling && (
            <View style={styles.stepContainer}>
              <View style={styles.titleSection}>
                <Text style={styles.title}>Pay the Seller</Text>
                <Text style={styles.subtitle}>Complete payment before the timer expires</Text>
              </View>
              {timer}
              {summary}
              <View style={styles.bankCard}>
                <Text style={styles.bankLabel}>Seller's account</Text>
                {details ? (
                  <>
                    <Text style={styles.bankName}>{details.provider}</Text>
                    <Text style={styles.bankAccountName}>{details.account_name}</Text>
                    <Text style={styles.bankAccountNumber} selectable>{details.account_number}</Text>
                  </>
                ) : (
                  <Text style={styles.bankAccountName}>
                    {detailsChecked ? 'This seller has not added a payment account. Do not pay. Cancel this trade.' : 'Loading account details...'}
                  </Text>
                )}
              </View>
              <View style={styles.warningBox}>
                <ShieldAlert size={16} color="#f59e0b" />
                <Text style={styles.warningText}>Only pay the account shown above. Never pay an account sent to you in a chat.</Text>
              </View>
              <Pressable
                style={[styles.actionBtn, (!details || busy || remaining === 0) && styles.actionBtnDisabled]}
                disabled={!details || busy || remaining === 0}
                onPress={() => run(() => markOrderPaid(orderId!))}
              >
                <Text style={styles.actionBtnText}>{remaining === 0 ? 'Time is up. Do not pay.' : 'I Have Paid, Notify Seller'}</Text>
              </Pressable>
            </View>
          )}

          {status === 'accepted' && isSelling && (
            <View style={styles.centeredContainer}>
              <ActivityIndicator size="large" color="#f59e0b" style={{ marginBottom: 24 }} />
              <Text style={styles.title}>Waiting for Payment</Text>
              <Text style={[styles.subtitle, { textAlign: 'center', marginTop: 8 }]}>
                {remaining > 0 ? 'The buyer has been asked to pay you.' : 'The buyer did not pay in time. Cancel to get your NRT back.'}
              </Text>
              {timer}
            </View>
          )}

          {status === 'paid' && (
            <View style={styles.stepContainer}>
              <View style={styles.titleSection}>
                <Text style={styles.title}>{isSelling ? 'Confirm Payment' : 'Waiting for Release'}</Text>
                <Text style={styles.subtitle}>
                  {isSelling
                    ? 'The buyer says they have paid. Check your bank app. Release only when the money has arrived.'
                    : 'The seller releases the NRT once they see your payment in their account.'}
                </Text>
              </View>
              {timer}
              {summary}
              {isSelling && (
                <Pressable style={[styles.actionBtn, busy && styles.actionBtnDisabled]} disabled={busy} onPress={() => askFirst('release_p2p_escrow')}>
                  <Text style={styles.actionBtnText}>Money Received, Release NRT</Text>
                </Pressable>
              )}
              {remaining === 0 && (
                <Pressable style={[styles.cancelBtn, { marginTop: 12, paddingVertical: 14, alignItems: 'center' }]} disabled={busy} onPress={() => askFirst('auto_dispute_p2p_order')}>
                  <Text style={styles.cancelBtnText}>There is a problem, open a dispute</Text>
                </Pressable>
              )}
            </View>
          )}

          {status === 'disputed' && (
            <View style={styles.centeredContainer}>
              <ShieldAlert size={48} color="#f59e0b" style={{ marginBottom: 24 }} />
              <Text style={styles.title}>Under Review</Text>
              <Text style={[styles.subtitle, { textAlign: 'center', marginTop: 8 }]}>An admin is looking at this trade. The NRT stays locked until they decide.</Text>
            </View>
          )}

          {status === 'completed' && (
            <View style={styles.centeredContainer}>
              <View style={styles.successCircle}>
                <Check size={40} color="#10b981" />
              </View>
              <Text style={styles.title}>Trade Successful!</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }}>
                <NrtAmount value={nrtValue} style={{ fontWeight: 'bold', color: colors.textPrimary, fontSize: 14 }} />
                <Text style={styles.subtitle}>{isSelling ? ' was released to the buyer.' : ' has been added to your balance.'}</Text>
              </View>
              <Pressable style={[styles.actionBtn, { marginTop: 40, width: '100%' }]} onPress={() => router.replace('/wallet')}>
                <Text style={styles.actionBtnText}>Return to Wallet</Text>
              </Pressable>
            </View>
          )}

          {status === 'cancelled' && (
            <View style={styles.centeredContainer}>
              <View style={styles.errorCircle}>
                <X size={40} color="#ef4444" />
              </View>
              <Text style={styles.title}>Trade Cancelled</Text>
              <Text style={[styles.subtitle, { textAlign: 'center', marginTop: 8 }]}>
                This order was cancelled. Any locked NRT went back to the seller.
              </Text>
              <Pressable style={[styles.actionBtn, { marginTop: 40, width: '100%' }]} onPress={() => router.replace('/wallet/deposit/p2p')}>
                <Text style={styles.actionBtnText}>Return to Market</Text>
              </Pressable>
            </View>
          )}

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bgPrimary },
  
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 20 },
  headerLeft: { flexDirection: 'row', alignItems: 'center' },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bgSecondary, alignItems: 'center', justifyContent: 'center', marginRight: 16 },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: colors.textPrimary },
  headerSubtitle: { fontSize: 12, color: colors.textSecondary },
  cancelBtn: { paddingHorizontal: 12, paddingVertical: 6, backgroundColor: 'rgba(239, 68, 68, 0.1)', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.2)' },
  cancelBtnText: { fontSize: 12, fontWeight: 'bold', color: colors.error },

  container: { flex: 1, paddingHorizontal: 16 },
  stepContainer: { flex: 1 },
  centeredContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60, paddingHorizontal: 20 },

  titleSection: { marginBottom: 24 },
  title: { fontSize: 24, letterSpacing: -0.6, fontWeight: 'bold', color: colors.textPrimary },
  subtitle: { fontSize: 14, color: colors.textSecondary, marginTop: 4 },

  calcCard: { backgroundColor: colors.glass, ...shadows.glass, borderRadius: 20, padding: 20, marginBottom: 20, borderWidth: 1, borderColor: colors.glassBorder },
  calcRow: { borderBottomWidth: 1, borderBottomColor: colors.glassBorder, paddingBottom: 16, marginBottom: 16 },
  calcLabel: { fontSize: 12, fontWeight: 'bold', color: colors.textSecondary, marginBottom: 8 },
  inputWrapper: { flexDirection: 'row', alignItems: 'center' },
  currencySymbol: { fontSize: 24, fontWeight: 'bold', color: colors.textTertiary, marginRight: 8 },
  amountInput: { flex: 1, fontSize: 32, fontWeight: '900', color: colors.textPrimary, padding: 0 },
  currencySymbolRight: { fontSize: 16, fontWeight: 'bold', color: colors.textTertiary, marginLeft: 8, marginTop: 8 },
  
  calcRowBottom: {},
  receiveValue: { fontSize: 24, fontWeight: '900', color: colors.accentText },
  rateText: { fontSize: 11, color: colors.textSecondary, marginTop: 4 },

  presetsRow: { flexDirection: 'row', gap: 8, marginBottom: 24 },
  presetBtn: { flex: 1, paddingVertical: 12, backgroundColor: colors.bgSecondary, borderRadius: 20, alignItems: 'center', borderWidth: 1, borderColor: colors.glassBorder },
  presetBtnActive: { backgroundColor: 'rgba(16, 185, 129, 0.1)', borderColor: colors.accentPrimary },
  presetText: { fontSize: 13, fontWeight: 'bold', color: colors.textSecondary },
  presetTextActive: { color: colors.accentText },

  paymentSection: { marginBottom: 24 },
  sectionLabel: { fontSize: 12, fontWeight: 'bold', color: colors.textSecondary, marginBottom: 12 },
  paymentCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, backgroundColor: colors.glass, ...shadows.glass, borderRadius: 16, marginBottom: 8, borderWidth: 1, borderColor: colors.glassBorder },
  paymentCardActive: { borderColor: colors.accentPrimary, backgroundColor: 'rgba(16, 185, 129, 0.05)' },
  paymentCardLeft: { flexDirection: 'row', alignItems: 'center' },
  paymentProvider: { fontSize: 14, fontWeight: 'bold', color: colors.textPrimary },
  paymentAccount: { fontSize: 11, color: colors.textSecondary },

  actionBtn: { width: '100%', paddingVertical: 18, borderRadius: 16, backgroundColor: colors.accentFill, alignItems: 'center', shadowColor: colors.accentPrimary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 6 },
  actionBtnDisabled: { backgroundColor: colors.textTertiary, shadowOpacity: 0 },
  actionBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },

  timerBadge: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 24, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: 'rgba(16, 185, 129, 0.1)', borderRadius: 20, borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.3)' },
  timerText: { fontSize: 14, fontWeight: 'bold', color: colors.accentText, fontFamily: 'monospace' },
  
  timerBadgeLarge: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginBottom: 24, paddingVertical: 16, backgroundColor: 'rgba(16, 185, 129, 0.1)', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.3)' },
  timerTextLarge: { fontSize: 24, fontWeight: 'bold', color: colors.accentText, fontFamily: 'monospace' },

  detailsCard: { backgroundColor: colors.glass, ...shadows.glass, borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: colors.glassBorder },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  detailLabel: { fontSize: 13, color: colors.textSecondary },
  detailValuePrimary: { fontSize: 16, fontWeight: 'bold', color: colors.accentText },
  detailValue: { fontSize: 13, fontWeight: 'bold', color: colors.textPrimary },

  bankCard: { backgroundColor: colors.bgSecondary, borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: colors.glassBorder, borderStyle: 'dashed' },
  bankLabel: { fontSize: 11, fontWeight: 'bold', color: colors.textSecondary, marginBottom: 8, textTransform: 'uppercase' },
  bankName: { fontSize: 14, fontWeight: 'bold', color: colors.textPrimary, marginBottom: 2 },
  bankAccountName: { fontSize: 13, color: colors.textPrimary, marginBottom: 4 },
  bankAccountNumber: { fontSize: 18, fontFamily: 'monospace', fontWeight: 'bold', color: colors.accentText, letterSpacing: 2 },

  warningBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(245, 158, 11, 0.1)', padding: 16, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(245, 158, 11, 0.2)', marginBottom: 24, gap: 12 },
  warningText: { flex: 1, fontSize: 12, color: colors.textSecondary, lineHeight: 18 },

  successCircle: { width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(16, 185, 129, 0.1)', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  errorCircle: { width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(239, 68, 68, 0.1)', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
});
