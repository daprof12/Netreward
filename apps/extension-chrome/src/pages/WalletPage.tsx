import { useState, useMemo, useEffect, useCallback } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, History, Loader2, QrCode, Search, Users, Wallet } from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { useMoney } from '@/lib/money';
import { openWeb } from '@/lib/webApp';
import { readableText } from '@/lib/readableId';
import NrtAmount from '@/components/NrtAmount';
import { useTrackingStore } from '../stores/useTrackingStore';
import { supabase } from '../lib/supabase';
import { useLive } from '../lib/liveSync';
import TransactionDetailModal, { getTxMeta } from '../components/TransactionDetailModal';

export default function WalletPage() {
  const { profile } = useAuthStore();
  const money = useMoney();
  const { nrtBalance, fetchDashboardData } = useTrackingStore();
  
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(0);
  const LIMIT = 20;

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [selectedTx, setSelectedTx] = useState<any | null>(null);

  const fetchTransactions = useCallback(async (pageIndex: number) => {
    if (!profile?.id) return;
    
    try {
      // First get wallet id
      const { data: walletData } = await supabase
        .from('wallets')
        .select('id')
        .eq('user_id', profile.id)
        .maybeSingle();
        
      if (!walletData?.id) {
        setLoading(false);
        return;
      }

      const { data } = await supabase
        .from('transactions')
        .select('*')
        .eq('wallet_id', walletData.id)
        .order('created_at', { ascending: false })
        .range(pageIndex * LIMIT, (pageIndex + 1) * LIMIT - 1);

      if (data) {
        if (data.length < LIMIT) setHasMore(false);
        setTransactions(prev => pageIndex === 0 ? data : [...prev, ...data]);
      }
    } catch (e) {
      console.error('Error fetching txs:', e);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [profile?.id]);

  useEffect(() => {
    fetchTransactions(0);
    if (profile?.id) {
      fetchDashboardData(profile.id);
    }
  }, [fetchTransactions, profile?.id, fetchDashboardData]);
  useLive(['transactions'], () => { setPage(0); setHasMore(true); void fetchTransactions(0); });

  const more = () => { setLoadingMore(true); setPage(page + 1); void fetchTransactions(page + 1); };

  // Get distinct transaction types
  const uniqueTypes = useMemo(() => {
    const types = new Set<string>();
    transactions.forEach(tx => types.add(tx.tx_type));
    return Array.from(types);
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter(tx => {
      const matchesSearch = (tx.description || '').toLowerCase().includes(searchQuery.toLowerCase());
      const matchesFilter = filterType === 'all' || tx.tx_type === filterType;
      return matchesSearch && matchesFilter;
    });
  }, [transactions, searchQuery, filterType]);

  return (
    <div className="page fade-in">
      <h1 className="title">Wallet</h1>
      <section className="balance">
        <Wallet size={140} strokeWidth={1} />
        <small>Total Balance</small>
        <strong><NrtAmount value={nrtBalance} /></strong>
        <small>{money(nrtBalance)}</small>
      </section>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
        {([[ArrowUpFromLine, 'Withdraw', '/wallet'], [ArrowDownToLine, 'Deposit', '/wallet/deposit'], [Users, 'Referral', '/wallet/referral'], [QrCode, 'Scan2Pay', '/wallet/scan-to-pay']] as const).map(([Icon, label, path]) => (
          <button key={label} className="glass tap" style={{ padding: '12px 4px', display: 'grid', justifyItems: 'center', gap: 8, fontSize: 12, fontWeight: 600 }} onClick={() => openWeb(path)}><span className="dot big accent"><Icon size={18} /></span>{label}</button>
        ))}
      </div>
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 className="section">Transaction History</h2>
        <div className="row" style={{ gap: 8 }}>
          <div className="search grow"><Search size={16} /><input className="input" aria-label="Search transactions" placeholder="Search..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} /></div>
          <select className="input" aria-label="Type" style={{ width: 120 }} value={filterType} onChange={(e) => setFilterType(e.target.value)}>
            <option value="all">All types</option>
            {uniqueTypes.map((type) => <option key={type} value={type}>{getTxMeta(type).label}</option>)}
          </select>
        </div>
        {loading ? <div className="empty" role="status"><Loader2 size={24} className="spin" />Loading…</div>
          : !filteredTransactions.length ? <div className="empty"><History size={32} />No transactions yet</div> : (
          <div className="glass list">
            {filteredTransactions.map((tx) => {
              const m = getTxMeta(tx.tx_type);
              return (
                <button key={tx.id} className="item" onClick={() => setSelectedTx(tx)}>
                  <span className="dot big" style={{ color: m.color }}><m.icon size={16} /></span>
                  <span className="grow"><span className="cut" style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>{readableText(tx.description) || m.label}</span>
                    <span className="muted">{new Date(tx.created_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span></span>
                  <b className={tx.amount > 0 ? 'good' : ''} style={{ fontSize: 14 }}><NrtAmount value={tx.amount} showSign /></b>
                </button>
              );
            })}
          </div>
        )}
        {hasMore && !loading && transactions.length > 0 && <button className="btn-secondary" disabled={loadingMore} onClick={more}>{loadingMore && <Loader2 size={16} className="spin" />} Show more</button>}
      </section>
      <TransactionDetailModal receipt={selectedTx} onClose={() => setSelectedTx(null)} />
    </div>
  );
}
