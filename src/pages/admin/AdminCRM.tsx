import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bot, CalendarDays, Columns3, LayoutDashboard, ListChecks, Mail, Megaphone, Palette, Plug, ShieldAlert, TrendingUp, Users } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useToastStore } from '@/stores/useToastStore';
import { server, useLoad } from './crm/lib';
import Overview from './crm/Overview';
import Contacts from './crm/Contacts';
import Pipeline from './crm/Pipeline';
import Tasks from './crm/Tasks';
import Campaigns from './crm/Campaigns';
import Automations from './crm/Automations';
import Studio from './crm/Studio';
import Calendar from './crm/Calendar';
import Results from './crm/Results';
import Connections, { type FullStatus } from './crm/Connections';
import { useCan } from '@/stores/useAdminAccess';
import AdminEmails from './AdminEmails';
import Compliance from './crm/Compliance';

const TABS = [
  ['overview', 'Overview', LayoutDashboard], ['contacts', 'Contacts', Users], ['pipeline', 'Pipeline', Columns3], ['tasks', 'Tasks and calls', ListChecks], ['campaigns', 'Campaigns', Megaphone], ['automations', 'Automations', Bot], ['emails', 'Automatic emails', Mail],
  ['studio', 'Social studio', Palette], ['calendar', 'Calendar', CalendarDays], ['results', 'Results', TrendingUp], ['connections', 'Connections', Plug], ['compliance', 'Compliance', ShieldAlert],
] as const;
export type CrmTab = (typeof TABS)[number][0];
export type Go = (tab: CrmTab, open?: string) => void;

/** CRM and marketing: contacts, sales, messages and social media in one place. */
export default function AdminCRM() {
  usePageTitle('Admin: CRM & Marketing');
  const canEmails = useCan('system'); // the switch for security emails stays with the people who look after security
  const [q, setQ] = useSearchParams(), tab = (TABS.find((t) => t[0] === q.get('tab'))?.[0] ?? 'overview') as CrmTab, open = q.get('open');
  const { data: status, error, reload } = useLoad<FullStatus>(async () => { try { return { data: await server<FullStatus>('crm-connect', { action: 'status' }), error: null }; } catch (e) { return { data: null, error: e }; } });
  const go: Go = (t, id) => setQ({ tab: t, ...(id ? { open: id } : {}) }), setOpen = (id: string | null) => go(tab, id ?? undefined);
  const connected = q.get('connected'), problem = q.get('problem');
  useEffect(() => { // The answer of a social sign-in arrives in the address.
    if (!connected && !problem) return; useToastStore.getState().showToast(problem ? problem.slice(0, 200) : 'Connected.', problem ? 'danger' : 'success'); setQ({ tab: 'connections' }, { replace: true });
  }, [connected, problem, setQ]);
  return <div className="max-w-7xl mx-auto space-y-5">
    <div><h1 className="text-2xl font-black">CRM & Marketing</h1><p className="text-sm text-text-secondary mt-1">Contacts, sales, messages and social posts, and what each of them brings.</p></div>
    <nav aria-label="CRM" className="flex gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] md:flex-wrap border-b border-glass-border -mx-4 px-4 md:mx-0 md:px-0">{TABS.filter(([k]) => k !== 'emails' || canEmails).map(([k, l, I]) => <button key={k} aria-current={tab === k ? 'page' : undefined} ref={(el) => { if (el && tab === k) el.parentElement!.scrollLeft = el.offsetLeft - el.parentElement!.clientWidth / 2 + el.clientWidth / 2; }} onClick={() => go(k)} className={`flex items-center gap-2 min-h-12 px-3 text-sm font-bold whitespace-nowrap border-b-2 ${tab === k ? 'border-accent-primary text-text-primary' : 'border-transparent text-text-secondary hover:text-text-primary'}`}><I size={16} />{l}</button>)}</nav>
    {tab === 'overview' && <Overview go={go} />}{tab === 'contacts' && <Contacts open={open} setOpen={setOpen} />}{tab === 'pipeline' && <Pipeline />}{tab === 'tasks' && <Tasks />}{tab === 'campaigns' && <Campaigns />}{tab === 'automations' && <Automations />}{tab === 'emails' && canEmails && <AdminEmails />}
    {tab === 'studio' && <Studio status={status} open={open} setOpen={setOpen} />}{tab === 'calendar' && <Calendar status={status} openPost={(id) => go('studio', id)} />}{tab === 'results' && <Results status={status} openPost={(id) => go('studio', id)} openStudio={() => go('studio')} />}{tab === 'connections' && <Connections status={status} error={error} reload={reload} />}{tab === 'compliance' && <Compliance />}
  </div>;
}
