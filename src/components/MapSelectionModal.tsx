import { lazy, Suspense, type ComponentProps } from 'react';

// The map library is large, so it is only loaded when a map is opened.
const View = lazy(() => import('./MapSelectionView'));

export default function MapSelectionModal(props: ComponentProps<typeof View>) {
  return props.isOpen ? <Suspense fallback={null}><View {...props} /></Suspense> : null;
}
