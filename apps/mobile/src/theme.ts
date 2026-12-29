import { useColorScheme } from 'react-native';
import { useThemeStore } from '@/stores/useThemeStore';
import { balanceGradient, shadow, tokens, uses } from '@/lib/designTokens';

/** The web app's colours under the names the phone screens use. Change them in lib/designTokens.ts. */
const make = (t: 'light' | 'dark') => ({
  bgPrimary: tokens[t]['bg-primary'] as string, // pages, pop-up windows, the chosen tab
  bgSecondary: tokens[t]['bg-secondary'] as string, // fields, chips, round buttons, boxes inside a card
  bgCard: tokens[t]['bg-card'] as string,
  glass: uses[t].glass as string, // cards on a page, together with shadows.glass
  accentPrimary: tokens[t]['accent-primary'] as string, // lines and bars
  accentText: uses[t].accentText as string, // words and icons
  accentFill: uses[t].accentFill as string, // behind white words
  accentSecondary: '#10B981',
  textPrimary: tokens[t]['text-primary'] as string,
  textSecondary: tokens[t]['text-secondary'] as string,
  textTertiary: tokens[t]['text-secondary'] as string,
  success: uses[t].emerald as string,
  error: uses[t].red as string,
  warning: uses[t].amber as string,
  green: uses[t].green as string, amber: uses[t].amber as string, orange: uses[t].orange as string, blue: uses[t].blue as string, purple: uses[t].purple as string, violet: uses[t].violet as string,
  glassBg: tokens[t]['glass-bg'] as string,
  glassBorder: tokens[t]['glass-border'] as string,
  gradient: balanceGradient[t] as readonly [string, string, string],
  isDark: t === 'dark',
});
export type Colors = ReturnType<typeof make>;
export const darkColors = make('dark');
export const lightColors = make('light');

export function useThemeColors(): Colors {
  const { theme } = useThemeStore();
  const systemTheme = useColorScheme();
  return (theme === 'System' ? systemTheme !== 'light' : theme === 'Dark') ? darkColors : lightColors;
}

export const shadows = {
  /** Every card, as `.glass` on the web */
  glass: { boxShadow: shadow.glass },
  sm: { boxShadow: '0 1px 3px rgba(0,0,0,0.1)' },
  md: { boxShadow: shadow.card },
  glow: { boxShadow: '0 0 10px rgba(5,150,105,0.4)' },
};

/** Bright label colours are too pale on a light page. This gives the darker one of the same family. */
export const ink = (hex: string, c: Colors): string => c.isDark ? hex : ({
  '#34d399': c.success, '#2dd4bf': c.success, '#60a5fa': c.blue, '#22d3ee': c.blue, '#f87171': c.error, '#fbbf24': c.amber, '#f59e0b': c.amber, '#fb923c': c.orange, '#a78bfa': c.violet, '#9ca3af': c.textSecondary,
} as Record<string, string>)[hex.toLowerCase()] ?? hex;
