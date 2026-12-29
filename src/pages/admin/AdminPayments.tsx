import { useSearchParams } from 'react-router-dom';
import { PageHead, Tabs } from '@/components/admin/list';
import Banks from '@/components/admin/payments/Banks';
import Gateways, { loadGateways } from '@/components/admin/payments/Gateways';
import Sellers from '@/components/admin/payments/Sellers';
import Taxes from '@/components/admin/payments/Taxes';
import { useRows } from '@/lib/adminList';
import { usePageTitle } from '@/hooks/usePageTitle';

type Tab = 'gateways' | 'banks' | 'sellers' | 'tax';
const TABS: [Tab, string][] = [['gateways', 'Gateways'], ['banks', 'Banks'], ['sellers', 'Checkout sellers'], ['tax', 'Taxes']];

export default function AdminPayments() {
  usePageTitle('Admin — Payments');
  const [params, setParams] = useSearchParams(), tab = TABS.find(([k]) => k === params.get('tab'))?.[0] ?? 'gateways';
  const gateways = useRows(loadGateways);
  return (
    <div className="space-y-5">
      <PageHead title="Payment Gateway" sub="How people pay for NRT, which banks they can choose, who sells with our checkout, and taxes." busy={gateways.busy} reload={tab === 'gateways' ? gateways.reload : undefined} />
      <Tabs label="Payments" on={tab} pick={k => setParams({ tab: k }, { replace: true })} items={TABS} />
      {tab === 'gateways' && <Gateways data={gateways} />}{tab === 'banks' && <Banks />}{tab === 'sellers' && <Sellers />}{tab === 'tax' && <Taxes />}
    </div>
  );
}
