import { useLayoutEffect, useRef } from 'react';
import NrtLogo from './NrtLogo';
import './NrtLoader.css';

interface NrtLoaderProps {
  message?: string;
  size?: 'sm' | 'md' | 'lg';
}

/** Full-screen loading state. index.html shows the same thing before the app has loaded. */
export default function NrtLoader({ message = 'Loading…', size = 'lg' }: NrtLoaderProps) {
  const box = useRef<HTMLDivElement>(null);

  // One shared clock, so one loader can replace another without the logo starting over.
  useLayoutEffect(() => {
    box.current?.getAnimations?.({ subtree: true }).forEach((a) => { a.startTime = 0; });
  }, []);

  return (
    <div ref={box} className="nrt-load" role="status">
      <div className="nrt-load-mark"><NrtLogo size={{ sm: 56, md: 76, lg: 96 }[size]} animate="loop" /></div>
      <p className="nrt-load-text">{message}</p>
      <div className="nrt-load-bar" />
    </div>
  );
}
