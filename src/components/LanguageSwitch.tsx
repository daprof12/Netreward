import { Languages } from 'lucide-react';
import { LANGUAGES, type Lang } from '@/lib/i18n';
import { useRegionStore } from '@/stores/useRegionStore';

/** A small choice for pages without settings, such as the sign-in page. */
export default function LanguageSwitch({ className = '' }: { className?: string }) {
  const { lang, setLang } = useRegionStore();
  return <label className={`inline-flex items-center gap-2 min-h-11 px-3 rounded-full border border-glass-border bg-bg-card text-sm text-text-primary ${className}`}>
    <Languages size={16} className="text-text-secondary" aria-hidden /><span className="sr-only">Language</span>
    <select translate="no" value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="bg-transparent min-h-11 outline-none cursor-pointer">{LANGUAGES.map((l) => <option key={l.code} value={l.code} lang={l.code} translate="no">{l.name}</option>)}</select>
  </label>;
}
