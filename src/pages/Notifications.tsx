import { useState } from 'react';
import { ArrowLeft, Bell, ChevronRight, CreditCard, MessageCircle, Package, ShieldAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useNotificationStore, type Notification } from '@/stores/useNotificationStore';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState';

const ICON = { payment: CreditCard, campaign: Package, p2p: MessageCircle, system: ShieldAlert };
const KINDS = [['all', 'All'], ['payment', 'Payments'], ['campaign', 'Campaigns'], ['p2p', 'P2P'], ['system', 'Account']] as const;
const PAGE = 30;

export default function Notifications() {
  usePageTitle('Notifications');
  const navigate = useNavigate();
  const { notifications, unreadCount, isLoading, error, markAsRead, markAllAsRead } = useNotificationStore();
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>('all');
  const [shown, setShown] = useState(PAGE);
  const list = notifications.filter(n => kind === 'all' || n.type === kind);

  const open = (n: Notification) => { if (!n.is_read) void markAsRead(n.id); if (n.link) navigate(n.link); };

  return (
    <div className="space-y-4 p-4 pt-8 pb-24">
      <header className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} aria-label="Back" className="w-11 h-11 rounded-xl glass flex items-center justify-center"><ArrowLeft size={20} /></button>
        <h1 className="text-xl font-bold flex-1">Notifications</h1>
        {unreadCount > 0 && <button onClick={() => void markAllAsRead()} className="text-sm font-bold text-accent-primary min-h-11 px-2">Mark all as read</button>}
      </header>

      <div className="flex gap-2 overflow-x-auto scrollbar-hide" role="group" aria-label="Show">
        {KINDS.map(([id, label]) => (
          <button key={id} onClick={() => { setKind(id); setShown(PAGE); }} aria-pressed={kind === id}
            className={`px-4 min-h-10 rounded-full text-sm font-semibold whitespace-nowrap border ${kind === id ? 'bg-accent-primary text-white border-accent-primary' : 'bg-bg-secondary border-glass-border text-text-secondary'}`}>{label}</button>
        ))}
      </div>

      {isLoading && !notifications.length ? [1, 2, 3].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)
        : error && !notifications.length ? <p role="alert" className="py-12 text-center text-sm text-text-secondary">Your notifications could not be loaded.</p>
        : !list.length ? <EmptyState icon={<Bell size={28} />} title="Nothing here yet" message="News about your campaigns, payments and account shows up here." />
        : (
          <ul className="glass rounded-2xl divide-y divide-glass-border overflow-hidden">
            {list.slice(0, shown).map(n => {
              const Icon = ICON[n.type] || Bell;
              return (
                <li key={n.id}>
                  <button onClick={() => open(n)} className={`w-full p-4 flex gap-3 text-left hover:bg-bg-secondary ${n.is_read ? '' : 'bg-accent-primary/5'}`}>
                    <span className="w-10 h-10 rounded-xl bg-bg-secondary flex items-center justify-center shrink-0 text-accent-primary"><Icon size={18} /></span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-bold">{!n.is_read && <><span className="inline-block w-2 h-2 rounded-full bg-accent-primary mr-2" /><span className="sr-only">New: </span></>}{n.title}</span>
                      <span className="block text-sm text-text-secondary mt-0.5 break-words">{n.message}</span>
                      <span className="block text-xs text-text-secondary mt-1">{new Date(n.created_at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                    </span>
                    {n.link && <ChevronRight size={18} className="text-text-secondary shrink-0 self-center" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      {list.length > shown && <button onClick={() => setShown(shown + PAGE)} className="w-full min-h-12 rounded-xl border border-glass-border bg-bg-secondary text-sm font-bold">Show more</button>}
    </div>
  );
}
