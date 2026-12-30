import { errors } from '@/lib/errors'; // first, so it also sees errors while the app starts
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './index.css';
import App from './App';
import { Language, prepareLanguage } from '@/i18n/Language';
import { translateDates } from '@/lib/i18n';
import { upgradeOldPin } from '@/stores/useSecurityStore';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1, // supabase-js already tries a lost connection again by itself
    },
  },
});

const isElectron = window.navigator.userAgent.toLowerCase().includes('electron') || window.location.protocol === 'file:';
const Router = isElectron ? HashRouter : BrowserRouter;

// The browser keeps the app for fast and offline starts. The desktop app has its files on disk already.
if (!isElectron) void import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }));

translateDates();
void Promise.all([upgradeOldPin(), prepareLanguage()]).then(() => createRoot(document.getElementById('root')!, {
  // Nothing caught it, so the whole app is gone from the screen.
  onUncaughtError: (error, info) => { console.error(error); errors.report(error, 'crash', info.componentStack); },
}).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Router>
        <Language><App /></Language>
      </Router>
    </QueryClientProvider>
  </StrictMode>
));
