import PageErrorBoundary from '@/components/ui/PageErrorBoundary';
import { sendRememberedCode } from '@/lib/cameFrom';
import { Suspense, useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { lazyPage } from '@/lib/lazyPage';
import { rememberPage, takeRememberedPage } from '@/lib/returnTo';
import PageSkeleton from '@/components/PageSkeleton';
import ConfirmHost from '@/components/ui/ConfirmHost';
import FinishSignup from '@/components/FinishSignup';
import { madeWithSocial } from '@/lib/socialSignIn';
import { rememberReferral, sendRememberedReferral } from '@/lib/referral';
import { useToastStore } from '@/stores/useToastStore';
import { Routes, Route, Link, useLocation, Navigate, useNavigate, useNavigationType } from 'react-router-dom';
import { Home, Target, Settings as SettingsIcon, Smartphone, Wallet, FileText, Link2, Megaphone } from 'lucide-react';

import ToastContainer from '@/components/ui/ToastContainer';
import NrtLoader from '@/components/ui/NrtLoader';
import AppLock from '@/components/ui/AppLock';
import NetworkStatusManager from '@/components/NetworkStatusManager';
import ServerNotice from '@/components/ServerNotice';
import { useServerState } from '@/lib/serverState';
import ThemeManager from '@/components/ThemeManager';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSpStore } from '@/stores/useSpStore';
import { useStoreStore } from '@/stores/useStoreStore';
import { useIspStore } from '@/stores/useIspStore';
import { useSystemStore } from '@/stores/useSystemStore';
import { useSecurityStore } from '@/stores/useSecurityStore';
import { useWalletAutomation } from '@/hooks/useWalletAutomation';
import { useDeviceManager } from '@/hooks/useDeviceManager';
import { useLiveData } from '@/hooks/useLiveData';
import { useDesktopIntegration } from '@/hooks/useDesktopIntegration';
import { supabase } from '@/lib/supabase';
import { onLive } from '@/lib/liveSync';



