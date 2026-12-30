import { useEffect, useState } from 'react';

const initials = (name: string) => {
  const w = name.split('@')[0].split(/[\s._-]+/).filter(Boolean);
  return ((w[0]?.[0] ?? '') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase() || '?';
};

/** The person's photo, or their initials when there is none or it does not load. The name beside it says who it is. */
export default function Avatar({ src, name, size = 32, className = '' }: { src?: string | null; name: string; size?: number; className?: string }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  const box = { width: size, height: size };
  if (src && !broken) return <img src={src} alt="" style={box} onError={() => setBroken(true)} className={`rounded-full object-cover shrink-0 bg-bg-secondary ${className}`} />;
  return <span aria-hidden="true" style={{ ...box, fontSize: Math.max(12, Math.round(size * 0.38)) }} className={`rounded-full shrink-0 grid place-items-center font-bold leading-none text-white bg-emerald-700 ${className}`}>{initials(name)}</span>;
}
