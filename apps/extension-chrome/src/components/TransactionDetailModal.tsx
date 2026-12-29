import { readableId, readableText } from '@/lib/readableId';
import { X, TrendingUp, ArrowDownToLine, TrendingDown, Gift, QrCode, Repeat, Coins, Lock, RefreshCw, AlertCircle } from 'lucide-react';
import { useMoney } from '@/lib/money';
import NrtAmount from '@/components/NrtAmount';

const TYPE_OPTIONS = [
  { value: 'reward', label: 'Rewards', icon: TrendingUp, color: 'var(--emerald)' },
  { value: 'deposit', label: 'Deposits', icon: ArrowDownToLine, color: 'var(--blue)' },
  { value: 'withdrawal', label: 'Withdrawals', icon: TrendingDown, color: 'var(--red)' },
  { value: 'referral_bonus', label: 'Referrals', icon: Gift, color: 'var(--amber)' },
  { value: 'scan2pay', label: 'Scan2Pay', icon: QrCode, color: 'var(--violet)' },
  { value: 'p2p', label: 'P2P', icon: Repeat, color: 'var(--blue)' },
  { value: 'cashback', label: 'Cashback', icon: Coins, color: 'var(--orange)' },
  { value: 'escrow_lock', label: 'Escrow', icon: Lock, color: 'var(--blue)' },
  { value: 'refund', label: 'Refund', icon: RefreshCw, color: 'var(--emerald)' },
  { value: 'fee', label: 'Fees', icon: AlertCircle, color: 'var(--text-secondary)' },
];

export function getTxMeta(type: string) {
  return TYPE_OPTIONS.find(o => o.value === type) ?? TYPE_OPTIONS[0];
}

function formatDate(dateStr: string) {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

  if (diffDays === 0) return `Today, ${time}`;
  if (diffDays === 1) return `Yesterday, ${time}`;
  return `${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${time}`;
}

interface Props {
  receipt: any;
  onClose: () => void;
}

export default function TransactionDetailModal({ receipt, onClose }: Props) {
  const money = useMoney();


  if (!receipt) return null;

  const m = getTxMeta(receipt.tx_type);
  const Icon = m.icon;
  const isPositive = receipt.amount > 0;
  
  const statusColors: Record<string, string> = {
    completed: 'var(--emerald)', pending: 'var(--amber)', failed: 'var(--red)',
    rejected: 'var(--text-secondary)', cancelled: 'var(--text-secondary)'
  };
  const stColor = statusColors[receipt.status || 'completed'] || 'var(--text-secondary)';

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0,0,0,0.6)', zIndex: 100,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px',
      overflowY: 'auto'
    }} onClick={onClose}>
      <div 
        className="glass fade-in"
        role="dialog" aria-modal="true" aria-label="Receipt"
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%', maxWidth: 340, borderRadius: 24, background: 'var(--bg-card)',
          display: 'flex', flexDirection: 'column',
          maxHeight: '100%', overflowY: 'auto'
        }}
      >
        <div style={{ alignItems: 'center', padding: '20px 16px', background: 'var(--bg-card)', borderBottom: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ width: 48, height: 48, borderRadius: 24, background: 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
            <Icon size={24} color={m.color} />
          </div>
          
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
              <h2 style={{ fontSize: 24, fontWeight: 900, color: isPositive ? 'var(--emerald)' : 'var(--text-primary)' }}>
                <NrtAmount value={receipt.amount} showSign />
              </h2>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', textAlign: 'center', marginTop: -16, marginBottom: 24 }}>
              {money(Math.abs(receipt.amount))}
            </p>

          <p style={{ fontSize: 13, color: 'var(--text-secondary)', textAlign: 'center', marginBottom: 12 }}>
            {readableText(receipt.description)}
          </p>

          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ padding: '3px 10px', borderRadius: 999, background: 'var(--bg-secondary)', color: m.color, fontSize: 10, fontWeight: 900, letterSpacing: 0.5 }}>
              {m.label}
            </div>
            <div style={{ padding: '3px 10px', borderRadius: 999, background: 'var(--bg-secondary)', color: stColor, fontSize: 10, fontWeight: 900, letterSpacing: 0.5, textTransform: 'uppercase' }}>
              {receipt.status || 'completed'}
            </div>
          </div>
        </div>

        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, background: 'var(--bg-secondary)' }}>
          {[
            { label: 'Transaction ID', value: readableId('TXN', receipt.id) },
            { label: 'Type', value: m.label },
            { label: 'Date & Time', value: formatDate(receipt.created_at) },
            { label: 'Status', value: (receipt.status || 'completed').charAt(0).toUpperCase() + (receipt.status || 'completed').slice(1) },
          ].map(({ label, value }) => (
            <div key={label} style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{label}</span>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)' }}>{value}</span>
            </div>
          ))}
        </div>

        <button 
          onClick={onClose}
          style={{
            padding: 12, borderTop: '1px solid var(--glass-border)',
            background: 'var(--bg-secondary)', color: 'var(--text-primary)',
            fontSize: 13, fontWeight: 700, cursor: 'pointer', border: 'none',
            borderBottomLeftRadius: 20, borderBottomRightRadius: 20
          }}
        >
          Close
        </button>
      </div>
    </div>
  );
}
