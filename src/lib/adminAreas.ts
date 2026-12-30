/** The areas an admin role can have. The database enforces them: security-fixes/31_admin_role_limits.sql has the same keys. */
export const ADMIN_AREAS: { title: string; items: [key: string, label: string, what: string][] }[] = [
  { title: 'People', items: [
    ['users', 'Users', 'Accounts: edit, suspend, delete'],
    ['kyc', 'Identity checks', 'Read documents, approve or refuse'],
    ['support', 'Support tickets', 'Read and answer'],
    ['crm', 'CRM and marketing', 'Contacts, messages, templates'],
  ] },
  { title: 'Money', items: [
    ['overview', 'Dashboard figures', 'Totals for the whole platform'],
    ['transactions', 'Transactions', 'Read only'],
    ['earnings', 'Earnings and cashback', 'Read only'],
    ['wallets', 'Wallets', 'Balances, freeze and unfreeze'],
    ['withdrawals', 'Withdrawals and treasury', 'Approve and pay out'],
    ['payments', 'Payment providers', 'Gateways, banks, taxes, exchangers, checkout'],
    ['waitlist', 'Waitlist', 'Confirm payments, credit NRT'],
    ['p2p', 'P2P disputes', 'Read trades, release or return NRT'],
  ] },
  { title: 'Campaigns and partners', items: [
    ['campaigns', 'Campaigns', 'Approve, pause, stop'],
    ['services', 'Services', 'Approve, and see their keys'],
    ['networks', 'Networks', 'Approve, and see their keys'],
    ['devices', 'Devices and tracking', 'Devices, usage reports, alerts'],
    ['creators', 'Creator campaigns', 'Review posts and pay'],
    ['leaderboard', 'Leaderboards', 'Events and prizes'],
    ['referrals', 'Referrals', 'Read only'],
    ['blog', 'Blog', 'Write and publish'],
  ] },
  { title: 'Platform', items: [
    ['fees', 'Rewards and fees', 'Rates, limits, fees'],
    ['config', 'Token', 'Token settings, launch, pause'],
    ['api', 'API and endpoints', 'Endpoints and limits'],
    ['system', 'System', 'Maintenance, security, audit log, sign everyone out'],
  ] },
];
export const AREA_LIST = ADMIN_AREAS.flatMap(g => g.items);
export const AREA_LABEL: Record<string, string> = Object.fromEntries(AREA_LIST);
export const hasEveryArea = (areas: string[]) => areas.includes('all');

/** 'owner' is for Owners only, null is open to every admin. */
const PAGE_AREA: Record<string, string | null> = {
  '/admin': null, '/admin/guides': null, '/admin/profile': null, '/admin/settings': null,
  '/admin/roles': 'owner',
  '/admin/users': 'users', '/admin/kyc': 'kyc',
  '/admin/transactions': 'transactions', '/admin/withdrawals': 'withdrawals', '/admin/checkout': 'payments', '/admin/earnings': 'earnings',
  '/admin/reports': 'earnings', '/admin/wallets': 'wallets', '/admin/exchangers': 'payments', '/admin/payments': 'payments',
  '/admin/campaigns': 'campaigns', '/admin/waitlist': 'waitlist', '/admin/earning-tasks': 'creators', '/admin/blog': 'blog',
  '/admin/services': 'services', '/admin/networks': 'networks', '/admin/devices': 'devices', '/admin/tracking': 'devices',
  '/admin/referrals': 'referrals', '/admin/leaderboard': 'leaderboard',
  '/admin/config/rewards': 'fees', '/admin/config/token': 'config', '/admin/config/launch': 'config', '/admin/config/api': 'api', '/admin/config/treasury': 'withdrawals',
  '/admin/p2p': 'p2p', '/admin/support': 'support', '/admin/crm': 'crm',
  '/admin/system/health': 'system', '/admin/system/ratelimit': 'api', '/admin/system/security': 'system', '/admin/system/ops': 'system',
  '/admin/system/backup': 'system', '/admin/system': 'system', '/admin/audit': 'system',
};

export function canUse(areas: string[], area: string | null) {
  return area === null || areas.includes('all') || (area !== 'owner' && areas.includes(area));
}

/** A page that is not in the list is for Owners only. */
export function canOpenPage(areas: string[], path: string) {
  const page = path.split('?')[0].replace(/\/+$/, '');
  return canUse(areas, page in PAGE_AREA ? PAGE_AREA[page] : 'owner');
}
