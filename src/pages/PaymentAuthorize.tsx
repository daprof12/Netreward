import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  CheckCircle2, XCircle, Loader2, AlertCircle,
  ShoppingCart, ArrowRight, Fingerprint, ChevronLeft,
  ExternalLink, Shield, Monitor, Puzzle, Globe, Smartphone
} from 'lucide-react';
import NrtLogo from '@/components/ui/NrtLogo';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import { useWalletStore } from '@/stores/useWalletStore';
import { useSecurityStore } from '@/stores/useSecurityStore';
import { useToastStore } from '@/stores/useToastStore';
import { useCurrencyStore } from '@/stores/useCurrencyStore';
import { webLink } from '@/lib/links';
import PinEntryModal from '@/components/ui/PinEntryModal';
import BiometricPromptModal from '@/components/ui/BiometricPromptModal';
import { usePageTitle } from '@/hooks/usePageTitle';
import NrtAmount from '@/components/ui/NrtAmount';
import { loadCheckout, nextRenewal, payCheckout, type Checkout } from '@/lib/checkout';
import { onLive } from '@/lib/liveSync';

// ── Types ────────────────────────────────────────────────────────────────────

interface PaySession {
  id: string;
  checkout: Checkout;
  merchantId: string;
  merchantName: string;
  amountNrt: number;
  description: string;
  status: string;
  expiresAt: string;
  successUrl?: string;
  cancelUrl?: string;
}

type FlowStep =
  | 'loading'      // fetching session from DB
  | 'login_required' // user not signed in
  | 'waiting_for_app' // waiting for supabase completion from extension/desktop
  | 'review'       // show payment details, await confirmation
  | 'authenticating' // calling RPC
  | 'success'
  | 'failed'
  | 'expired'
  | 'not_found';

// ── Component ────────────────────────────────────────────────────────────────

