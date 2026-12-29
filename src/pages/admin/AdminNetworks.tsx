import Providers from '@/components/admin/Providers';
import { usePageTitle } from '@/hooks/usePageTitle';

export default function AdminNetworks() { usePageTitle('Admin — Networks'); return <Providers kind="network" />; }
