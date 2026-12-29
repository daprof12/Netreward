import type { ReactNode } from 'react';
import { Banknote, Bell, ChevronRight, ExternalLink, Gamepad2, Globe, LogOut, Moon, Shield, User, type LucideIcon } from 'lucide-react';
import { pressOnKey } from '@/lib/pressOnKey';
import { openWeb } from '@/lib/webApp';
import { useAuthStore } from '../stores/useAuthStore';
import { useTrackingStore } from '../stores/useTrackingStore';
import { useSettingsStore, type Currency, type Language, type Theme } from '../stores/useSettingsStore';
import { version } from '../../package.json';

const ROLES: Record<string, string> = { user: 'Standard user', sp: 'Service provider', isp: 'Internet provider', store: 'Store partner', influencer: 'Creator', admin: 'Admin' };

export default function SettingsPage() {
  const { profile, signOut } = useAuthStore();
  const { isTracking, toggleTracking } = useTrackingStore();
  const { theme, setTheme, language, setLanguage, currency, setCurrency } = useSettingsStore();
  const name = profile?.display_name || profile?.email?.split('@')[0] || 'You';

  const row = (Icon: LucideIcon, label: string, end: ReactNode) => <div className="item"><span className="dot"><Icon size={16} /></span><span className="grow">{label}</span>{end}</div>;
  const link = (Icon: LucideIcon, label: string, path: string) => <button className="item" onClick={() => openWeb(path)}><span className="dot"><Icon size={16} /></span><span className="grow">{label}</span><ChevronRight size={18} style={{ opacity: 0.5 }} /></button>;

  return (
    <div className="page fade-in">
      <h1 className="title">Settings</h1>
      <div className="glass card row">
        <div className="avatar" style={{ width: 56, height: 56, fontSize: 20 }}>{profile?.avatar_url ? <img src={profile.avatar_url} alt="" /> : name[0]}</div>
        <div className="grow"><p className="cut name" style={{ fontSize: 16, fontWeight: 700 }}>{name}</p><p className="muted cut">{profile?.email}</p></div>
        <span className="badge">{ROLES[profile?.active_role || profile?.role || 'user'] ?? 'Standard user'}</span>
      </div>

      <section><h2 className="group">Account</h2><div className="glass list">
        {link(User, 'Profile Information', '/settings/profile')}
        {link(Gamepad2, 'My Accounts', '/settings/gaming')}
        {link(ExternalLink, 'Open the web app', '/')}
      </div></section>

      <section><h2 className="group">Preferences</h2><div className="glass list">
        {row(Shield, 'Count my data', <div role="switch" aria-checked={isTracking} aria-label="Count my data" tabIndex={0} onKeyDown={pressOnKey} className={`toggle ${isTracking ? 'active' : ''}`} onClick={toggleTracking}><div className="toggle-dot" /></div>)}
        {row(Banknote, 'Default Currency', <select aria-label="Default Currency" value={currency} onChange={(e) => void setCurrency(e.target.value as Currency)}><option value="USD">USD ($)</option><option value="EUR">EUR (€)</option><option value="GBP">GBP (£)</option><option value="NGN">NGN (₦)</option></select>)}
        {row(Globe, 'Language', <select aria-label="Language" value={language} onChange={(e) => void setLanguage(e.target.value as Language)}><option value="en">English</option><option value="es">Español</option><option value="fr">Français</option></select>)}
        {row(Moon, 'Theme', <select aria-label="Theme" value={theme} onChange={(e) => void setTheme(e.target.value as Theme)}><option>System</option><option>Light</option><option>Dark</option></select>)}
        {link(Bell, 'Notifications', '/settings/notifications')}
      </div></section>

      <button className="btn-secondary bad" onClick={() => void signOut()}><LogOut size={16} /> Sign Out</button>
      <p className="muted" style={{ textAlign: 'center' }}>NetReward extension {version}</p>
    </div>
  );
}
