import { ModalFrame } from '@/components/ui/Modal';
import { pressOnKey } from '@/lib/pressOnKey';
import { confirmAction } from '@/lib/confirm';
import { confirmIdentity } from '@/lib/identity';
import { readableId } from '@/lib/readableId';
import { useState, useEffect, useRef } from 'react'; 
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { ChevronLeft, X, CheckCircle2, AlertTriangle, MessageCircle,
  Upload, Camera, Flag, Clock, Loader2, Check,
  ArrowRight, ShieldAlert, CreditCard, Plus
} from 'lucide-react';
import { useDisputes } from '@/hooks/useDisputes';
import { useTokenPrice } from '@/hooks/useTokenPrice';
import { useToastStore } from '@/stores/useToastStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useP2PStore } from '@/stores/useP2PStore';
import { useSystemStore } from '@/stores/useSystemStore';
import { useWalletStore } from '@/stores/useWalletStore';
import { getRoleKycStatus, isKycVerified } from '@/lib/kycUtils';
import { supabase } from '@/lib/supabase';
import { usePageTitle } from '@/hooks/usePageTitle';
import NrtLogo from '@/components/ui/NrtLogo';
import { onLive } from '@/lib/liveSync';
import { Loaded } from '@/components/ServerNotice';
import P2PIdentity from '@/components/P2PIdentity';
import PercentPick from '@/components/ui/PercentPick';
import { Button } from '@/components/ui/Button';
import { Field, Select, Textarea } from '@/components/ui/Field';

type P2PStep =
  | 'onboarding'
  | 'choose-asset'
  | 'enter-amount'
  | 'waiting-acceptance'
  | 'declined'
  | 'review-order'
  | 'pay-seller'
  | 'upload-proof'
  | 'waiting-payment'
  | 'awaiting-release'
  | 'disputed'
  | 'success'
  | 'cancelled';

// Removed hardcoded NRT_PRICE_USD
const LOCAL_CURRENCY = 'USD';

function useCountdown(seconds: number, active: boolean, startTime?: string | null) {
  const [remaining, setRemaining] = useState(seconds);
  useEffect(() => {
    if (!active) { setRemaining(seconds); return; }
    
    // Set initial remaining based on elapsed time if startTime is provided
    if (startTime) {
      const elapsed = Math.floor((Date.now() - new Date(startTime).getTime()) / 1000);
      setRemaining(Math.max(0, seconds - elapsed));
    }

    const t = setInterval(() => {
      setRemaining(r => {
        if (startTime) {
          const elapsed = Math.floor((Date.now() - new Date(startTime).getTime()) / 1000);
          return Math.max(0, seconds - elapsed);
        }
        return Math.max(0, r - 1);
      });
    }, 1000);
    return () => clearInterval(t);
  }, [active, seconds, startTime]);
  const mins = String(Math.floor(remaining / 60)).padStart(2, '0');
  const secs = String(remaining % 60).padStart(2, '0');
  return { mins, secs, remaining };
}

