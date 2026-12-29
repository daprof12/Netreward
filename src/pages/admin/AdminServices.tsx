import Providers from '@/components/admin/Providers';
import { usePageTitle } from '@/hooks/usePageTitle';

export default function AdminServices() { usePageTitle('Admin — Services'); return <Providers kind="service" />; }
