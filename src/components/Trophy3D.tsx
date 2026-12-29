import { useEffect, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import type { TrophyScene } from '@/lib/trophy3d';

/** The turning 3D trophy. Drag it to spin it, tap it for confetti. It stands still for people who asked for less motion. */
export default function Trophy3D({ className = '' }: { className?: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const [flat, setFlat] = useState(false);
  useEffect(() => {
    let scene: TrophyScene | null = null, off = false;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // A new canvas each time: a stopped one cannot draw again.
    const canvas = document.createElement('canvas');
    canvas.className = `block h-full w-full touch-pan-y select-none ${still ? '' : 'cursor-grab active:cursor-grabbing'}`;
    box.current?.append(canvas);
    import('@/lib/trophy3d').then(m => { if (!off) { scene = m.drawTrophy(canvas, still, () => setFlat(true)); if (!scene) setFlat(true); } }, () => { if (!off) setFlat(true); });
    return () => { off = true; scene?.stop(); canvas.remove(); };
  }, []);
  return (
    <span className={`relative block ${className}`} aria-hidden="true">
      <span ref={box} className={flat ? 'hidden' : 'block h-full w-full'} />
      {flat && <span className="grid h-full w-full place-items-center"><Trophy className="h-3/5 w-3/5 text-[#F5C542]" strokeWidth={1.4} /></span>}
    </span>
  );
}