export default function P2PFlow() {
  usePageTitle('P2P Trade');
  const navigate = useNavigate();
  const location = useLocation();
  const { user, profile } = useAuthStore();
  const { fetchBalance, balanceNRT } = useWalletStore();
  const balance = Number(balanceNRT) || 0;

  const { showToast } = useToastStore();
  const { paymentAccounts } = useP2PStore();
  const { settings: systemSettings } = useSystemStore();

  const { orderId: urlOrderId } = useParams<{ orderId: string }>();
  // Approval is stored per account type; any approved type proves who the seller is.
  const isVerified = (['user', 'sp', 'isp', 'store'] as const).some(r => isKycVerified(profile, r));
  const identityPending = (['user', 'sp', 'isp', 'store'] as const).some(r => getRoleKycStatus(profile, r) === 'pending');
  const [loadedOffer, setLoadedOffer] = useState<any>(null);
  const [isLoadingOrder, setIsLoadingOrder] = useState(!!urlOrderId);
  const [orderUpdatedAt, setOrderUpdatedAt] = useState<string | null>(null);
  const [loadedFiat, setLoadedFiat] = useState<number | null>(null);
  const [loadedNrt, setLoadedNrt] = useState<number | null>(null);
  const [loadedPaymentMethod, setLoadedPaymentMethod] = useState<string | null>(null);
  const [orderStatus, setOrderStatus] = useState<string | null>(null);

  const selectedOffer = location.state?.offer || loadedOffer;
  const isSelling = selectedOffer?.type === 'buy'; 

  const [step, setStep] = useState<P2PStep>(selectedOffer ? 'enter-amount' : 'onboarding');
  const [currentOrderId, setCurrentOrderId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  // Selling: the account the buyer pays into. Buying: one of the methods in the offer.
  const [pickedAccount, setPaymentMethodId] = useState('');
  const paymentMethodId = pickedAccount || paymentAccounts[0]?.id || '';
  const offerMethods: string[] = selectedOffer?.paymentMethods || selectedOffer?.payment_methods || [];
  const [pickedMethod, setPickedMethod] = useState('');
  const payWith = pickedMethod || (offerMethods.length === 1 ? offerMethods[0] : '');

  // Load existing order if accessed from notification link
  const userId = user?.id;
  useEffect(() => {
    if (urlOrderId && userId) {
      const loadOrder = async () => {
        const { data: order } = await supabase
          .from('p2p_orders')
          .select('*, p2p_offers(*, users(display_name))')
          .eq('id', urlOrderId)
          .single();
          
        if (order) {
           setCurrentOrderId(order.id);
           const { data: partners } = await supabase.rpc('get_p2p_partner_names', { p_order_id: order.id });
           setLoadedNrt(order.nrt_amount);
           setLoadedFiat(order.fiat_amount);
           setLoadedPaymentMethod(order.payment_method);
           setOrderUpdatedAt(order.stage_at || order.updated_at);
           setOrderStatus(order.status);
           
           const amISelling = userId === order.seller_id;
           setAmount(amISelling ? order.nrt_amount.toString() : order.fiat_amount.toString());
           
           setLoadedOffer({
              ...order.p2p_offers,
              type: amISelling ? 'buy' : 'sell', 
              userName: partners?.[0]?.partner_name || 'Trader',
              userId: amISelling ? order.buyer_id : order.seller_id,
              price: order.fiat_amount / order.nrt_amount
           });
           
           if (order.status === 'completed') setStep('success');
           else if (order.status === 'disputed') setStep('disputed');
           else if (order.status === 'cancelled') setStep('cancelled');
           // Only the person who posted the offer can accept; the other side waits.
           else if (order.status === 'pending') setStep(order.p2p_offers?.user_id === userId ? 'review-order' : 'waiting-acceptance');
           else if (amISelling && (order.status === 'accepted' || order.status === 'paid')) setStep('waiting-payment');
           else if (!amISelling && (order.status === 'accepted')) setStep('pay-seller');
           else if (!amISelling && (order.status === 'paid')) setStep('awaiting-release');
           else setStep('pay-seller');
        } else {
           showToast('Order not found', 'error');
           navigate('/wallet');
        }
        setIsLoadingOrder(false);
      };
      loadOrder();
    }
  }, [urlOrderId, userId, navigate, showToast]);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('other');
  const [reportDescription, setReportDescription] = useState('');
  const [rating, setRating] = useState(0);
  const [reviewComment, setReviewComment] = useState('');
  const [canRate, setCanRate] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  // Derive trade ID from the real DB order ID so both parties see the same one
  const tradeId = readableId('TRD', currentOrderId);

  // Fetch seller's payment account if buying
  const [sellerAccount, setSellerAccount] = useState<any>(null);
  const [accountChecked, setAccountChecked] = useState(false);
  useEffect(() => {
    if (isSelling || !currentOrderId || step !== 'pay-seller') return;
    supabase.rpc('get_p2p_payment_details', { p_order_id: currentOrderId }).then(({ data, error }) => {
      if (error) showToast('Could not load the seller\'s account. Do not pay yet.', 'error');
      setSellerAccount(data || null);
      setAccountChecked(!error);
    });
  }, [isSelling, currentOrderId, step, showToast]);

  const fetchedPrice = useTokenPrice();
  const currentPrice = selectedOffer?.price || fetchedPrice;

  // If selling, 'amount' is NRT. If buying, 'amount' is USD.
  const nrtValue = isSelling ? parseFloat(amount || '0') : parseFloat(amount || '0') / currentPrice;
  const usdValue = isSelling ? parseFloat(amount || '0') * currentPrice : parseFloat(amount || '0');
  const nrtAmountDisplay = Number(Number(loadedNrt || nrtValue || 0).toFixed(6));
  const usdAmountDisplay = Number(Number(loadedFiat || usdValue || 0).toFixed(2));

  // What this offer allows, in the unit the person types: NRT when selling, dollars when buying
  const most = Math.min(Number(selectedOffer?.maxAmount) || Infinity, Number(selectedOffer?.available ?? Infinity));
  const least = Math.min(Number(selectedOffer?.minAmount) || 0, most);
  const highest = isSelling ? most : Math.floor(most * currentPrice * 100 + 1e-6) / 100;
  const lowest = isSelling ? least : Math.max(0.01, Math.ceil(least * currentPrice * 100 - 1e-6) / 100);
  const typed = parseFloat(amount || '0') || 0;
  const notEnough = isSelling && typed > balance;
  const amountFits = typed >= lowest && typed <= highest && !notEnough;

  const { mins, secs, remaining } = useCountdown(15 * 60, step === 'pay-seller', orderUpdatedAt);
  const { mins: releaseMins, secs: releaseSecs, remaining: releaseRemaining } = useCountdown(15 * 60, step === 'awaiting-release' || step === 'waiting-payment', orderUpdatedAt);
  const { mins: acceptMins, secs: acceptSecs, remaining: acceptRemaining } = useCountdown(10 * 60, step === 'waiting-acceptance', orderUpdatedAt);

  const { acceptOrder, declineOrder, markOrderPaid } = useP2PStore();

  const playNotification = () => {
    if (systemSettings.soundEnabled) {
      console.log('🔊 Sound Notification triggered');
    }
    if (systemSettings.vibrationEnabled && 'vibrate' in navigator) {
      navigator.vibrate([100, 50, 100]);
      console.log('📳 Vibration Notification triggered');
    }
  };

  // Handle status changes from either realtime or polling
  const handleOrderStatusChange = (newStatus: string, updatedAt?: string) => {
    if (updatedAt) setOrderUpdatedAt(updatedAt);
    setOrderStatus(newStatus);

    if (newStatus === 'accepted' && step === 'waiting-acceptance') {
      playNotification();
      setStep(isSelling ? 'waiting-payment' : 'pay-seller');
    } else if (newStatus === 'cancelled' && step !== 'cancelled') {
      setStep('cancelled');
    } else if (newStatus === 'paid' && isSelling && step !== 'waiting-payment') {
      playNotification();
      setStep('waiting-payment');
    } else if (newStatus === 'completed' && step !== 'success') {
      playNotification();
      setStep('success');
    } else if (newStatus === 'disputed') {
      setStep('disputed');
    }
  };

  // Asks again as soon as the order changes, and every 15 seconds in case a live message is lost
  useEffect(() => {
    if (!currentOrderId) return;
    const waitingSteps: P2PStep[] = ['waiting-acceptance', 'review-order', 'pay-seller', 'upload-proof', 'waiting-payment', 'awaiting-release', 'disputed'];
    if (!waitingSteps.includes(step)) return;

    const read = async () => {
      const { data } = await supabase
        .from('p2p_orders')
        .select('status, stage_at')
        .eq('id', currentOrderId)
        .single();
      if (data) handleOrderStatusChange(data.status, data.stage_at);
    };
    const poll = setInterval(read, 15_000), off = onLive(['p2p_orders'], () => void read());
    return () => { clearInterval(poll); off(); };
  }, [currentOrderId, step, isSelling]);

  const [isStarting, setIsStarting] = useState(false);
  const handleStartTrade = async () => {
    if (!selectedOffer || !user || isStarting) return;
    setIsStarting(true);
    try {
      const { data: orderId, error } = await supabase.rpc('create_p2p_order', {
        p_offer_id: selectedOffer.id,
        p_buyer_id: isSelling ? selectedOffer.userId : user.id,
        p_nrt_amount: nrtValue,
        p_fiat_amount: usdValue,
        p_payment_method: isSelling ? paymentAccounts.find(a => a.id === paymentMethodId)?.provider || '' : payWith,
        p_account_id: isSelling ? paymentMethodId || null : null,
      });
      if (error) throw error;
      // The order has its own address, so a reload or a second device shows the same trade.
      navigate(`/wallet/deposit/p2p/orders/${orderId}`, { replace: true });
    } catch (err: any) {
      showToast(err.message || 'Failed to start trade', 'error');
    } finally {
      setIsStarting(false);
    }
  };

  const handleAcceptOrder = async () => {
    if (!currentOrderId) return;
    try {
      await acceptOrder(currentOrderId);
      setOrderStatus('accepted');
      setOrderUpdatedAt(new Date().toISOString());
      setStep(isSelling ? 'waiting-payment' : 'pay-seller');
    } catch (err: any) {
      showToast(err.message || 'Failed to accept order', 'error');
    }
  };

  const handleDeclineOrder = async () => {
    if (!currentOrderId) return;
    if (!(await confirmAction({ title: 'Decline this trade?', message: 'The other person is told and the trade is closed.', confirmLabel: 'Decline', danger: true }))) return;
    try {
      await declineOrder(currentOrderId);
      setStep('cancelled');
    } catch (err: any) {
      showToast(err.message || 'Failed to decline order', 'error');
    }
  };

  const handleCancelOrder = async () => {
    if (!currentOrderId) return;
    try {
      const { error } = await supabase.rpc('cancel_p2p_order', { p_order_id: currentOrderId });
      if (error) throw error;
      setStep('cancelled');
    } catch (err: any) {
      showToast(err.message || 'Failed to cancel order', 'error');
    }
  };

  const [isSendingProof, setIsSendingProof] = useState(false);
  const openProof = async () => {
    const { data: order } = await supabase.from('p2p_orders').select('proof_url').eq('id', currentOrderId!).single();
    if (!order?.proof_url) { showToast('The buyer did not attach proof', 'warning'); return; }
    const { data, error } = await supabase.storage.from('p2p-proofs').createSignedUrl(order.proof_url, 600);
    if (error || !data) { showToast('Could not open the proof', 'error'); return; }
    window.open(data.signedUrl, '_blank', 'noopener');
  };

  const handleReleaseEscrow = async () => {
    if (!currentOrderId || !user) return;
    if (!(await confirmAction({ title: 'Did the money arrive?', message: 'Open your bank app and check that the full amount is there. A picture from the buyer is not proof. After this the NRT belongs to the buyer and we cannot get it back.', confirmLabel: 'Yes, release the NRT', cancelLabel: 'Not yet', danger: true }))) return;
    if (!(await confirmIdentity('Release the NRT'))) return;
    
    try {
      const { error } = await supabase.rpc('release_p2p_escrow', {
        p_order_id: currentOrderId
      });

      if (error) throw error;

      await fetchBalance(user.id);
      setStep('success');
    } catch (err: any) {
      showToast(err.message || 'Failed to release escrow', 'error');
    }
  };

  // The server closes late orders every minute. This page only shows the clock and follows the status.
  const alreadyRated = useRef(false);
  useEffect(() => {
    if (step !== 'success') return;
    playNotification();
    if (user) fetchBalance(user.id);
    if (!currentOrderId || !user) return;
    supabase.from('p2p_reviews').select('id').eq('order_id', currentOrderId).eq('reviewer_id', user.id).then(({ data, error }) => {
      if (!error && !alreadyRated.current) setCanRate(data.length === 0);
    });
  }, [step, currentOrderId]);

  const steps: P2PStep[] = ['onboarding', 'choose-asset', 'enter-amount', 'waiting-acceptance', 'pay-seller', 'upload-proof', 'awaiting-release', 'success'];
  const stepIdx = steps.indexOf(step);
  const progressPct = step === 'success' ? 100 : Math.max(0, (stepIdx / (steps.length - 1)) * 100);

  const canCancel = ['waiting-acceptance', 'pay-seller', 'upload-proof'].includes(step);

  const handleBack = () => {
    if (step === 'onboarding') { navigate(-1); return; }
    if (step === 'choose-asset') { setStep('onboarding'); return; }
    if (step === 'enter-amount') { setStep('choose-asset'); return; }
    navigate(-1);
  };

  const submitReview = async () => {
    if (rating === 0) {
      showToast('Please select a rating', 'warning');
      return;
    }
    setIsSubmittingReview(true);
    const { error } = await supabase.rpc('rate_p2p_trade', { p_order_id: currentOrderId, p_rating: rating, p_comment: reviewComment });
    setIsSubmittingReview(false);
    if (error) { showToast(error.message || 'Your rating was not saved. Please try again.', 'error'); return; }
    alreadyRated.current = true;
    setCanRate(false);
    setShowReviewModal(false);
    showToast('Your rating is saved. Thank you.', 'success');
  };

  const { createDispute } = useDisputes();
  const handleReportTrade = async (autoReason?: string) => {
    const finalReason = autoReason || reportReason;
    const finalDesc = autoReason ? `Trade ${tradeId} automatically disputed due to timeout.` : reportDescription;

    try {
      if (!currentOrderId) return;
      await createDispute({
        orderId: currentOrderId,
        reason: finalReason,
        description: finalDesc || `Dispute raised for trade ${tradeId}. Amount: ${nrtAmountDisplay} NRT ($${usdAmountDisplay}).`,
      });

      setShowReportModal(false);
      showToast('Your report is sent. Our team looks at this trade.', 'success');
      setStep('disputed');
    } catch (err: any) {
      showToast(err.message || 'Failed to raise dispute', 'danger');
    }
  };

  return (
    <motion.div
      className="min-h-screen pb-24 flex flex-col"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      {isLoadingOrder && (
        <div className="absolute inset-0 z-50 bg-bg-primary/80 backdrop-blur-sm flex flex-col items-center justify-center gap-4">
          <Loader2 size={40} className="text-accent-primary animate-spin" />
          <p className="text-sm font-bold text-text-secondary">Loading Order Details...</p>
        </div>
      )}
      {/* Top bar */}
      <div className="flex items-center justify-between p-4 pt-8">
        <button aria-label="Back" onClick={handleBack} className="p-2 bg-bg-secondary rounded-full hover:bg-glass-border transition-colors">
          <ChevronLeft size={18} className="text-text-primary" />
        </button>
        <div className="text-center">
          <p className="text-xs text-text-secondary font-medium">P2P Trading</p>
          <p className="text-xs text-text-secondary">Trade ID: {tradeId}</p>
        </div>
        {canCancel ? (
          <button onClick={() => setShowCancelConfirm(true)} className="text-xs text-red-400 font-semibold px-2 py-1 bg-red-500/10 rounded-lg border border-red-500/20">
            Cancel
          </button>
        ) : <div className="w-10" />}
      </div>

      {/* Progress bar */}
      {step !== 'onboarding' && step !== 'cancelled' && step !== 'disputed' && (
        <div className="px-4 mb-4">
          <div className="w-full bg-bg-secondary rounded-full h-1 overflow-hidden">
            <motion.div
              className="h-full bg-accent-primary rounded-full"
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.4 }}
            />
          </div>
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="flex-1 px-4 space-y-5"
        >
          {/* ── ONBOARDING ─────────────────────────────────────── */}
          {step === 'onboarding' && (
            <div className="space-y-6 pt-4">
              <div className="text-center space-y-3">
                <div className="w-20 h-20 bg-blue-500/10 rounded-full mx-auto flex items-center justify-center">
                  <MessageCircle size={40} className="text-blue-400" />
                </div>
                <h2 className="text-2xl font-bold">P2P Trading</h2>
                <p className="text-text-secondary text-sm leading-relaxed">
                  Buy NRT directly from verified sellers at the best market rates with zero platform fees.
                </p>
              </div>
              <div className="space-y-3">
                {[
                  { icon: ShieldAlert, color: '#10b981', text: 'Escrow-protected — NRT is held securely until you confirm payment' },
                  { icon: Clock, color: '#3b82f6', text: '15-minute payment window to complete each trade' },
                  { icon: Flag, color: '#f59e0b', text: 'Dispute resolution available via Support Center' },
                ].map(({ icon: Icon, color, text }) => (
                  <div key={text} className="flex items-start gap-3 glass rounded-xl p-3 border border-glass-border">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: `${color}20` }}>
                      <Icon size={16} style={{ color }} />
                    </div>
                    <p className="text-xs text-text-secondary leading-relaxed">{text}</p>
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                <Button
                  onClick={() => setStep('choose-asset')}
                  className="w-full"
                >
                  Get Started <ArrowRight size={18} />
                </Button>
                <Button
                  onClick={() => navigate('/wallet/deposit/p2p')}
                  variant="secondary" className="w-full"
                >
                  View Market Offer Listing
                </Button>
              </div>
            </div>
          )}

          {/* ── CHOOSE ASSET ───────────────────────────────────── */}
          {step === 'choose-asset' && (
            <div className="space-y-5 pt-2">
              <div>
                <h2 className="text-xl font-bold">Choose Asset</h2>
                <p className="text-sm text-text-secondary mt-1">Select the token you want to buy</p>
              </div>
              <motion.div
                whileTap={{ scale: 0.98 }}
                className="glass rounded-xl border-2 border-accent-primary p-4 flex items-center gap-4 cursor-pointer relative"
              >
                <div className="absolute top-2 right-2">
                  <Check size={14} className="text-accent-primary" />
                </div>
                <NrtLogo size={48} />
                <div className="flex-1">
                  <h3 className="font-bold text-text-primary">NRT</h3>
                  <p className="text-xs text-text-secondary">NetReward Token</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-text-primary">${currentPrice.toLocaleString(undefined, { maximumFractionDigits: 7 })}</p>
                </div>
              </motion.div>
              <div className="glass rounded-xl border border-glass-border p-3 flex items-center gap-3 opacity-50">
                <div className="w-10 h-10 rounded-full bg-bg-secondary flex items-center justify-center">
                  <span className="font-black text-text-secondary text-sm">U</span>
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-text-primary text-sm">USDC</h3>
                  <p className="text-xs text-text-secondary">Coming Soon</p>
                </div>
              </div>
              <Button
                onClick={() => setStep('enter-amount')}
                className="w-full"
              >
                Continue
              </Button>
            </div>
          )}

          {/* ── ENTER AMOUNT ───────────────────────────────────── */}
          {step === 'enter-amount' && (
            <div className="space-y-5 pt-2">
              <div>
                <h2 className="text-xl font-bold">{isSelling ? 'Enter Sell Amount' : 'Enter Buy Amount'}</h2>
                <p className="text-sm text-text-secondary mt-1">
                  {isSelling ? `Amount in NRT to sell to ${selectedOffer?.userName || 'Buyer'}` : `Amount in ${LOCAL_CURRENCY} to pay`}
                </p>
              </div>

              <div className="glass rounded-xl border border-glass-border p-4 space-y-4">
                <div>
                  <label htmlFor="p2pflow" className="field-label">
                    {isSelling ? 'You sell (NRT)' : `You pay (${LOCAL_CURRENCY})`}
                  </label>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-text-secondary text-xl font-bold">{isSelling ? '' : '$'}</span>
                    <input id="p2pflow"
                      type="number"
                      placeholder="0.00"
                      value={amount}
                      onChange={e => setAmount(e.target.value)}
                      className="flex-1 min-w-0 bg-transparent text-2xl font-bold text-text-primary outline-none placeholder:text-text-secondary/40"
                    />
                    {isSelling && <span className="text-text-secondary text-sm font-bold">NRT</span>}
                  </div>
                </div>
                <div className="border-t border-glass-border/50 pt-3">
                  <label className="field-label">
                    {isSelling ? `You receive (${LOCAL_CURRENCY})` : 'You receive (NRT)'}
                  </label>
                  <p className="text-2xl font-bold text-accent-primary mt-1">
                    {isSelling ? `$${usdAmountDisplay}` : `${nrtAmountDisplay}`} 
                    <span className="text-sm text-text-secondary font-normal ml-1">{isSelling ? LOCAL_CURRENCY : 'NRT'}</span>
                  </p>
                  <p className="text-xs text-text-secondary mt-0.5">Rate: 1 NRT = ${currentPrice.toLocaleString(undefined, { maximumFractionDigits: 7 })} · <span className="text-emerald-400 font-semibold">0 Fee</span></p>
                </div>
              </div>

              {selectedOffer && Number.isFinite(highest) && (
                <PercentPick base={isSelling ? Math.min(balance, most) : highest} decimals={isSelling ? 6 : 2} prefix={isSelling ? '' : '$'} value={amount} onPick={setAmount}
                  caption={!isSelling ? `Part of this offer ($${highest.toLocaleString(undefined, { maximumFractionDigits: 2 })})` : balance <= most ? `Part of your balance (${balance.toLocaleString(undefined, { maximumFractionDigits: 6 })} NRT)` : `Part of what this offer can take (${most.toLocaleString(undefined, { maximumFractionDigits: 6 })} of your ${balance.toLocaleString(undefined, { maximumFractionDigits: 6 })} NRT)`} />
              )}

              {selectedOffer && Number.isFinite(highest) && (
                <p className={`text-xs ${amount && !amountFits ? 'text-amber-500 font-semibold' : 'text-text-secondary'}`}>
                  This offer takes {isSelling ? '' : '$'}{lowest.toLocaleString(undefined, { maximumFractionDigits: 6 })} to {isSelling ? '' : '$'}{highest.toLocaleString(undefined, { maximumFractionDigits: 6 })}{isSelling ? ' NRT' : ''}.{notEnough ? ' You do not have that much NRT.' : ''}
                </p>
              )}

              {/* Buying: how to pay */}
              {!isSelling && offerMethods.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs text-text-secondary font-medium">You pay with</p>
                  <div className="flex flex-wrap gap-2">
                    {offerMethods.map(m => (
                      <button key={m} onClick={() => setPickedMethod(m)} aria-pressed={payWith === m}
                        className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition-colors ${payWith === m ? 'bg-accent-primary/10 border-accent-primary text-text-primary' : 'bg-bg-secondary border-glass-border text-text-secondary'}`}>
                        {m}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-text-secondary">You see the seller's account for this method after they accept. Pay only that account.</p>
                </div>
              )}

              {/* Payment method selection for selling */}
              {isSelling && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-text-secondary font-medium">Receiving Payment Method</p>
                    <button 
                      onClick={() => navigate('/wallet/deposit/p2p/accounts')}
                      className="text-xs font-bold text-accent-primary bg-accent-primary/10 px-2 py-1 rounded flex items-center gap-1"
                    >
                      <Plus size={12} /> Add New
                    </button>
                  </div>
                  <div className="space-y-2">
                    {paymentAccounts.length > 0 ? (
                      paymentAccounts.map(acc => (
                        <button
                          key={acc.id}
                          onClick={() => setPaymentMethodId(acc.id)}
                          className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all ${
                            paymentMethodId === acc.id 
                              ? 'bg-accent-primary/10 border-accent-primary' 
                              : 'bg-bg-secondary border-glass-border hover:border-glass-border/80'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-bg-card flex items-center justify-center text-accent-primary">
                              <CreditCard size={14} />
                            </div>
                            <div className="text-left">
                              <p className="text-xs font-bold text-text-primary">{acc.provider}</p>
                              <p className="text-xs text-text-secondary">{acc.accountNumber}</p>
                            </div>
                          </div>
                          {paymentMethodId === acc.id && <Check size={16} className="text-accent-primary" />}
                        </button>
                      ))
                    ) : (
                      <Loaded of="users payment_accounts"><button 
                        onClick={() => navigate('/wallet/deposit/p2p/accounts')}
                        className="w-full p-4 border border-dashed border-glass-border rounded-xl text-center space-y-1"
                      >
                        <p className="text-xs font-bold text-text-secondary">No payment accounts found</p>
                        <p className="text-xs text-accent-primary underline">Add an account to continue</p>
                      </button></Loaded>
                    )}
                  </div>

                  {!isVerified && <P2PIdentity pending={identityPending} />}
                </div>
              )}

              <Button
                onClick={handleStartTrade}
                disabled={!selectedOffer || !amountFits || isStarting || (isSelling ? !isVerified || !paymentMethodId : !payWith)}
                className="w-full"
              >
                {selectedOffer ? `${isSelling ? 'Sell NRT to' : 'Trade with'} ${selectedOffer.userName}` : `${isSelling ? 'Sell NRT' : 'Buy NRT'} · 0 Fee`}
              </Button>
            </div>
          )}

          {/* ── WAITING FOR SELLER ACCEPTANCE (Buyer view) ──── */}
          {step === 'waiting-acceptance' && (
            <div className="flex flex-col items-center justify-center gap-6 pt-16">
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
                className="w-20 h-20 rounded-full border-4 border-accent-primary border-t-transparent"
              />
              <div className="text-center space-y-2">
                <h2 className="text-xl font-bold">Waiting for {isSelling ? 'Buyer' : 'Seller'}</h2>
                <p className="text-sm text-text-secondary">
                  Your order for <span className="text-accent-primary font-semibold">{nrtAmountDisplay} NRT</span> has been sent to {selectedOffer?.userName || 'the other trader'}.
                </p>
                <p className="text-xs text-text-secondary">Waiting for them to accept your trade…</p>
              </div>
              <div className={`flex items-center justify-center gap-2 py-3 px-6 rounded-xl border font-mono text-xl font-bold ${
                acceptRemaining < 120 ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-accent-primary/10 border-accent-primary/30 text-accent-primary'
              }`}>
                <Clock size={18} />
                {acceptMins}:{acceptSecs}
              </div>
              <p className="text-xs text-text-secondary text-center">
                {acceptRemaining > 0 ? 'The order closes by itself if they do not answer within 10 minutes. You can leave this page.' : 'They did not answer in time. The order is being closed.'}
              </p>
            </div>
          )}

          {/* ── DECLINED (Seller rejected) ─────────────────── */}
          {step === 'declined' && (
            <div className="flex flex-col items-center justify-center gap-6 pt-16 text-center">
              <div className="w-20 h-20 bg-red-500/10 rounded-full flex items-center justify-center">
                <X size={40} className="text-red-400" />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-bold">Order Declined</h2>
                <p className="text-sm text-text-secondary">The seller has declined your trade request. No funds were charged.</p>
              </div>
              <Button
                onClick={() => navigate('/wallet/deposit/p2p')}
                className="w-full"
              >
                Return to P2P Market
              </Button>
            </div>
          )}

          {/* ── WAITING FOR PAYMENT (Seller view) ──────────── */}
          {step === 'waiting-payment' && (
            <div className="space-y-4 pt-2">
              <div>
                <h2 className="text-xl font-bold">{orderStatus === 'paid' ? 'Buyer Says They Paid' : 'Waiting for Payment'}</h2>
                <p className="text-sm text-text-secondary mt-0.5">
                  {orderStatus === 'paid'
                    ? releaseRemaining > 0 ? 'The buyer says they have paid. Check your bank before releasing.' : 'The time to release is over. Our team will look at this trade.'
                    : releaseRemaining > 0 ? 'The buyer has been asked to pay you. This page updates when they confirm.' : 'The time to pay is over. If the buyer does not confirm in the next minutes, the order closes and your NRT comes back.'}
                </p>
                {orderStatus === 'paid' && (
                  <button onClick={openProof} className="text-xs font-bold text-accent-primary underline mt-1">View payment proof</button>
                )}
              </div>

              {/* Countdown */}
              <div className={`flex items-center justify-center gap-2 py-3 rounded-xl border font-mono text-2xl font-bold ${
                releaseRemaining < 120 ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
              }`}>
                <Clock size={20} />
                {releaseMins}:{releaseSecs}
              </div>

              {/* Trade details */}
              <div className="glass rounded-xl border border-glass-border p-4 space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-text-secondary">Amount</span>
                  <span className="font-bold text-accent-primary">{nrtAmountDisplay} NRT</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-text-secondary">You receive</span>
                  <span className="font-bold text-text-primary">${usdAmountDisplay} {LOCAL_CURRENCY}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-text-secondary">Buyer</span>
                  <span className="font-bold text-text-primary">{selectedOffer?.userName || 'Buyer'}</span>
                </div>
              </div>

              {/* Scam Tips */}
              <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-amber-500">
                  <ShieldAlert size={18} />
                  <p className="text-sm font-bold">Scam Protection Tips</p>
                </div>
                <ul className="text-xs text-text-secondary space-y-1 list-disc list-inside leading-relaxed">
                  <li>Only confirm when you see the <span className="font-bold text-text-primary">actual funds</span> in your bank account</li>
                  <li>Do <span className="font-bold text-red-400">NOT</span> rely on SMS or email notifications — they can be faked</li>
                  <li>Never release NRT based on a screenshot from the buyer</li>
                  <li>Check your bank app directly to verify the payment</li>
                </ul>
              </div>

              {/* Check bank message */}
              <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl flex items-start gap-2">
                <CreditCard size={16} className="text-blue-400 shrink-0 mt-0.5" />
                <p className="text-xs text-text-secondary leading-relaxed">
                  <span className="font-bold text-blue-400">Check your bank account</span> to confirm the buyer's payment has arrived before releasing NRT.
                </p>
              </div>

              <div className="flex gap-3">
                <Button
                  onClick={handleReleaseEscrow}
                  disabled={orderStatus !== 'paid'}
                  className="flex-2 flex-grow"
                >
                  <Check size={16} /> Confirm & Release NRT
                </Button>
              </div>
              {orderStatus === 'paid' && (
                <button onClick={() => { setReportReason('payment_not_received'); setShowReportModal(true); }} className="w-full py-3 rounded-xl bg-red-500/10 border border-red-500/30 font-bold text-red-400 text-sm">
                  The payment did not arrive, open a dispute
                </button>
              )}
            </div>
          )}

          {/* ── PAY SELLER / SELLER ACCEPT ────────────────────── */}
          {(step === 'pay-seller' || step === 'review-order') && (
            <div className="space-y-4 pt-2">
              <div>
                <h2 className="text-xl font-bold">{step === 'review-order' ? 'New Order Received' : 'Pay the Seller'}</h2>
                <p className="text-sm text-text-secondary mt-0.5">
                  {step === 'review-order'
                    ? isSelling ? 'A buyer wants to purchase NRT from you. Review and accept or decline.' : 'A seller wants to sell you NRT. Review and accept or decline.'
                    : remaining > 0 ? 'Complete payment before the timer expires' : 'Time is up. Do not pay now. If you have already paid, tap "I\'ve Paid" at once.'}
                </p>
              </div>

              {/* Countdown (buyer only) */}
              {step === 'pay-seller' && (
                <div className={`flex items-center justify-center gap-2 py-3 rounded-xl border font-mono text-2xl font-bold ${
                  remaining < 120 ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-accent-primary/10 border-accent-primary/30 text-accent-primary'
                }`}>
                  <Clock size={20} />
                  {mins}:{secs}
                </div>
              )}

              {/* Trade details */}
              <div className="glass rounded-xl border border-glass-border p-4 space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-text-secondary">Amount</span>
                  <span className="font-bold text-accent-primary">{nrtAmountDisplay} NRT</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-text-secondary">{isSelling ? 'You receive' : 'You pay'}</span>
                  <span className="font-bold text-text-primary">${usdAmountDisplay} {LOCAL_CURRENCY}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-text-secondary">Payment method</span>
                  <span className="font-bold text-text-primary">{loadedPaymentMethod}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-text-secondary">{isSelling ? 'Buyer' : 'Seller'}</span>
                  <span className="font-bold text-text-primary">{selectedOffer?.userName || 'Trader'}</span>
                </div>
                {step === 'pay-seller' && (
                  <div className="border-t border-glass-border/50 pt-3">
                    <p className="text-xs text-text-secondary font-medium mb-1">Seller's account details</p>
                    {sellerAccount ? (
                      <>
                        <p className="text-sm font-semibold text-text-primary">Account: {sellerAccount.account_number}</p>
                        <p className="text-sm text-text-secondary">Bank: {sellerAccount.provider}</p>
                        <p className="text-sm text-text-secondary">Name: {sellerAccount.account_name}</p>
                      </>
                    ) : (
                      <p className="text-sm text-amber-500">{accountChecked ? 'The seller\'s account for this method is missing. Do not pay. Cancel this trade.' : 'Loading account details...'}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Scam Tips */}
              <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-amber-500">
                  <ShieldAlert size={18} />
                  <p className="text-sm font-bold">Scam Protection Tips</p>
                </div>
                <ul className="text-xs text-text-secondary space-y-1 list-disc list-inside leading-relaxed">
                  {isSelling ? (
                    <>
                      <li>Only accept orders from users with good ratings</li>
                      <li>Never release NRT until you confirm payment in your bank</li>
                      <li>Do <span className="font-bold text-red-400">NOT</span> rely on SMS or email — check your bank app</li>
                    </>
                  ) : (
                    <>
                      <li>Only pay to the account details shown above</li>
                      <li>Do <span className="font-bold text-red-400">NOT</span> pay to any account shared via chat</li>
                      <li>Always upload proof of payment after completing the transfer</li>
                    </>
                  )}
                </ul>
              </div>

              {/* Seller: Accept/Decline, Buyer: Chat/Confirm */}
              {step === 'review-order' ? (
                <div className="flex gap-3">
                  <button onClick={handleDeclineOrder} className="flex-1 py-3 rounded-xl bg-red-500/10 border border-red-500/30 font-bold text-red-400 text-sm">
                    Decline
                  </button>
                  <Button onClick={handleAcceptOrder} className="flex-2 flex-grow">
                    <Check size={16} /> Accept Order
                  </Button>
                </div>
              ) : (
                <div className="flex gap-3">
                  <Button onClick={() => setStep('upload-proof')} disabled={!sellerAccount} className="flex-2 flex-grow">
                    <Check size={16} /> I've Paid
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* ── UPLOAD PROOF ───────────────────────────────────── */}
          {step === 'upload-proof' && (
            <div className="space-y-5 pt-2">
              <div>
                <h2 className="text-xl font-bold">Upload Proof</h2>
                <p className="text-sm text-text-secondary mt-1">Provide payment proof for the seller to verify</p>
              </div>

              <input ref={fileRef} type="file" accept="image/*,video/*" className="hidden" onChange={e => setProofFile(e.target.files?.[0] || null)} />

              <div role="button" tabIndex={0} onKeyDown={pressOnKey}
                onClick={() => fileRef.current?.click()}
                className={`glass rounded-xl border-2 border-dashed p-8 flex flex-col items-center gap-3 cursor-pointer transition-colors ${
                  proofFile ? 'border-accent-primary bg-accent-primary/5' : 'border-glass-border hover:border-accent-primary/50'
                }`}
              >
                {proofFile ? (
                  <>
                    <CheckCircle2 size={40} className="text-accent-primary" />
                    <p className="text-sm font-semibold text-accent-primary">{proofFile.name}</p>
                    <p className="text-xs text-text-secondary">Tap to change</p>
                  </>
                ) : (
                  <>
                    <Upload size={40} className="text-text-secondary" />
                    <p className="text-sm font-semibold text-text-primary">Upload Screenshot</p>
                    <p className="text-xs text-text-secondary text-center">Tap to upload payment screenshot or video proof</p>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-text-secondary">
                <Camera size={14} />
                <span>Video proof is optional but may speed up release</span>
              </div>

              <Button
                onClick={async () => {
                  if (!currentOrderId || !user || !proofFile || isSendingProof) return;
                  setIsSendingProof(true);
                  try {
                    const path = `${user.id}/${currentOrderId}_${Date.now()}.${proofFile.name.split('.').pop() || 'jpg'}`;
                    const { error } = await supabase.storage.from('p2p-proofs').upload(path, proofFile, { contentType: proofFile.type });
                    if (error) throw error;
                    await markOrderPaid(currentOrderId, path);
                    setOrderStatus('paid');
                    setStep('awaiting-release');
                  } catch (err: any) {
                    showToast(err.message || 'Failed to submit proof', 'error');
                  } finally {
                    setIsSendingProof(false);
                  }
                }}
                disabled={!proofFile || isSendingProof}
                className="w-full"
              >
                {isSendingProof ? 'Uploading...' : 'Submit Proof'}
              </Button>
            </div>
          )}

          {/* ── AWAITING RELEASE ────────────────────────────────── */}
          {step === 'awaiting-release' && (
            <div className="space-y-5 pt-2">
              <div className="text-center space-y-2 pt-4">
                <motion.div
                  animate={{ scale: [1, 1.08, 1] }}
                  transition={{ duration: 2, repeat: Infinity }}
                  className="w-16 h-16 bg-amber-500/10 rounded-full mx-auto flex items-center justify-center"
                >
                  <Loader2 size={32} className="text-amber-400 animate-spin" />
                </motion.div>
                <h2 className="text-xl font-bold">Awaiting NRT Release</h2>
                <p className="text-sm text-text-secondary">Proof submitted. Waiting for the seller to release your NRT.</p>
                
                <div className={`flex items-center justify-center gap-2 py-3 mt-4 rounded-xl border font-mono text-xl font-bold ${
                  releaseRemaining < 120 ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                }`}>
                  <Clock size={18} />
                  {releaseMins}:{releaseSecs}
                </div>
              </div>

              <div className="glass rounded-xl border border-glass-border p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-text-secondary">Trade ID</span>
                  <span className="font-mono font-bold text-text-primary">{tradeId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">Amount</span>
                  <span className="font-bold text-accent-primary">{nrtAmountDisplay} NRT</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">Status</span>
                  <span className="text-amber-400 font-semibold">Awaiting Release</span>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setShowReportModal(true)}
                  className="flex-1 py-3 rounded-xl bg-red-500/10 border border-red-500/30 font-semibold text-red-400 flex items-center justify-center gap-2 text-sm"
                >
                  <Flag size={16} /> Report Trade
                </button>
              </div>
            </div>
          )}

          {/* ── UNDER REVIEW ───────────────────────────────────── */}
          {step === 'disputed' && (
            <div className="space-y-5 pt-8 text-center">
              <div className="w-16 h-16 bg-amber-500/10 rounded-full mx-auto flex items-center justify-center">
                <ShieldAlert size={32} className="text-amber-500" />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-bold">Trade Under Review</h2>
                <p className="text-sm text-text-secondary">Our team looks at this trade. The {nrtAmountDisplay} NRT stay locked until it is decided.</p>
              </div>
              <Button onClick={() => navigate('/wallet/deposit/p2p/disputes')} variant="secondary" className="w-full">
                Open the dispute and add details
              </Button>
              {isSelling && (
                <div className="space-y-2">
                  <Button onClick={handleReleaseEscrow} className="w-full">
                    <Check size={16} /> The Money Arrived, Release NRT
                  </Button>
                  <p className="text-xs text-text-secondary">Releasing also closes the dispute.</p>
                </div>
              )}
            </div>
          )}

          {/* ── SUCCESS ────────────────────────────────────────── */}
          {step === 'success' && (
            <div className="flex flex-col items-center justify-center gap-6 pt-12 text-center relative overflow-hidden">
              {/* Confetti particles */}
              {[...Array(20)].map((_, i) => (
                <motion.div
                  key={i}
                  className="absolute w-2 h-2 rounded-full"
                  style={{
                    backgroundColor: ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'][i % 6],
                    left: `${10 + Math.random() * 80}%`,
                    top: '-10px',
                  }}
                  animate={{
                    y: [0, 500 + Math.random() * 200],
                    x: [0, (Math.random() - 0.5) * 100],
                    rotate: [0, Math.random() * 720],
                    opacity: [1, 0],
                  }}
                  transition={{
                    duration: 2 + Math.random(),
                    delay: Math.random() * 0.5,
                    ease: 'easeOut',
                  }}
                />
              ))}

              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                className="w-24 h-24 bg-emerald-500/10 rounded-full flex items-center justify-center"
              >
                <CheckCircle2 size={56} className="text-emerald-400" />
              </motion.div>
              <div className="space-y-2">
                <h2 className="text-2xl font-bold">{isSelling ? 'You have sold' : 'NRT Received!'}</h2>
                <p className="text-4xl font-black text-accent-primary">{nrtAmountDisplay} <span className="text-lg">NRT</span></p>
                <p className="text-sm font-bold text-emerald-400">{isSelling ? 'Order successfully completed' : 'Successfully credited to your wallet'}</p>
              </div>
              <div className="glass rounded-xl border border-glass-border p-4 w-full text-sm space-y-2">
                <div className="flex justify-between">
                  <span className="text-text-secondary">Trade ID</span>
                  <span className="font-mono font-bold">{tradeId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">Amount</span>
                  <span className="font-bold text-accent-primary">{nrtAmountDisplay} NRT</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">{isSelling ? 'Received' : 'Paid'}</span>
                  <span className="font-bold">${usdAmountDisplay} {LOCAL_CURRENCY}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">Fee</span>
                  <span className="font-bold text-emerald-400">$0.00</span>
                </div>
              </div>
              <div className="w-full space-y-3">
                {canRate && (
                  <Button onClick={() => setShowReviewModal(true)} className="w-full">
                    Rate {selectedOffer?.userName || 'the other trader'}
                  </Button>
                )}
                <button
                  onClick={() => navigate('/wallet/deposit/p2p')}
                  className={`w-full py-4 font-bold rounded-xl ${canRate ? 'bg-bg-secondary border border-glass-border text-text-primary' : 'bg-accent-primary text-primary-foreground shadow-lg shadow-accent-primary/20'}`}
                >
                  Return to P2P Market
                </button>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Cancel Confirmation Sheet */}
      <AnimatePresence>
        {showCancelConfirm && (
          <ModalFrame onClose={() => setShowCancelConfirm(false)} position="bottom" className="w-full max-w-md glass rounded-t-[24px] border-t border-glass-border p-5 space-y-4 overflow-y-auto max-h-[92dvh]">
              <div className="flex flex-col items-center gap-3 text-center">
                <div className="w-14 h-14 bg-red-500/10 rounded-full flex items-center justify-center">
                  <AlertTriangle size={28} className="text-red-400" />
                </div>
                <h3 className="font-bold text-lg">Cancel Trade?</h3>
                <p className="text-sm text-text-secondary">
                  {step === 'waiting-acceptance' ? 'The other person is told and the NRT goes back to the seller.' : 'Do not cancel if you have already paid. After three unpaid trades in a day you cannot buy for 24 hours.'}
                </p>
              </div>
              <div className="flex gap-3 pt-2">
                <Button
                  onClick={() => setShowCancelConfirm(false)}
                  variant="secondary" className="flex-1"
                >
                  Keep Trading
                </Button>
                <Button
                  onClick={() => { setShowCancelConfirm(false); handleCancelOrder(); }}
                  variant="danger" className="flex-1"
                >
                  Cancel Trade
                </Button>
              </div>
            </ModalFrame>
        )}
      </AnimatePresence>

      {/* Cancelled state */}
      {step === 'cancelled' && (
        <div className="fixed inset-0 flex flex-col items-center justify-center gap-6 bg-bg-primary z-50 p-4 text-center">
          <div className="w-20 h-20 bg-red-500/10 rounded-full flex items-center justify-center">
            <X size={40} className="text-red-400" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold">Trade Cancelled</h2>
            <p className="text-sm text-text-secondary">This order is closed. The NRT went back to the seller. Do not pay for it any more.</p>
          </div>
          <Button
            onClick={() => navigate('/wallet/deposit/p2p/my-offers')}
            variant="secondary" className="w-full max-w-sm mt-4"
          >
            Return to My Orders
          </Button>
        </div>
      )}

      {/* Transaction Chat Modal */}

      {/* Leave a Review Modal */}
      <AnimatePresence>
        {showReviewModal && (
          <ModalFrame closeButton onClose={() => setShowReviewModal(false)} position="center" className="bg-bg-card border border-glass-border rounded-2xl w-full max-w-sm overflow-x-hidden overflow-y-auto flex flex-col max-h-[92dvh]">
              
              <div className="p-6 text-center space-y-4">
                <div className="w-16 h-16 bg-accent-primary/10 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 size={32} className="text-accent-primary" />
                </div>
                <div>
                  <h3 className="font-bold text-lg">Rate your experience</h3>
                  <p className="text-sm text-text-secondary mt-1">How was your trade with {selectedOffer?.userName || 'the other trader'}?</p>
                </div>

                <div className="flex justify-center gap-2 py-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      onClick={() => setRating(star)}
                      aria-label={star === 1 ? '1 star' : `${star} stars`}
                      className="p-1 transition-transform active:scale-90"
                    >
                      <svg
                        width="32"
                        height="32"
                        viewBox="0 0 24 24"
                        fill={star <= rating ? 'var(--accent-primary)' : 'none'}
                        stroke={star <= rating ? 'var(--accent-primary)' : 'var(--text-secondary)'}
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                      </svg>
                    </button>
                  ))}
                </div>

                <Textarea
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  maxLength={500}
                  placeholder="Share your experience (optional)..."
                  className="min-h-[100px] resize-none"
                ></Textarea>

                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => setShowReviewModal(false)}
                    className="flex-1 py-3 rounded-xl bg-bg-secondary text-text-secondary font-semibold text-sm"
                  >
                    Skip
                  </button>
                  <Button
                    onClick={submitReview}
                    disabled={isSubmittingReview || rating === 0}
                    className="flex-1"
                  >
                    {isSubmittingReview ? <Loader2 size={18} className="animate-spin mx-auto" /> : 'Submit'}
                  </Button>
                </div>
              </div>

            </ModalFrame>
        )}
      </AnimatePresence>

      {/* Report Trade Modal */}
      <AnimatePresence>
        {showReportModal && (
          <ModalFrame onClose={() => setShowReportModal(false)} position="center" className="bg-bg-card border border-glass-border rounded-2xl w-full max-w-sm overflow-x-hidden overflow-y-auto flex flex-col shadow-2xl max-h-[92dvh]">
              
              <div className="p-6 space-y-6">
                <div className="text-center space-y-2">
                  <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto text-red-500">
                    <Flag size={32} />
                  </div>
                  <h3 className="font-bold text-xl text-text-primary">Report Trade</h3>
                  <p className="text-sm text-text-secondary">
                    Provide details about the issue. Our resolution team will review the trade immediately.
                  </p>
                </div>

                <div className="space-y-4">
                  <Field label="Reason for Dispute">
                    <Select aria-label="Reason for Dispute" 
                      value={reportReason}
                      onChange={e => setReportReason(e.target.value)}
                    >
                      <option value="payment_not_received">Payment not received</option>
                      <option value="nrt_not_released">NRT not released</option>
                      <option value="wrong_amount">Incorrect amount paid</option>
                      <option value="scam_attempt">Suspicious behavior/Scam attempt</option>
                      <option value="other">Other issue</option>
                    </Select>
                  </Field>

                  <Field label="Detailed Description">
                    <Textarea aria-label="Detailed Description"
                      value={reportDescription}
                      onChange={e => setReportDescription(e.target.value)}
                      placeholder="Describe exactly what happened..."
                      className="min-h-[120px] resize-none"
                    ></Textarea>
                  </Field>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={() => setShowReportModal(false)}
                    className="flex-1 py-4 rounded-xl bg-bg-secondary text-text-secondary font-bold text-sm hover:bg-glass-bg transition-colors"
                  >
                    Cancel
                  </button>
                  <Button
                    onClick={() => handleReportTrade()}
                    disabled={!reportDescription.trim()}
                    variant="danger" className="flex-1"
                  >
                    Raise Dispute
                  </Button>
                </div>
              </div>

            </ModalFrame>
        )}
      </AnimatePresence>
    </motion.div>

  );
}
