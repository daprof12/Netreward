import { useState } from 'react';
import { Globe } from 'lucide-react';

/** The flag of a country, by its two letters. A picture, because browsers on Windows show flag emojis as letters. The name always stands beside it. */
export default function Flag({ code, size = 20, className = '' }: { code?: string | null; size?: number; className?: string }) {
  const [bad, setBad] = useState<string | null>(null), c = code?.toLowerCase() ?? '';
  if (!/^[a-z]{2}$/.test(c) || c === 'xx' || bad === c) return <Globe size={size - 2} className={`shrink-0 text-text-secondary ${className}`} style={{ width: size }} aria-hidden />;
  return <img src={`${import.meta.env.BASE_URL}flags/${c}.webp`} alt="" width={size} height={size * 0.75} loading="lazy" decoding="async" onError={() => setBad(c)} className={`shrink-0 rounded-[3px] ring-1 ring-black/15 dark:ring-white/20 ${className}`} style={{ width: size, height: size * 0.75 }} />;
}
