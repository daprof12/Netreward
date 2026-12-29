import { useEffect, useRef, useState } from 'react';
import { drawAt, drawPage, lengthOf, loadFonts, loadMedia, type Design } from './design';

/** A small picture of a design. Videos play while the mouse is over them. */
export default function Preview({ design, video, page = 0, className = '' }: { design: Design; video?: boolean; page?: number; className?: string }) {
  const r = useRef<HTMLCanvasElement>(null), [play, setPlay] = useState(false), [seen, setSeen] = useState(false), w = Math.min(design.w, 520), h = Math.round((w * design.h) / design.w);
  useEffect(() => { const el = r.current; if (!el) return; const o = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setSeen(true); o.disconnect(); } }, { rootMargin: '300px' }); o.observe(el); return () => o.disconnect(); }, []);
  useEffect(() => {
    if (!seen) return; let on = true, f = 0; const c = r.current!.getContext('2d')!; c.setTransform(w / design.w, 0, 0, h / design.h, 0, 0);
    void Promise.all([loadFonts(), loadMedia(design)]).then(() => {
      if (!on) return; if (!play) { drawPage(c, design, design.pages[Math.min(video ? Math.min(1, design.pages.length - 1) : page, design.pages.length - 1)]); return; }
      const t0 = performance.now(), len = lengthOf(design), step = () => { if (!on) return; drawAt(c, design, ((performance.now() - t0) / 1000) % len); f = requestAnimationFrame(step); }; step();
    });
    return () => { on = false; cancelAnimationFrame(f); };
  }, [design, play, seen, w, h, video, page]);
  return <canvas ref={r} width={w} height={h} className={`block max-w-full max-h-full ${className}`} style={{ aspectRatio: `${w}/${h}` }} onPointerEnter={() => video && setPlay(true)} onPointerLeave={() => setPlay(false)} />;
}
export function saveBlob(b: Blob, name: string) { const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = name.replace(/[\\/:*?"<>|]/g, ''); a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); }