// Each page is its own file and loads when it is opened. The page that comes next is fetched while we check who is signed in.
const loadAuth = () => import('@/pages/Auth');
const loadHome = () => import('@/pages/UserHome');
void (Object.keys(localStorage).some((k) => /^sb-.*-auth-token/.test(k)) ? loadHome() : loadAuth()).catch(() => {});
const Auth = lazyPage(loadAuth);
const UserHome = lazyPage(loadHome);
const Campaigns = lazyPage(() => import('@/pages/Campaigns'));
const Notifications = lazyPage(() => import('@/pages/Notifications'));
const Devices = lazyPage(() => import('@/pages/Devices'));
const NotFound = lazyPage(() => import('@/pages/NotFound'));
const Onboarding = lazyPage(() => import('@/pages/Onboarding'));
const Settings = lazyPage(() => import('@/pages/Settings'));
const Support = lazyPage(() => import('@/pages/Support'));
const ReportsPage = lazyPage(() => import('@/pages/ReportsPage'));
const SpDashboard = lazyPage(() => import('@/pages/SpDashboard'));
const StoreDashboard = lazyPage(() => import('@/pages/StoreDashboard'));
const IspDashboard = lazyPage(() => import('@/pages/IspDashboard'));
const DeviceDetail = lazyPage(() => import('@/pages/DeviceDetail'));
const WalletPage = lazyPage(() => import('@/pages/WalletPage'));
const DepositHub = lazyPage(() => import('@/pages/DepositHub'));
const P2PFlow = lazyPage(() => import('@/pages/P2PFlow'));
const InstantPurchase = lazyPage(() => import('@/pages/InstantPurchase'));
const OPayReturn = lazyPage(() => import('@/pages/OPayReturn'));
const VerifiedExchanger = lazyPage(() => import('@/pages/VerifiedExchanger'));
const TransactionHistory = lazyPage(() => import('@/pages/TransactionHistory'));
const ScanToPay = lazyPage(() => import('@/pages/ScanToPay'));
const PaymentAuthorize = lazyPage(() => import('@/pages/PaymentAuthorize'));
const ConnectStart = lazyPage(() => import('@/pages/ConnectPage').then(m => ({ default: m.ConnectStart })));
const ConnectDone = lazyPage(() => import('@/pages/ConnectPage').then(m => ({ default: m.ConnectDone })));
const P2PMarketplace = lazyPage(() => import('@/pages/P2PMarketplace'));
const CreateP2POffer = lazyPage(() => import('@/pages/CreateP2POffer'));
const P2PPaymentAccounts = lazyPage(() => import('@/pages/P2PPaymentAccounts'));
const DisputeCenter = lazyPage(() => import('@/pages/DisputeCenter'));
const ManageSubscriptions = lazyPage(() => import('@/pages/ManageSubscriptions'));
const NrtWalletAddress = lazyPage(() => import('@/pages/NrtWalletAddress'));
const NrtTokenInfo = lazyPage(() => import('@/pages/NrtTokenInfo'));
const SdkDocumentation = lazyPage(() => import('@/pages/SdkDocumentation'));
const PaymentApiDocumentation = lazyPage(() => import('@/pages/PaymentApiDocumentation'));
const Guides = lazyPage(() => import('@/pages/Guides'));
const Referral = lazyPage(() => import('@/pages/Referral'));
const Leaderboard = lazyPage(() => import('@/pages/Leaderboard'));
const ProfileSettings = lazyPage(() => import('@/pages/ProfileSettings'));
const KYCVerification = lazyPage(() => import('@/pages/KYCVerification'));
const ResetPassword = lazyPage(() => import('@/pages/ResetPassword'));
const AdminLogin = lazyPage(() => import('@/pages/admin/AdminLogin'));
const SecuritySettings = lazyPage(() => import('@/pages/SecuritySettings'));
const NotificationSettings = lazyPage(() => import('@/pages/NotificationSettings'));
const PrivacySettings = lazyPage(() => import('@/pages/PrivacySettings'));
const TermsOfService = lazyPage(() => import('@/pages/TermsOfService'));
const PrivacyPolicyFull = lazyPage(() => import('@/pages/PrivacyPolicyFull'));
const AboutPage = lazyPage(() => import('@/pages/AboutPage'));
const PinSetupPage = lazyPage(() => import('@/pages/PinSetupPage'));
const GamingAccounts = lazyPage(() => import('@/pages/GamingAccounts'));
const CreateService = lazyPage(() => import('@/pages/CreateService'));
const CreateCampaign = lazyPage(() => import('@/pages/CreateCampaign'));
const CreateStoreCampaign = lazyPage(() => import('@/pages/CreateStoreCampaign'));
const CreateNetwork = lazyPage(() => import('@/pages/CreateNetwork'));
const CreateIspCampaign = lazyPage(() => import('@/pages/CreateIspCampaign'));
const EditService = lazyPage(() => import('@/pages/EditService'));
const EditCampaign = lazyPage(() => import('@/pages/EditCampaign'));
const EditNetwork = lazyPage(() => import('@/pages/EditNetwork'));
const EditIspCampaign = lazyPage(() => import('@/pages/EditIspCampaign'));
const CreateStoreService = lazyPage(() => import('@/pages/CreateStoreService'));
const AdminLayout = lazyPage(() => import('@/pages/admin/AdminLayout'));
const AdminDashboard = lazyPage(() => import('@/pages/admin/AdminDashboard'));
const AdminUsers = lazyPage(() => import('@/pages/admin/AdminUsers'));
const AdminRoles = lazyPage(() => import('@/pages/admin/AdminRoles'));
const AdminKYC = lazyPage(() => import('@/pages/admin/AdminKYC'));
const AdminTransactions = lazyPage(() => import('@/pages/admin/AdminTransactions'));
const AdminCheckout = lazyPage(() => import('@/pages/admin/AdminCheckout'));
const AdminEarnings = lazyPage(() => import('@/pages/admin/AdminEarnings'));
const AdminWallets = lazyPage(() => import('@/pages/admin/AdminWallets'));
const AdminWithdrawals = lazyPage(() => import('@/pages/admin/AdminWithdrawals'));
const AdminExchangers = lazyPage(() => import('@/pages/admin/AdminExchangers'));
const AdminPayments = lazyPage(() => import('@/pages/admin/AdminPayments'));
const AdminCampaigns = lazyPage(() => import('@/pages/admin/AdminCampaigns'));
const AdminServices = lazyPage(() => import('@/pages/admin/AdminServices'));
const AdminNetworks = lazyPage(() => import('@/pages/admin/AdminNetworks'));
const AdminDevices = lazyPage(() => import('@/pages/admin/AdminDevices'));
const AdminReferrals = lazyPage(() => import('@/pages/admin/AdminReferrals'));
const AdminLeaderboard = lazyPage(() => import('@/pages/admin/AdminLeaderboard'));
const AdminTracking = lazyPage(() => import('@/pages/admin/AdminTracking'));
const AdminRewardSettings = lazyPage(() => import('@/pages/admin/AdminRewardSettings'));
const AdminTokenConfig = lazyPage(() => import('@/pages/admin/AdminTokenConfig'));
const AdminTokenLaunch = lazyPage(() => import('@/pages/admin/AdminTokenLaunch'));
const AdminApiEndpoints = lazyPage(() => import('@/pages/admin/AdminApiEndpoints'));
const AdminP2P = lazyPage(() => import('@/pages/admin/AdminP2P'));
const AdminWaitlist = lazyPage(() => import('@/pages/admin/AdminWaitlist'));
const AdminSupport = lazyPage(() => import('@/pages/admin/AdminSupport'));
const TalkToUs = lazyPage(() => import('@/pages/TalkToUs'));
const GoTo = lazyPage(() => import('@/pages/TalkToUs').then((m) => ({ default: m.GoTo })));
const Unsubscribe = lazyPage(() => import('@/pages/TalkToUs').then((m) => ({ default: m.Unsubscribe })));
const AdminCRM = lazyPage(() => import('@/pages/admin/AdminCRM'));
const AdminSystem = lazyPage(() => import('@/pages/admin/AdminSystem'));
const AdminProfile = lazyPage(() => import('@/pages/admin/AdminProfile'));
const AdminTreasury = lazyPage(() => import('@/pages/admin/AdminTreasury'));
const AdminEarningTasks = lazyPage(() => import('@/pages/admin/AdminEarningTasks'));
const AdminBlog = lazyPage(() => import('@/pages/admin/AdminBlog'));
const EarningTasks = lazyPage(() => import('@/pages/EarningTasks'));
const InfluencerPosts = lazyPage(() => import('@/pages/InfluencerPosts'));
const InfluencerAccounts = lazyPage(() => import('@/pages/InfluencerAccounts'));
const StoreAppsPage = lazyPage(() => import('@/pages/StoreAppsPage'));
const MaintenanceScreen = lazyPage(() => import('@/components/MaintenanceScreen'));
const WalletLibraries = lazyPage(() => import('@/lib/walletPolyfills').then(() => import('@/components/SolanaProvider')).then(m => ({ default: m.SolanaProvider })));

