import React from 'react';
import { View, Text } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { useThemeColors } from '@/theme';

const PARTS = [5, 10, 25, 50, 75, 100];

/** Buttons that fill in a part of an amount. "All" is the exact amount, the others are rounded down. */
export default function PercentPick({ base, value, onPick, decimals = 6, prefix = '', caption }: {
  base: number; value: string; onPick: (amount: string) => void; decimals?: number; prefix?: string; caption: string;
}) {
  const colors = useThemeColors();
  const part = (p: number) => p === 100 ? String(base) : String(Math.floor(base * p / 100 * 10 ** decimals + 1e-6) / 10 ** decimals);
  return (
    <View style={{ marginBottom: 20 }}>
      <Text style={{ fontSize: 12, color: colors.textSecondary, marginBottom: 8 }}>{caption}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {PARTS.map(p => {
          const amount = part(p), empty = !(Number(amount) > 0), on = !empty && value === amount;
          return (
            <Pressable key={p} accessibilityRole="button" accessibilityState={{ selected: on, disabled: empty }} disabled={empty} onPress={() => onPick(amount)}
              style={{ flexGrow: 1, flexBasis: '30%', minHeight: 48, paddingHorizontal: 4, paddingVertical: 6, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, opacity: empty ? 0.5 : 1, borderColor: on ? colors.accentPrimary : colors.glassBorder, backgroundColor: on ? 'rgba(16, 185, 129, 0.1)' : colors.bgSecondary }}>
              <Text style={{ fontSize: 14, fontWeight: 'bold', color: colors.textPrimary }}>{p === 100 ? 'All' : `${p}%`}</Text>
              <Text numberOfLines={1} style={{ fontSize: 12, color: colors.textSecondary }}>{prefix}{Number(amount).toLocaleString(undefined, { maximumFractionDigits: 2 })}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
