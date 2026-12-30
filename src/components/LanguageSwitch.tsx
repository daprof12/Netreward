import Flag from '@/components/ui/Flag';
import Picker from '@/components/ui/Picker';
import { LANGUAGES, type Lang } from '@/lib/i18n';
import { useRegionStore } from '@/stores/useRegionStore';

const CHOICES = LANGUAGES.map((l) => ({ value: l.code, name: l.name, lang: l.code, icon: <Flag code={l.flag} /> }));
/** A small choice for pages without settings, such as the sign-in page. */
export default function LanguageSwitch({ className = '' }: { className?: string }) {
  const { lang, setLang } = useRegionStore();
  return <Picker label="Language" translate="no" value={lang} options={CHOICES} onPick={(v) => setLang(v as Lang)} className={`bg-bg-card !rounded-full !font-normal ${className}`} />;
}
