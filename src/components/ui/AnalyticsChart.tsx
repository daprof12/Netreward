import { lazy, Suspense, type ComponentProps } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

const View = lazy(() => import('./AnalyticsChartView'));

export default function AnalyticsChart(props: ComponentProps<typeof View>) {
  return <Suspense fallback={<Skeleton className="w-full" style={{ height: props.height ?? 200 }} />}><View {...props} /></Suspense>;
}
