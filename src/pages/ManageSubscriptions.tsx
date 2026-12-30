import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, CreditCard, History, Store, Users } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { usePageTitle } from '@/hooks/usePageTitle';
import { subscriptionState, useSubscriptions, type Subscription } from '@/hooks/useSubscriptions';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { confirmAction } from '@/lib/confirm';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState';
import NrtAmount from '@/components/ui/NrtAmount';
import { Button } from '@/components/ui/Button';

const TONE = { good: 'bg-green-500/10 text-green-500', warn: 'bg-orange-500/10 text-orange-500', off: 'bg-bg-secondary text-text-secondary' };
const day = (d: string) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

export default function ManageSubscriptions() {
  usePageTitle('Subscriptions');
  const navigate = useNavigate();
  const role = useAuthStore((s) => s.active_role);
  const sells = role === 'sp' || role === 'isp' || role === 'store';
  const [view, setView] = useState<'mine' | 'customers'>(sells ? 'customers' : 'mine');
  const { subscriptions, loading, error, refresh, cancel, resume } = useSubscriptions(view);
  const { showToast } = useToastStore();
  const [busy, setBusy] = useState('');

  const running = useMemo(() => subscriptions.filter((s) => s.auto_renew && s.status !== 'cancelled'), [subscriptions]);
  const monthly = running.reduce((n, s) => n + s.amount_nrt * (s.billing_interval === 'week' ? 52 / 12 : s.billing_interval === 'year' ? 1 / 12 : 1), 0);

  const run = async (s: Subscription, stop: boolean) => {
    const pays = !stop && new Date(s.next_renewal_at).getTime() <= Date.now();
    const yes = await confirmAction(stop
      ? { title: `Cancel ${s.merchant_name}?`, message: `You won't be charged again. What you paid for stays yours until ${day(s.next_renewal_at)}.`, confirmLabel: 'Cancel subscription', cancelLabel: 'Keep it', danger: true }
      : { title: `Resume ${s.merchant_name}?`, message: pays ? 'You pay for a new period now, and then automatically.' : 'You pay nothing now. It renews automatically again.',
          details: [['Price', `${s.amount_nrt} NRT every ${s.billing_interval}`], ['First payment', pays ? 'Now' : day(s.next_renewal_at)]], confirmLabel: pays ? 'Pay and resume' : 'Resume' });
    if (!yes) return;
    setBusy(s.id);
    try {
      const result = await (stop ? cancel : resume)(s.id);
      showToast(stop ? 'Cancelled. You will not be charged again.' : result === 'paid' ? 'Paid. Your subscription is active.' : 'Your subscription renews again.', 'success');
    } catch (e: any) { showToast(e.message || 'That did not work. Try again.', 'danger'); }
    finally { setBusy(''); }
  };

  return (
    <div className="space-y-5 pb-28 p-4 pt-8 min-h-screen">
      <header className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} aria-label="Back" className="w-11 h-11 rounded-xl glass flex items-center justify-center"><ArrowLeft size={20} /></button>
        <h1 className="text-2xl font-bold tracking-tight">Subscriptions</h1>
      </header>

      {sells && (
        <div role="tablist" className="flex gap-1 p-1 bg-bg-secondary rounded-xl">
          {([['customers', 'My customers'], ['mine', 'What I pay for']] as const).map(([key, label]) => (
            <button key={key} role="tab" aria-selected={view === key} onClick={() => setView(key)}
              className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition-colors ${view === key ? 'bg-bg-card shadow text-text-primary' : 'text-text-secondary'}`}>{label}</button>
          ))}
        </div>
      )}

      {!loading && !error && subscriptions.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          <div className="glass rounded-2xl p-4"><p className="text-xs text-text-secondary">{view === 'mine' ? 'Renewing' : 'Paying customers'}</p><p className="text-2xl font-black mt-1">{running.length}</p></div>
          <div className="glass rounded-2xl p-4"><p className="text-xs text-text-secondary">{view === 'mine' ? 'Per month, about' : 'Income per month, about'}</p><p className="text-lg font-black mt-1 text-accent-primary"><NrtAmount value={monthly} /></p></div>
        </div>
      )}

      {loading ? [1, 2, 3].map((i) => <Skeleton key={i} className="h-40 w-full rounded-2xl" />)
        : error ? <EmptyState icon={<CreditCard size={28} />} title="Something went wrong" message={error} action={{ label: 'Try again', onClick: refresh }} />
        : subscriptions.length === 0 ? (view === 'mine'
          ? <EmptyState icon={<CreditCard size={28} />} title="No subscriptions" message="When you subscribe to a service with NRT, you can see the next payment here and cancel at any time." />
          : <EmptyState icon={<Users size={28} />} title="No subscribers yet" message="Create a checkout with is_subscription to let customers pay every week, month or year." action={{ label: 'Read how', onClick: () => navigate('/documentation/payment') }} />)
        : (
          <ul className="space-y-4">
            <AnimatePresence initial={false}>
              {subscriptions.map((s) => {
                const state = subscriptionState(s);
                const renews = s.auto_renew && s.status !== 'cancelled';
                return (
                  <motion.li key={s.id} layout="position" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="glass p-5 rounded-2xl space-y-4">
                    <div className="flex items-start gap-3">
                      {s.merchant_logo ? <img src={s.merchant_logo} alt="" loading="lazy" className="w-12 h-12 rounded-xl object-cover" />
                        : <div className="w-12 h-12 shrink-0 rounded-xl bg-accent-primary/10 text-accent-primary flex items-center justify-center"><Store size={24} /></div>}
                      <div className="min-w-0 flex-1">
                        <h2 className="font-bold truncate">{s.merchant_name}</h2>
                        <p className="text-xs text-text-secondary truncate">{view === 'mine' ? s.description || s.category : `Customer ${s.user_id.slice(-6).toUpperCase()}`}</p>
                      </div>
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-full shrink-0 ${TONE[state.tone]}`}>{state.label}</span>
                    </div>
                    <div className="flex items-end justify-between gap-3 text-sm">
                      <p className="text-text-secondary">{state.date}</p>
                      <p className="text-right font-black"><NrtAmount value={s.amount_nrt} /> <span className="font-medium text-text-secondary">/ {s.billing_interval}</span></p>
                    </div>
                    {view === 'mine' && (
                      <div className="flex gap-3">
                        <Link to={`/transactions?merchant=${s.merchant_id}`} className="btn btn-secondary flex-1"><History size={16} /> Payments</Link>
                        {renews ? <Button disabled={busy === s.id} onClick={() => run(s, true)} variant="secondary" className="flex-1 text-red-500">Cancel</Button>
                          : s.session_id && <Button disabled={busy === s.id} onClick={() => run(s, false)} className="flex-1">Resume</Button>}
                      </div>
                    )}
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
    </div>
  );
}
