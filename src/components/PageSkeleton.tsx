import { Skeleton } from '@/components/ui/skeleton';

/** Shown while a page is loading. It waits a moment first, so fast loads don't flash. */
export default function PageSkeleton() {
  return (
    <div role="status" className="p-4 pt-8 space-y-4 appear-late">
      <span className="sr-only">Loading</span>
      <Skeleton className="h-9 w-1/2 rounded-xl" />
      <Skeleton className="h-36 w-full rounded-2xl" />
      <Skeleton className="h-20 w-full rounded-2xl" />
      <Skeleton className="h-20 w-full rounded-2xl" />
      <Skeleton className="h-20 w-full rounded-2xl" />
    </div>
  );
}
