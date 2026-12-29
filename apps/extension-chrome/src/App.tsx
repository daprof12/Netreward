import { useState, useEffect } from 'react';
import { Home, Target, Settings, Wallet } from 'lucide-react';
import { useAuthStore } from './stores/useAuthStore';
import { useSettingsStore } from './stores/useSettingsStore';
import { useTrackingStore } from './stores/useTrackingStore';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import CampaignsPage from './pages/CampaignsPage';
import WalletPage from './pages/WalletPage';
import SettingsPage from './pages/SettingsPage';
import OnboardingPage from './pages/OnboardingPage';
import Scan2PayConfirmation from './pages/Scan2PayConfirmation';
import { useLiveData } from './hooks/useLiveData';
import NrtLogo from './components/NrtLogo';

export type Tab = 'home' | 'campaigns' | 'wallet' | 'settings';
const TABS = [
  { id: 'home', icon: Home, label: 'Home' },
  { id: 'campaigns', icon: Target, label: 'Campaigns' },
  { id: 'wallet', icon: Wallet, label: 'Wallet' },
  { id: 'settings', icon: Settings, label: 'Settings' },
] as const;

export default function App() {
  const { profile, isLoading, isAuthenticated, initialize, hasCompletedOnboarding } = useAuthStore();
  const { initializeSettings } = useSettingsStore();
  const asked = new URLSearchParams(window.location.search);
  const [activeTab, setActiveTab] = useState<Tab>(TABS.find((t) => t.id === asked.get('tab'))?.id ?? 'home');

  useEffect(() => {
    // The saved theme first, so the account's choice is not overwritten by it later.
    void initializeSettings().then(initialize);
    void useTrackingStore.getState().loadTracking();
  }, []);
  useLiveData();

  if (isLoading) {
    return (
      <div className="app" style={{ alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <NrtLogo size={64} animate="loop" />
        <p role="status" className="muted">Loading…</p>
      </div>
    );
  }
  if (!isAuthenticated || !profile) return <div className="app"><div className="scroll"><LoginPage /></div></div>;
  if (asked.get('scan2pay') === 'true') return <Scan2PayConfirmation />;
  if (!hasCompletedOnboarding) return <OnboardingPage />;

  return (
    <div className="app">
      <main className="scroll" key={activeTab}>
        {activeTab === 'home' && <DashboardPage open={setActiveTab} />}
        {activeTab === 'campaigns' && <CampaignsPage />}
        {activeTab === 'wallet' && <WalletPage />}
        {activeTab === 'settings' && <SettingsPage />}
      </main>
      <nav className="nav" aria-label="Main">
        {TABS.map(({ id, icon: Icon, label }) => (
          <button key={id} aria-current={activeTab === id ? 'page' : undefined} onClick={() => setActiveTab(id)}>
            <Icon size={22} strokeWidth={activeTab === id ? 2.5 : 2} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
