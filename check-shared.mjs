// These files must be the same in every app. `node check-shared.mjs` compares them, `node check-shared.mjs --copy` copies the web version.
import fs from 'node:fs';
const both = ['errorReport', 'liveSync', 'designTokens', 'links'], ext = ['gameIds', 'formatNrt'], phone = ['creatorTasks', 'legal', 'paymentDocs', 'merchantWebhooks', 'platformConstants'];
// Hooks, stores and other logic that the web and the phone app share. What only a browser or only a phone can do is in
// lib/platform.ts, lib/storage.ts, lib/biometrics.ts, lib/supabase.ts and lib/errors.ts: the same names, but each app has its own version.
const app = {
  lib: ['campaignEnd', 'checkout', 'confirm', 'countries', 'deviceRules', 'guides', 'identity', 'kycUtils', 'leaderboard', 'partnerReporting', 'providerKeys', 'readableId', 'reportCsv', 'formatNrt', 'i18n', 'region'],
  hooks: ['useAdminDevices', 'useCampaignAnalytics', 'useCampaigns', 'useDeviceAnalytics', 'useDeviceManager', 'useDevices', 'useDisputes', 'useGettingStarted', 'useLiveData', 'usePageTitle', 'usePaymentsTo', 'useProfile', 'useReferrals', 'useRewardEngine', 'useSocialSignIn', 'useSubscriptions', 'useSupportTickets', 'useTelemetry', 'useTokenPrice', 'useTransactions', 'useWallet', 'useWithdrawals'],
  stores: ['useAnalyticsStore', 'useCurrencyStore', 'useDisputeStore', 'useFormStore', 'useIspStore', 'useNotificationStore', 'useP2PStore', 'useRegionStore', 'useSpStore', 'useStoreStore', 'useSystemStore', 'useThemeStore', 'useToastStore', 'useWalletStore'],
};
const shared = Object.fromEntries([...both, ...ext, ...phone].map((n) => [`src/lib/${n}.ts`, [...(ext.includes(n) ? [] : ['mobile']), ...(both.includes(n) || ext.includes(n) ? ['extension-chrome'] : [])].map((app) => `apps/${app}/src/lib/${n}.ts`)]));
for (const [dir, names] of Object.entries(app)) for (const n of names) (shared[`src/${dir}/${n}.ts`] ??= []).push(`apps/mobile/src/${dir}/${n}.ts`);
if (fs.existsSync('apps/landing/src/lib')) shared['src/lib/errorReport.ts'].push('apps/landing/src/lib/errorReport.ts'); // the landing page is not in git
for (const n of ['lib/i18n.ts', 'lib/region.ts', 'i18n/jsx-runtime.ts', 'i18n/jsx-dev-runtime.ts']) for (const a of ['landing', 'extension-chrome']) if (fs.existsSync(`apps/${a}/src/lib`)) (shared[`src/${n}`] ??= []).push(`apps/${a}/src/${n}`);
if (fs.existsSync('apps/landing/src/lib')) shared['apps/landing/src/lib/language.tsx'] = ['apps/extension-chrome/src/lib/language.tsx'];
let bad = 0;
for (const [from, all] of Object.entries(shared)) for (const to of all) {
  if (process.argv.includes('--copy')) fs.copyFileSync(from, to);
  else if (!fs.existsSync(to) || fs.readFileSync(from, 'utf8').replace(/\r/g, '') !== fs.readFileSync(to, 'utf8').replace(/\r/g, '')) { bad++; console.log(`${to} is not the same as ${from}`); }
}
// The web and the extension have the colours in their css.
const { tokens, uses } = await import('./src/lib/designTokens.ts').catch(() => ({})); // needs Node 22.18 or later
if (tokens) for (const [file, dark] of [['src/index.css', '.dark'], ['apps/extension-chrome/src/index.css', "[data-theme='dark']"]]) {
  const css = fs.readFileSync(file, 'utf8'), same = (v) => v.toLowerCase().replace(/\s/g, '');
  for (const [mode, start] of [['light', ':root {'], ['dark', dark + ' {']]) {
    const block = css.slice(css.indexOf('\n' + start) + 1).split('\n}')[0];
    const want = { ...tokens[mode], ...(file.startsWith('apps') ? { 'accent-text': uses[mode].accentText, 'accent-fill': uses[mode].accentFill, emerald: uses[mode].emerald, amber: uses[mode].amber, orange: uses[mode].orange, red: uses[mode].red, blue: uses[mode].blue, violet: uses[mode].violet } : {}) };
    for (const [name, value] of Object.entries(want)) { const now = block.match(new RegExp('--' + name + ':\\s*([^;]+);'))?.[1]; if (!now || same(now) !== same(value)) { bad++; console.log(`${file} (${mode}): --${name} is ${now}, the design has ${value}`); } }
  }
}
console.log(bad ? 'Run: node check-shared.mjs --copy' : 'Shared files are the same.'); process.exit(bad ? 1 : 0);