function BottomNav() {
  const location = useLocation();
  const { active_role } = useAuthStore();

  // Hide BottomNav on full-screen creation flows and admin routes
  const isFullScreenFlow = 
    location.pathname.includes('/create-') || 
    location.pathname.includes('/create-network') || 
    location.pathname.includes('/create-isp-campaign') ||
    location.pathname.includes('/edit-service') ||
    location.pathname.includes('/edit-store-service') ||
    location.pathname.includes('/edit-campaign') ||
    location.pathname.includes('/edit-network') ||
    location.pathname.includes('/edit-isp-campaign') ||
    location.pathname === '/pay' ||
    location.pathname.startsWith('/connect/') ||
    location.pathname === '/store/apps';
  const isAdmin = location.pathname.startsWith('/admin');
  if (isFullScreenFlow || isAdmin) return null;

  // Influencer-specific nav
  const influencerNavItems = [
    { icon: Megaphone, label: 'Campaigns', to: '/earning-tasks' },
    { icon: FileText, label: 'Posts', to: '/influencer/posts' },
    { icon: Link2, label: 'Accounts', to: '/influencer/accounts' },
    { icon: Wallet, label: 'Wallet', to: '/wallet' },
    { icon: SettingsIcon, label: 'Settings', to: '/settings' },
  ];

  const defaultNavItems = [
    { icon: Home, label: 'Home', to: '/' },
    { icon: Target, label: 'Campaigns', to: '/campaigns' },
    { icon: Smartphone, label: 'Devices', to: '/devices' },
    { icon: Wallet, label: 'Wallet', to: '/wallet' },
    { icon: SettingsIcon, label: 'Settings', to: '/settings' },
  ];

  const navItems = active_role === 'influencer' ? influencerNavItems : defaultNavItems;

  return (
    <nav aria-label="Main" className="fixed bottom-0 start-0 end-0 glass border-t border-glass-border pb-safe z-40">
      <div className="flex justify-around items-center px-1 py-2 max-w-md mx-auto w-full">
        {navItems.map(({ icon: Icon, label, to }) => {
          const isActive = location.pathname === to || (to !== '/' && location.pathname.startsWith(to) && !location.pathname.includes('/create-'));
          return (
            <Link 
              key={label} 
              aria-current={isActive ? 'page' : undefined}

              to={to} 
              className={`flex flex-col items-center gap-1 px-1 py-2 min-w-11 rounded-lg transition-colors active:scale-95 ${
                isActive ? 'text-accent-primary' : 'text-text-secondary hover:text-accent-primary'
              }`}
            >
              <Icon size={22} strokeWidth={isActive ? 2.5 : 2} />
              <span className={`text-xs whitespace-nowrap ${isActive ? 'font-bold' : 'font-medium'}`}>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** Signed out: remember where the person was going, then ask them to sign in. */
function SignInFirst() {
  const { pathname, search, hash } = useLocation();
  rememberPage(pathname + search + hash);
  return <Navigate to={/^\/admin(\/|$)/.test(pathname) ? '/admin/login' : '/login'} replace />;
}

/** A new page starts at the top. Going back keeps the place where the person was. */
function useStartAtTop() {
  const { pathname } = useLocation();
  const how = useNavigationType();
  useEffect(() => { if (how !== 'POP') window.scrollTo(0, 0); }, [pathname, how]);
  return pathname;
}

function WalletAutomationManager() {
  useWalletAutomation();
  return null;
}

function DeviceAutomationManager() {
  useDeviceManager();
  return null;
}

// Before the router replaces the address.
rememberReferral();

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Shell />
      <ConfirmHost />
    </MotionConfig>
  );
}

function Shell() {
  const pathname = useStartAtTop();
  const { user, role, active_role, isOnboarded, isLoading, initialize: initAuth } = useAuthStore();
  const { initialize: initSp } = useSpStore();
  const { initialize: initIsp } = useIspStore();
  const { initialize: initStore } = useStoreStore();
  const { fetchSettings } = useSystemStore();
  const isLocked = useSecurityStore((state) => state.isLocked);
  const hasPin = useSecurityStore((state) => state.hasPin);
  const biometricsEnabled = useSecurityStore((state) => state.biometricsEnabled);
  const setIsLocked = useSecurityStore((state) => state.setIsLocked);
  const hasInitialized = useRef(false);
  const [isMaintenanceMode, setIsMaintenanceMode] = useState(false);
  const [signupChecked, setSignupChecked] = useState('');

  // Desktop Integration (Electron)
  const { isElectron, updaterState, installUpdate } = useDesktopIntegration();

  // Check maintenance mode from kv_settings
  useEffect(() => {
    const checkMaintenance = async () => {
      try {
        const { data } = await supabase.from('kv_settings').select('value').eq('key', 'maintenance_mode').single();
        setIsMaintenanceMode(data?.value === 'true');
      } catch { /* setting may not exist */ }
    };
    checkMaintenance();
    // Again every two minutes, and only while someone is looking.
    const id = setInterval(() => { if (!document.hidden) checkMaintenance(); }, 120_000);
    const off = onLive(['kv_settings'], checkMaintenance);
    return () => { clearInterval(id); off(); };
  }, []);
  useLiveData();
  const round = useServerState((s) => s.round);
  
  const navigate = useNavigate();

  // Handle Desktop Scan2Pay Deep Linking
  useEffect(() => {
    if (window.electronAPI?.onScan2Pay) {
      return window.electronAPI.onScan2Pay((sessionId) => {
        navigate(`/pay?session=${encodeURIComponent(sessionId)}`);
      });
    }
  }, [navigate]);

  useEffect(() => {
    if (!hasInitialized.current) {
      initAuth();
      fetchSettings();
      hasInitialized.current = true;
    }
  }, [initAuth, fetchSettings]);

  // Someone who came through an invite link: tell the server who invited them.
  const userId = user?.id;
  useEffect(() => {
    if (userId) void sendRememberedCode();
    if (userId) void sendRememberedReferral().then(m => { if (m) useToastStore.getState().showToast(m, 'success'); });
  }, [userId]);

  const profileReady = useAuthStore((s) => !!s.profile);
  useEffect(() => {
    if (!userId || !profileReady) return;
    const page = takeRememberedPage();
    // Admin pages open only for admins. Everybody else starts at their own home page.
    if (page && (active_role === 'admin' || !page.startsWith('/admin'))) navigate(page, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each sign-in
  }, [userId, profileReady, navigate]);

  // Lock the app initially if security is enabled and user is present
  const hasCheckedSecurity = useRef(false);
  useEffect(() => {
    if (user && !hasCheckedSecurity.current) {
      if (hasPin || biometricsEnabled) {
        setIsLocked(true);
      }
      hasCheckedSecurity.current = true;
    }
  }, [user, hasPin, biometricsEnabled, setIsLocked]);

  useEffect(() => {
    if (user && active_role === 'store') {
      initStore(user.id);
    } else if (user && active_role === 'sp') {
      initSp(user.id);
    } else if (user && active_role === 'isp') {
      initIsp(user.id);
    }
  }, [user, active_role, initSp, initIsp, initStore]);

  if (isLoading) {
    return <><ServerNotice /><NrtLoader message="Authenticating…" /></>;
  }

  // Pages that posts, campaigns and emails lead to. They work without an account, and also while the app is under maintenance.
  if (/^\/(talk-to-us|go\/|unsubscribe\/)/.test(pathname)) {
    return (
      <>
        <ToastContainer />
        <ThemeManager />
        <Suspense fallback={<NrtLoader />}>
          <Routes>
            <Route path="/talk-to-us" element={<TalkToUs />} />
            <Route path="/go/:code" element={<GoTo />} />
            <Route path="/unsubscribe/:token" element={<Unsubscribe />} />
          </Routes>
        </Suspense>
      </>
    );
  }

  // The welcome screens are for new people. Admin, password reset and help pages open directly.
  const skipsWelcome = /^\/(admin|reset-password|guides|documentation)(\/|$)/.test(pathname);
  if (!isOnboarded && !skipsWelcome) {
    return (
      <>
        <ToastContainer />
        <NetworkStatusManager />
        <ServerNotice />
        <ThemeManager />
        <Suspense fallback={<NrtLoader />}><Onboarding /></Suspense>
      </>
    );
  }

  if (!user) {
    return (
      <>
        <ToastContainer />
        <NetworkStatusManager />
        <ServerNotice />
        <ThemeManager />
        <Suspense fallback={<NrtLoader />}>
        <Routes>
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/login" element={<Auth />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/guides" element={<Guides />} />
          <Route path="/documentation/sdk" element={<SdkDocumentation />} />
          <Route path="/documentation/payment" element={<PaymentApiDocumentation />} />
          <Route path="*" element={<SignInFirst />} />
        </Routes>
        </Suspense>
      </>
    );
  }

  // If user is present and app is locked via PIN/Biometric, show LockScreen
  if (isLocked) {
    return (
      <>
        <ToastContainer />
        <NetworkStatusManager />
        <ServerNotice />
        <ThemeManager />
        <AppLock />
        <WalletAutomationManager />
        {role !== 'admin' && <DeviceAutomationManager />}
      </>
    );
  }

  // Show maintenance screen for non-admin users
  // Admin pages stay reachable, so an admin who is signed out can sign in and switch maintenance off. They check the role themselves.
  if (isMaintenanceMode && active_role !== 'admin' && !pathname.startsWith('/admin')) {
    return (
      <>
        <ToastContainer />
        <ThemeManager />
        <Suspense fallback={<NrtLoader />}><MaintenanceScreen /></Suspense>
      </>
    );
  }

  // Someone new who came with Google or Apple still has to choose a name, country and account type.
  if (madeWithSocial(user) && signupChecked !== user.id) {
    return (
      <>
        <ToastContainer />
        <ThemeManager />
        <FinishSignup onDone={() => setSignupChecked(user.id)} />
      </>
    );
  }

  // Determine Home component based on role
  const renderHome = () => {
    if (active_role === 'store') return <StoreDashboard />;
    if (active_role === 'sp') return <SpDashboard />;
    if (active_role === 'isp') return <IspDashboard />;
    if (active_role === 'influencer') return <Navigate to="/earning-tasks" replace />;
    return <UserHome />;
  };
  return (
      <div className={active_role === 'admin' ? "min-h-screen bg-bg-primary text-text-primary font-sans w-full selection:bg-accent-primary/20" : "min-h-screen bg-bg-primary text-text-primary font-sans max-w-md mx-auto w-full shadow-2xl relative overflow-x-hidden selection:bg-accent-primary/20"}>
        <ToastContainer />
        <NetworkStatusManager />
        <ServerNotice />
        <ThemeManager />
        <WalletAutomationManager />
        {active_role !== 'admin' && <DeviceAutomationManager />}

        {/* Desktop Updater Banner */}
        {isElectron && updaterState && updaterState.status !== 'error' && (
          <div className="bg-accent-primary text-white text-xs font-bold px-4 py-2 flex justify-between items-center z-50">
            <span>
              {updaterState.status === 'checking' && 'Checking for updates...'}
              {updaterState.status === 'downloading' && `Downloading update... ${Math.round(updaterState.progress || 0)}%`}
              {updaterState.status === 'ready' && `Update v${updaterState.version} ready!`}
            </span>
            {updaterState.status === 'ready' && (
              <button onClick={installUpdate} className="bg-white text-accent-primary px-3 py-1 rounded-md active:scale-95 transition-transform">
                Restart & Install
              </button>
            )}
          </div>
        )}
        
        {active_role === 'admin' ? (
          <PageErrorBoundary>
          <Suspense key={round} fallback={<PageSkeleton />}>
          <Routes>
            {/* Redirect root to admin dashboard */}
            <Route path="/" element={<Navigate to="/admin" replace />} />
            <Route path="/login" element={<Navigate to="/admin" replace />} />
            <Route path="/admin/login" element={<Navigate to="/admin" replace />} />
            
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminDashboard />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="audit" element={<Navigate to="/admin/system?tab=log" replace />} />
              <Route path="roles" element={<AdminRoles />} />
              <Route path="kyc" element={<AdminKYC />} />
              <Route path="transactions" element={<AdminTransactions />} />
              <Route path="checkout" element={<AdminCheckout />} />
              <Route path="earnings" element={<AdminEarnings />} />
              <Route path="wallets" element={<AdminWallets />} />
              <Route path="withdrawals" element={<AdminWithdrawals />} />
              <Route path="exchangers" element={<AdminExchangers />} />
              <Route path="payments" element={<AdminPayments />} />
              <Route path="campaigns" element={<AdminCampaigns />} />
              <Route path="blog" element={<AdminBlog />} />
              <Route path="waitlist" element={<AdminWaitlist />} />
              <Route path="earning-tasks" element={<AdminEarningTasks />} />
              <Route path="services" element={<AdminServices />} />
              <Route path="networks" element={<AdminNetworks />} />
              <Route path="devices" element={<AdminDevices />} />
              <Route path="tracking" element={<AdminTracking />} />
              <Route path="referrals" element={<AdminReferrals />} />
              <Route path="leaderboard" element={<AdminLeaderboard />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="config/rewards" element={<AdminRewardSettings />} />
              <Route path="config/token" element={<WalletLibraries><AdminTokenConfig /></WalletLibraries>} />
              <Route path="config/launch" element={<WalletLibraries><AdminTokenLaunch /></WalletLibraries>} />
              <Route path="config/api" element={<AdminApiEndpoints />} />
              <Route path="config/treasury" element={<AdminTreasury />} />
              <Route path="p2p" element={<AdminP2P />} />
              <Route path="support" element={<AdminSupport />} />
              <Route path="crm" element={<AdminCRM />} />
              <Route path="system" element={<AdminSystem />} />
              {/* Old addresses of the pages that are now one */}
              <Route path="system/health" element={<Navigate to="/admin/system?tab=health" replace />} />
              <Route path="system/ratelimit" element={<Navigate to="/admin/config/api" replace />} />
              <Route path="system/security" element={<Navigate to="/admin/system" replace />} />
              <Route path="system/ops" element={<Navigate to="/admin/system?tab=controls" replace />} />
              <Route path="system/backup" element={<Navigate to="/admin/system?tab=backup" replace />} />
              <Route path="profile" element={<AdminProfile />} />
              <Route path="settings" element={<Navigate to="/admin/profile" replace />} />
              <Route path="guides" element={<Guides />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
          </PageErrorBoundary>
        ) : (
          <>
            <PageErrorBoundary>
            <Suspense key={round} fallback={<PageSkeleton />}>
            <main key={pathname} className="page-in">
            <Routes>
              <Route path="/" element={renderHome()} />
              <Route path="/token-info" element={<NrtTokenInfo />} />
              <Route path="/guides" element={<Guides />} />
              <Route path="/documentation/sdk" element={<SdkDocumentation />} />
              <Route path="/documentation/payment" element={<PaymentApiDocumentation />} />
              <Route path="/campaigns" element={<Campaigns />} />
              <Route path="/campaigns/:campaignId" element={<Campaigns />} />
              <Route path="/notifications" element={<Notifications />} />
              <Route path="/campaigns/create-service" element={<CreateService />} />
              <Route path="/campaigns/create-store-service" element={<CreateStoreService />} />
              <Route path="/campaigns/edit-store-service/:serviceId" element={<CreateStoreService />} />
              <Route path="/campaigns/create-campaign" element={<CreateCampaign />} />
              <Route path="/campaigns/create-store" element={<CreateStoreCampaign />} />
              <Route path="/campaigns/create-network" element={<CreateNetwork />} />
              <Route path="/campaigns/create-isp-campaign" element={<CreateIspCampaign />} />
              <Route path="/campaigns/edit-service/:serviceId" element={<EditService />} />
              <Route path="/campaigns/edit-campaign/:campaignId" element={<EditCampaign />} />
              <Route path="/campaigns/edit-network/:networkId" element={<EditNetwork />} />
              <Route path="/campaigns/edit-isp-campaign/:campaignId" element={<EditIspCampaign />} />
              <Route path="/devices" element={<Devices />} />
              <Route path="/devices/:deviceId" element={<DeviceDetail />} />
              <Route path="/wallet" element={<WalletPage />} />
              <Route path="/wallet/deposit" element={<DepositHub />} />
              <Route path="/wallet/deposit/p2p" element={<P2PMarketplace />} />
              <Route path="/wallet/deposit/p2p/create" element={<CreateP2POffer />} />
              <Route path="/wallet/deposit/p2p/accounts" element={<P2PPaymentAccounts />} />
              <Route path="/wallet/deposit/p2p/flow" element={<P2PFlow />} />
              <Route path="/wallet/deposit/p2p/orders/:orderId" element={<P2PFlow />} />
              <Route path="/wallet/deposit/p2p/disputes" element={<DisputeCenter />} />
              <Route path="/wallet/deposit/p2p/my-offers" element={<P2PMarketplace />} />
              <Route path="/wallet/deposit/instant" element={<InstantPurchase />} />
              <Route path="/wallet/deposit/opay-return" element={<OPayReturn />} />
              <Route path="/wallet/deposit/callback/:gateway" element={<OPayReturn />} />
              <Route path="/wallet/deposit/exchanger" element={<VerifiedExchanger />} />
              <Route path="/wallet/deposit/address" element={<NrtWalletAddress />} />
              <Route path="/wallet/scan-to-pay" element={<ScanToPay />} />
              <Route path="/pay" element={<PaymentAuthorize />} />
              <Route path="/connect/done" element={<ConnectDone />} />
              <Route path="/connect/:kind/:id" element={<ConnectStart />} />
              <Route path="/wallet/referral" element={<Referral />} />
              <Route path="/leaderboard" element={<Leaderboard />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/settings/profile" element={<ProfileSettings />} />
              <Route path="/settings/kyc" element={<KYCVerification />} />
              <Route path="/settings/security" element={<SecuritySettings />} />
              <Route path="/settings/security/pin" element={<PinSetupPage />} />
              <Route path="/settings/notifications" element={<NotificationSettings />} />
              <Route path="/settings/privacy" element={<PrivacySettings />} />
              <Route path="/settings/privacy/terms" element={<TermsOfService />} />
              <Route path="/settings/privacy/full" element={<PrivacyPolicyFull />} />
              <Route path="/settings/my-accounts" element={<GamingAccounts />} />
              <Route path="/settings/gaming" element={<GamingAccounts />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/support" element={<Support />} />
              <Route path="/transactions" element={<TransactionHistory />} />
              <Route path="/earning-tasks" element={<EarningTasks />} />
              <Route path="/influencer/posts" element={<InfluencerPosts />} />
              <Route path="/influencer/accounts" element={<InfluencerAccounts />} />
              <Route path="/settings/subscriptions" element={<ManageSubscriptions />} />
              <Route path="/store/apps" element={<StoreAppsPage />} />
              <Route path="/login" element={<Navigate to="/" replace />} />
              <Route path="/join" element={<Navigate to="/" replace />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
            </main>
            </Suspense>
            </PageErrorBoundary>
            <BottomNav />
          </>
        )}
      </div>
  );
}

export default App;
