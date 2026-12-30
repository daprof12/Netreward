import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { Delete } from 'lucide-react-native';
import { useThemeColors } from '@/theme';

const ROWS = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'delete']];

interface PinPadProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/** Four dots and a number pad. */
export default function PinPad({ value, onChange, disabled }: PinPadProps) {
  const colors = useThemeColors();
  const styles = createStyles(colors);

  const press = (key: string) => {
    if (key === 'delete') onChange(value.slice(0, -1));
    else if (value.length < 4) onChange(value + key);
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.dots} accessible accessibilityLabel={`${value.length} of 4 digits entered`}>
        {[1, 2, 3, 4].map((i) => (
          <View key={i} style={[styles.dot, value.length >= i && styles.dotActive]} />
        ))}
      </View>
      <View style={[styles.keypad, disabled && { opacity: 0.4 }]}>
        {ROWS.map((row, i) => (
          <View key={i} style={styles.row}>
            {row.map((key) => key === '' ? <View key="empty" style={styles.key} /> : (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={key === 'delete' ? 'Delete' : key}
                disabled={disabled}
                onPress={() => press(key)}
                style={({ pressed }) => [styles.key, pressed && { backgroundColor: colors.glassBorder }]}
              >
                {key === 'delete' ? <Delete size={24} color={colors.textPrimary} /> : <Text style={styles.keyText}>{key}</Text>}
              </Pressable>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  wrapper: { alignItems: 'center', width: '100%' },
  dots: { flexDirection: 'row', gap: 16, marginBottom: 24 },
  dot: { width: 16, height: 16, borderRadius: 16, borderWidth: 2, borderColor: colors.textTertiary },
  dotActive: { backgroundColor: colors.accentFill, borderColor: colors.accentPrimary },
  keypad: { width: '100%', maxWidth: 300 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  key: { width: 72, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 28, color: colors.textPrimary, fontWeight: '500' },
});