export default function PaymentAuthorize() {
  usePageTitle('Confirm Payment');

  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const sessionId = searchParams.get('session');
  const returnTo = searchParams.get('return'); // optional SP return URL override

  const { user } = useAuthStore();
  const { balanceNRT, fetchBalance } = useWalletStore();
  const { biometricsEnabled, isBiometricSetup, hasPin } = useSecurityStore();
  const [autoRenew, setAutoRenew] = useState(false); // the buyer must choose this, so never ticked beforehand
  const { showToast } = useToastStore();
  const { convertNrt } = useCurrencyStore();

  const [step, setStep] = useState<FlowStep>('loading');
  const [session, setSession] = useState<PaySession | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [showBiometric, setShowBiometric] = useState(false);
  const [countdown, setCountdown] = useState('');
  const [hasExtension, setHasExtension] = useState(false);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  
  // Check for extension on mount
  useEffect(() => {
    // The content script injects this data attribute
    const extInstalled = document.documentElement.getAttribute('data-nrt-extension') === 'true';
    if (extInstalled) setHasExtension(true);
    
    // Also listen for postMessage just in case
    const handleMsg = (e: MessageEvent) => {
      if (e.source !== window) return;
      if (e.data?.type === 'NETREWARD_EXTENSION_READY') {
        setHasExtension(true);
      }
    };
    window.addEventListener('message', handleMsg);
    return () => window.removeEventListener('message', handleMsg);
  }, []);

  // ── Load session ────────────────────────────────────────────────

  useEffect(() => {
    if (!sessionId) {
      setStep('not_found');
      return;
    }

    if (!user) {
      setStep('login_required');
      return;
    }

    loadSession();
  }, [sessionId, user]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Live MM:SS countdown ─────────────────────────────────────────────
  useEffect(() => {
    if (!session?.expiresAt) return;

    const tick = () => {
      const diff = new Date(session.expiresAt).getTime() - Date.now();
      if (diff <= 0) {
        setCountdown('00:00');
        setStep('expired');
        return;
      }
      const totalSec = Math.floor(diff / 1000);
      const mins = Math.floor(totalSec / 60);
      const secs = totalSec % 60;
      setCountdown(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [session?.expiresAt]);

  const loadSession = async () => {
    setStep('loading');
    try {
      const data = await loadCheckout(sessionId!);
      if (!data) { setStep('not_found'); return; }

      let fallbackUrl: string | undefined = undefined;
      try {
        if (document.referrer && new URL(document.referrer).origin !== window.location.origin) {
          fallbackUrl = document.referrer;
        }
      } catch (e) {
        // invalid referrer URL
      }

      const sessionData: PaySession = {
        id: data.id,
        checkout: data,
        merchantId: data.merchant_id,
        merchantName: data.merchant_name,
        amountNrt: data.amount_nrt,
        description: data.description ?? '',
        status: data.status,
        expiresAt: data.expires_at,
        successUrl: webLink(returnTo) || webLink(data.success_url) || webLink(fallbackUrl),
        cancelUrl: webLink(data.cancel_url) || webLink(fallbackUrl),
      };

      setSession(sessionData);
      setSessionLoaded(true);

      if (data.status === 'completed') {
        setStep('success');
        if (sessionData.successUrl) {
          setTimeout(() => {
            window.location.href = sessionData.successUrl!;
          }, 3000);
        }
        return;
      }

      if (data.status === 'failed') {
        setErrorMsg('Payment failed or was cancelled.');
        setStep('failed');
        return;
      }

      if (data.status !== 'pending') {
        setStep(data.status === 'expired' ? 'expired' : 'not_found');
        return;
      }

      if (new Date(data.expires_at) < new Date()) {
        setStep('expired');
        return;
      }


    } catch {
      setStep('not_found');
    }
  };

  // ── Interception Routing ──────────────────────────────────────

  useEffect(() => {
    if (sessionLoaded && session) {
      if (hasExtension) {
        window.postMessage({ type: 'NETREWARD_SCAN2PAY_INIT', payload: { sessionId: session.id } }, '*');
        setStep('waiting_for_app');
      } else {
        setStep('review');
      }
    }
  }, [sessionLoaded, session, hasExtension]);

  useEffect(() => {
    if (step !== 'waiting_for_app' || !sessionId) return;
    let leave: ReturnType<typeof setTimeout> | undefined, over = false;
    const check = async () => {
      const now = await loadCheckout(sessionId).catch(() => null);
      if (over || !now) return;
      if (now.status === 'completed') {
        over = true; setStep('success');
        if (session?.successUrl) leave = setTimeout(() => { window.location.href = session.successUrl!; }, 3000);
      } else if (now.status === 'failed') {
        over = true; setErrorMsg('Payment failed or was cancelled in the app.'); setStep('failed');
      }
    };
    // The page leaves this step on success, so the way back to the shop must not be cancelled then.
    const off = onLive(['scan2pay_sessions'], () => void check()), poll = setInterval(check, 10_000);
    return () => { off(); clearInterval(poll); if (!over) clearTimeout(leave); over = true; };
  }, [step, sessionId, session?.successUrl]);

  // ── Payment flow ────────────────────────────────────────────────

  const handlePay = () => {
    if (!session) return;

    if (balanceNRT < session.amountNrt) {
      setErrorMsg('Insufficient NRT balance. Please top up your wallet first.');
      setStep('failed');
      return;
    }

    if (biometricsEnabled && isBiometricSetup) {
      setShowBiometric(true);
    } else if (hasPin) {
      setShowPin(true);
    } else {
      executePayment();
    }
  };

  const executePayment = async () => {
    if (!session || !user) return;
    setStep('authenticating');

    try {
      await payCheckout(session.checkout, user.id, autoRenew);

      await fetchBalance(user.id);
      setStep('success');
      showToast('Payment confirmed!', 'success');

      // Redirect back to SP after 3 seconds if a return URL was provided
      if (session.successUrl) {
        setTimeout(() => {
          window.location.href = session.successUrl!;
        }, 3000);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Transaction failed. Please try again.');
      setStep('failed');
    }
  };

  const handleCancel = () => {
    if (session?.cancelUrl) {
      window.location.href = session.cancelUrl;
    } else if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  // ── Derived ─────────────────────────────────────────────────────

  const fiat = session ? convertNrt(session.amountNrt) : null;
  const insufficientBalance = session ? balanceNRT < session.amountNrt : false;

  // ── Render ───────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-bg-primary flex flex-col items-center justify-center p-4">
      {/* Centered card, max width for desktop */}
      <div className="w-full max-w-sm">

        {/* Brand header */}
        <div className="flex items-center justify-center gap-2 mb-8">
          <NrtLogo size={32} animate="draw" />
          <span className="font-black text-lg text-text-primary">NetReward</span>
          <span className="text-[10px] font-bold bg-accent-primary/10 text-accent-primary px-2 py-0.5 rounded-full ml-1">
            Secure Pay
          </span>
        </div>

        <AnimatePresence mode="wait">

          {/* ── Loading ── */}
          {step === 'loading' && (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-4 py-16"
            >
              <Loader2 size={40} className="animate-spin text-accent-primary" />
              <p className="text-text-secondary text-sm">Loading payment details…</p>
            </motion.div>
          )}

          {/* ── Login required ── */}
          {step === 'login_required' && (
            <motion.div
              key="login"
              initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
              className="glass rounded-3xl border border-glass-border p-6 text-center space-y-5"
            >
              <div className="w-16 h-16 bg-accent-primary/10 rounded-full flex items-center justify-center mx-auto">
                <Shield size={32} className="text-accent-primary" />
              </div>
              <div>
                <h2 className="text-xl font-bold mb-1">Sign in Required</h2>
                <p className="text-sm text-text-secondary">
                  Log in to your NetReward account to complete this payment.
                </p>
              </div>
              <button
                onClick={() => navigate('/auth')}
                className="w-full py-4 bg-accent-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-accent-primary/20 flex items-center justify-center gap-2"
              >
                Sign In <ArrowRight size={18} />
              </button>
            </motion.div>
          )}



          {/* ── Waiting for App ── */}
          {step === 'waiting_for_app' && (
            <motion.div
              key="waiting"
              initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center gap-6 py-16 text-center"
            >
              <div className="relative w-24 h-24">
                <motion.div
                  animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.6, 0.3] }}
                  transition={{ repeat: Infinity, duration: 1.4 }}
                  className="absolute inset-0 rounded-full bg-accent-primary/20"
                />
                <div className="absolute inset-0 flex items-center justify-center text-accent-primary">
                  <Smartphone size={48} className="animate-pulse" />
                </div>
              </div>
              <div>
                <h2 className="text-xl font-bold mb-1">Check your App</h2>
                <p className="text-text-secondary text-sm">Please confirm the payment in the NetReward app...</p>
              </div>
              <button
                onClick={() => setStep('review')}
                className="mt-4 py-2 px-4 text-sm text-text-secondary font-medium underline"
              >
                Go to Web Payment Instead
              </button>
            </motion.div>
          )}

          {/* ── Payment review ── */}
          {step === 'review' && session && (
            <motion.div
              key="review"
              initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="space-y-4"
            >
              {/* Payment card */}
              <div className="glass rounded-3xl border border-glass-border p-6 space-y-5 relative overflow-hidden shadow-xl">
                <div className="absolute top-0 right-0 opacity-5 pointer-events-none -mt-2 -mr-2">
                  <ShoppingCart size={120} />
                </div>

                {/* Merchant */}
                <div className="text-center relative z-10">
                  <div className="w-14 h-14 bg-accent-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-3 border border-accent-primary/20">
                    <ShoppingCart size={24} className="text-accent-primary" />
                  </div>
                  <p className="text-xs text-text-secondary uppercase tracking-wider font-semibold mb-0.5">
                    Payment to
                  </p>
                  <h2 className="text-xl font-bold">{session.merchantName}</h2>
                  <p className="text-sm text-text-secondary mt-0.5">{session.description}</p>
                </div>

                {/* Amount */}
                <div className="bg-bg-secondary rounded-2xl p-4 border border-glass-border space-y-3 relative z-10">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-text-secondary">Amount Due</span>
                    <div className="text-right">
                      <p className="text-2xl font-black text-text-primary">
                        <NrtAmount value={session.amountNrt} />
                      </p>
                      {fiat && (
                        <p className="text-xs text-text-secondary">≈ {fiat.symbol}{fiat.amount}</p>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-glass-border pt-3 flex justify-between items-center">
                    <span className="text-xs text-text-secondary">Your Balance</span>
                    <span className={`text-sm font-bold ${insufficientBalance ? 'text-red-400' : 'text-emerald-400'}`}>
                      <NrtAmount value={balanceNRT} />
                    </span>
                  </div>
                </div>

                {session.checkout.is_subscription && session.checkout.billing_interval && (
                  <label className="flex items-start gap-3 bg-bg-secondary rounded-2xl p-4 border border-glass-border relative z-10 cursor-pointer">
                    <input type="checkbox" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)} className="mt-0.5 w-5 h-5 accent-[var(--accent-primary)]" />
                    <span className="text-sm">
                      <span className="font-bold block">Pay automatically every {session.checkout.billing_interval}</span>
                      <span className="text-xs text-text-secondary leading-relaxed block mt-1">
                        {autoRenew
                          ? <>The next <NrtAmount value={session.amountNrt} /> is taken on {nextRenewal(session.checkout.billing_interval).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}. We remind you before, and you can cancel at any time in Settings, Subscriptions.</>
                          : <>You pay once, for one {session.checkout.billing_interval}. Nothing is taken after that. Tick this to keep it running.</>}
                      </span>
                    </span>
                  </label>
                )}

                {/* Expiry */}
                <div className="flex items-center justify-center gap-1.5 relative z-10">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                  <p className="text-[10px] text-text-secondary font-medium">
                    Expires in{' '}
                    <span className="font-bold text-amber-400 font-mono">{countdown || '--:--'}</span>
                  </p>
                </div>

                {/* Insufficient balance warning */}
                {insufficientBalance && (
                  <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/20 rounded-xl p-3 relative z-10">
                    <AlertCircle size={14} className="text-red-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-red-400">
                      Insufficient NRT balance. Please top up your wallet before completing this payment.
                    </p>
                  </div>
                )}
                {insufficientBalance && (
                  <button onClick={() => navigate('/wallet/deposit')} className="btn btn-secondary w-full relative z-10">Top up wallet</button>
                )}
              </div>

              {/* Security badge */}
              <div className="flex items-center justify-center gap-2 text-text-secondary">
                <Shield size={12} className="text-accent-primary" />
                <p className="text-[10px]">You pay from your NetReward balance. The merchant never sees your account.</p>
              </div>

              {/* Actions */}
              <div className="space-y-3">
                <button
                  id="pay-authorize-btn"
                  onClick={handlePay}
                  disabled={insufficientBalance}
                  className="w-full py-4 bg-accent-primary text-primary-foreground font-bold rounded-2xl shadow-lg shadow-accent-primary/20 flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {biometricsEnabled && isBiometricSetup ? (
                    <>Confirm with Biometrics <Fingerprint size={18} /></>
                  ) : hasPin ? (
                    <>Confirm with PIN <ArrowRight size={18} /></>
                  ) : (
                    <>{session.checkout.billing_interval && autoRenew ? `Subscribe, pay every ${session.checkout.billing_interval}` : 'Pay now'} <ArrowRight size={18} /></>
                  )}
                </button>

                {biometricsEnabled && isBiometricSetup && hasPin && (
                  <button
                    onClick={() => setShowPin(true)}
                    className="w-full py-3 bg-bg-secondary text-text-primary font-bold rounded-2xl border border-glass-border"
                  >
                    Use PIN Instead
                  </button>
                )}

                <button
                  id="pay-cancel-btn"
                  onClick={handleCancel}
                  className="w-full py-3 text-sm text-text-secondary font-medium"
                >
                  Cancel & Go Back
                </button>
              </div>
            </motion.div>
          )}

          {/* ── Authenticating ── */}
          {step === 'authenticating' && (
            <motion.div
              key="auth"
              initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center gap-6 py-16 text-center"
            >
              <div className="relative w-24 h-24">
                <motion.div
                  animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.6, 0.3] }}
                  transition={{ repeat: Infinity, duration: 1.4 }}
                  className="absolute inset-0 rounded-full bg-accent-primary/20"
                />
                <div className="absolute inset-0 flex items-center justify-center text-accent-primary">
                  {biometricsEnabled && isBiometricSetup
                    ? <Fingerprint size={48} className="animate-pulse" />
                    : <Loader2 size={48} className="animate-spin opacity-60" />}
                </div>
              </div>
              <div>
                <h2 className="text-xl font-bold mb-1">Processing</h2>
                <p className="text-text-secondary text-sm">Authorizing your transaction…</p>
              </div>
            </motion.div>
          )}

          {/* ── Success ── */}
          {step === 'success' && session && (
            <motion.div
              key="success"
              initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center gap-5 py-12 text-center"
            >
              <motion.div
                initial={{ scale: 0 }} animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 200, damping: 15, delay: 0.1 }}
                className="w-28 h-28 bg-emerald-500/10 rounded-full flex items-center justify-center border-4 border-emerald-500/30"
              >
                <CheckCircle2 size={56} className="text-emerald-400" />
              </motion.div>

              <div className="space-y-1">
                <h2 className="text-2xl font-bold">Payment Sent!</h2>
                <p className="text-text-secondary text-sm">
                  You paid <span className="font-bold text-text-primary"><NrtAmount value={session.amountNrt} /></span>{' '}
                  to {session.merchantName}
                </p>
              </div>

              {session.successUrl ? (
                <div className="space-y-2 w-full">
                  <p className="text-xs text-text-secondary">Redirecting you back…</p>
                  <div className="w-full bg-bg-secondary rounded-full h-1 overflow-hidden">
                    <motion.div
                      className="h-full bg-accent-primary"
                      initial={{ width: 0 }} animate={{ width: '100%' }}
                      transition={{ duration: 3, ease: 'linear' }}
                    />
                  </div>
                  <button
                    onClick={() => { window.location.href = session.successUrl!; }}
                    className="w-full py-3 bg-bg-secondary text-text-primary font-bold rounded-xl border border-glass-border flex items-center justify-center gap-2"
                  >
                    Return Now <ExternalLink size={14} />
                  </button>
                </div>
              ) : (
                <div className="w-full space-y-3">
                  <button
                    onClick={() => navigate('/transactions')}
                    className="w-full py-4 bg-bg-secondary text-text-primary font-bold rounded-xl border border-glass-border"
                  >
                    View Receipt
                  </button>
                  <button
                    onClick={() => navigate('/')}
                    className="w-full py-4 bg-accent-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-accent-primary/20"
                  >
                    Back to Home
                  </button>
                </div>
              )}
            </motion.div>
          )}

          {/* ── Failed ── */}
          {step === 'failed' && (
            <motion.div
              key="failed"
              initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center gap-5 py-12 text-center"
            >
              <div className="w-24 h-24 bg-red-500/10 rounded-full flex items-center justify-center border-4 border-red-500/20">
                <XCircle size={50} className="text-red-500" />
              </div>
              <div className="space-y-1">
                <h2 className="text-2xl font-bold">Payment Failed</h2>
                <p className="text-sm text-text-secondary leading-relaxed max-w-xs mx-auto">
                  {errorMsg || 'Something went wrong. Please try again.'}
                </p>
              </div>
              <div className="w-full space-y-3">
                <button
                  onClick={loadSession}
                  className="w-full py-4 bg-accent-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-accent-primary/20"
                >
                  Try Again
                </button>
                {session?.cancelUrl && (
                  <button
                    onClick={() => { window.location.href = session.cancelUrl!; }}
                    className="w-full py-3 bg-bg-secondary text-text-primary font-bold rounded-xl border border-glass-border flex items-center justify-center gap-2"
                  >
                    Return to Merchant <ExternalLink size={14} />
                  </button>
                )}
                <button
                  onClick={handleCancel}
                  className="w-full py-3 text-sm text-text-secondary font-medium"
                >
                  Cancel & Go Back
                </button>
              </div>
            </motion.div>
          )}

          {/* ── Expired ── */}
          {step === 'expired' && (
            <motion.div
              key="expired"
              initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
              className="glass rounded-3xl border border-amber-500/20 p-8 text-center space-y-4"
            >
              <div className="w-16 h-16 bg-amber-500/10 rounded-full flex items-center justify-center mx-auto">
                <AlertCircle size={32} className="text-amber-400" />
              </div>
              <div>
                <h2 className="text-xl font-bold mb-1">Link Expired</h2>
                <p className="text-sm text-text-secondary">
                  This payment request has expired. Ask the merchant to generate a new one.
                </p>
              </div>
              <button
                onClick={() => {
                  if (window.history.length > 1) {
                    navigate(-1);
                  } else {
                    navigate('/');
                  }
                }}
                className="w-full py-3 bg-bg-secondary text-text-primary font-bold rounded-xl border border-glass-border flex items-center justify-center gap-2 hover:bg-glass-bg transition-colors"
              >
                <ChevronLeft size={16} /> Go Back
              </button>
            </motion.div>
          )}

          {/* ── Not found ── */}
          {step === 'not_found' && (
            <motion.div
              key="notfound"
              initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
              className="glass rounded-3xl border border-glass-border p-8 text-center space-y-4"
            >
              <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto">
                <XCircle size={32} className="text-red-400" />
              </div>
              <div>
                <h2 className="text-xl font-bold mb-1">Payment Not Found</h2>
                <p className="text-sm text-text-secondary">
                  This payment link is invalid, already completed, or no longer exists.
                </p>
              </div>
              <button onClick={() => navigate('/')} className="w-full py-3 bg-bg-secondary text-text-primary font-bold rounded-xl border border-glass-border">
                Go to home
              </button>
            </motion.div>
          )}

        </AnimatePresence>
      </div>

      {/* PIN + Biometric modals */}
      <PinEntryModal
        isOpen={showPin}
        onClose={() => setShowPin(false)}
        onSuccess={() => { setShowPin(false); executePayment(); }}
        title="Confirm Payment"
        description="Enter your PIN to authorize this transaction"
      />
      <BiometricPromptModal
        isOpen={showBiometric}
        onClose={() => setShowBiometric(false)}
        onSuccess={() => { setShowBiometric(false); executePayment(); }}
        title="Confirm Payment"
        description="Verify to approve this transaction"
      />
    </div>
  );
}
