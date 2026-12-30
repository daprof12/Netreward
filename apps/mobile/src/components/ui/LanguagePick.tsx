import { Check, Languages } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { LANGUAGES } from '@/lib/i18n';
import { useRegionStore } from '@/stores/useRegionStore';
import { useThemeColors } from '@/theme';
import BottomSheet from '@/components/ui/BottomSheet';

/** Phones draw flag emojis themselves. */
const flag = (code: string) => String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
const nameOf = (l: (typeof LANGUAGES)[number]) => `${flag(l.flag)}  ${l.name}`;
export const BY_COUNTRY = 'Automatic, by country';
/** The list of languages. */
export function LanguageSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const colors = useThemeColors(), { lang, chosen, setLang, automatic } = useRegionStore();
  const row = (key: string, name: string, on: boolean, pick: () => void) => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: on }} style={[s.row, { borderColor: on ? colors.accentText : colors.glassBorder }]} onPress={() => { onClose(); pick(); }}><Text style={{ fontSize: 16, color: on ? colors.accentText : colors.textPrimary }}>{name}</Text>{on && <Check size={18} color={colors.accentText} />}</Pressable>;
  return <BottomSheet visible={visible} onClose={onClose} title="Language">{row('auto', BY_COUNTRY, !chosen, automatic)}{LANGUAGES.map((l) => row(l.code, nameOf(l), chosen && l.code === lang, () => setLang(l.code)))}</BottomSheet>;
}
/** For screens before the settings, such as signing in. */
export default function LanguagePick() {
  const colors = useThemeColors(), [open, setOpen] = useState(false), lang = useRegionStore((x) => x.lang), now = LANGUAGES.find((l) => l.code === lang)!, name = now.name;
  return <><Pressable accessibilityRole="button" accessibilityLabel={`Language: ${name}`} onPress={() => setOpen(true)} style={s.pick}><Languages size={16} color={colors.textSecondary} /><Text style={{ fontSize: 14, color: colors.textSecondary }}>{nameOf(now)}</Text></Pressable><LanguageSheet visible={open} onClose={() => setOpen(false)} /></>;
}
const s = StyleSheet.create({ row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, marginBottom: 8 }, pick: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', paddingHorizontal: 12 } });
