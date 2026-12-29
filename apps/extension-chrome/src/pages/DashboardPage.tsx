import { useEffect, useState } from 'react';
import { ArrowDownUp, Loader2, Megaphone, QrCode, Smartphone, Target, TrendingUp, Users, Wallet } from 'lucide-react';
import { pressOnKey } from '@/lib/pressOnKey';
import { openWeb } from '@/lib/webApp';
import { useMoney } from '@/lib/money';
import NrtAmount from '@/components/NrtAmount';
import type { Tab } from '../App';
import { useAuthStore } from '../stores/useAuthStore';
import { useTrackingStore } from '../stores/useTrackingStore';

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${parseFloat((bytes / 1024 ** i).toFixed(1))} ${['B', 'KB', 'MB', 'GB', 'TB'][i]}`;
}
const hour = new Date().getHours();
const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

export default function DashboardPage({ open }: { open: (tab: Tab) => void }) {
  const { profile } = useAuthStore();
  const t = useTrackingStore(), money = useMoney();
  const [claiming, setClaiming] = useState(false), [error, setError] = useState<string | null>(null);
  useEffect(() => { if (profile?.id) void t.fetchDashboardData(profile.id); }, [profile?.id]);
  const name = profile?.display_name || profile?.email?.split('@')[0] || 'You';
  const claim = async () => { setClaiming(true); setError(await t.claim(profile!.id)); setClaiming(false); };
  const white = { background: 'rgba(255,255,255,0.2)', borderColor: 'rgba(255,255,255,0.1)', color: '#fff' };

  return (
    <div className="page fade-in">
      <div className="between">
        <div className="grow"><p className="muted" style={{ fontSize: 14 }}>{greeting} 👋</p><h1 className="title cut name">{name}</h1></div>
        <button className="avatar" aria-label="Settings" onClick={() => open('settings')}>{profile?.avatar_url ? <img src={profile.avatar_url} alt="" /> : name[0]}</button>
      </div>

      <section className="balance">
        <Wallet size={140} strokeWidth={1} />
        <small>Total Balance</small>
        <strong><NrtAmount value={t.nrtBalance} /></strong>
        <small>{money(t.nrtBalance)}</small>
        <div className="row" style={{ marginTop: 20 }}>
          <button className="btn-secondary" style={white} onClick={() => open('wallet')}>View Wallet</button>
          <button className="btn-secondary" style={t.unclaimed > 0 ? { background: '#fff', color: '#6D28D9' } : white} disabled={claiming || t.unclaimed <= 0} onClick={() => void claim()}>
            {claiming ? <Loader2 size={16} className="spin" /> : t.unclaimed > 0 ? <span>Claim <NrtAmount value={t.unclaimed} hideUnit /></span> : 'Claim Rewards'}
          </button>
        </div>
      </section>
      {error && <p role="alert" className="note bad">{error}</p>}

      <section className="glass card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="between">
          <div><h2 className="section">This browser</h2><p className="muted">{t.isTracking ? 'Counting data for your campaigns' : 'Paused. You earn nothing here now.'}</p></div>
          <div role="switch" aria-checked={t.isTracking} aria-label="Count my data" tabIndex={0} onKeyDown={pressOnKey} className={`toggle ${t.isTracking ? 'active' : ''}`} onClick={t.toggleTracking}><div className="toggle-dot" /></div>
        </div>
        <div className="between" style={{ fontSize: 13, fontWeight: 600 }}>
          <span className="row" style={{ gap: 4 }}><ArrowDownUp size={14} className="accent" />{formatBytes(t.todayBytes)}</span>
          <span className="row accent" style={{ gap: 4 }}><TrendingUp size={14} /><NrtAmount value={t.todayNrtEarned} showSign /></span>
          <span className="muted">today, all devices</span>
        </div>
      </section>

      <div className="stats">
        <div className="glass"><p className="muted">Campaigns</p><strong>{t.activeCampaignCount}</strong></div>
        <div className="glass"><p className="muted">Earned</p><strong className="accent"><NrtAmount value={t.totalEarned >= 1 ? Math.round(t.totalEarned * 100) / 100 : t.totalEarned} hideUnit /></strong></div>
        <div className="glass"><p className="muted">Devices</p><strong>{t.deviceCount}</strong></div>
      </div>

      <section>
        <h2 className="section" style={{ marginBottom: 12 }}>Quick Actions</h2>
        <div className="glass list">
          {([
            [Target, 'Join a campaign', () => open('campaigns')], [Megaphone, 'Earn with posts', () => openWeb('/earning-tasks')], [Smartphone, 'My devices', () => openWeb('/devices')],
            [Users, 'Invite friends', () => openWeb('/wallet/referral')], [QrCode, 'Scan2Pay', () => openWeb('/wallet/scan-to-pay')],
          ] as const).map(([Icon, label, go]) => <button key={label} className="item" onClick={go}><span className="dot accent"><Icon size={16} /></span>{label}</button>)}
        </div>
      </section>
    </div>
  );
}
