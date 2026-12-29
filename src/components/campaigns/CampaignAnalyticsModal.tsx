import { lazy, Suspense, type ComponentProps } from 'react';

const View = lazy(() => import('./CampaignAnalyticsView'));

export default function CampaignAnalyticsModal(props: ComponentProps<typeof View>) {
  return <Suspense fallback={null}><View {...props} /></Suspense>;
}
