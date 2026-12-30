import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { Check, ChevronRight, X } from 'lucide-react-native';
import { endStart, startIsOver, useGettingStarted } from '@/hooks/useGettingStarted';
import { useAuthStore } from '@/stores/useAuthStore';
import { useThemeColors, shadows } from '@/theme';

/** Shows new people what to do next. Goes away when everything is done, or when they close it. */
export default function GettingStarted({ seller }: { seller?: Parameters<typeof useGettingStarted>[0] }) {
  const colors = useThemeColors();
  const styles = createStyles(colors);
  const router = useRouter();
  const user = useAuthStore((s) => s.user), role = seller?.role ?? 'user';
  const key = `nrt_start_closed_${user?.id}_${role}`;
  const [closed, setClosed] = useState<boolean | null>(null); // null: not read yet
  const steps = useGettingStarted(seller);

  useEffect(() => { AsyncStorage.getItem(key).then((v) => setClosed(v === '1')).catch(() => setClosed(false)); }, [key]);

  const over = startIsOver(user, role), finished = !!steps?.length && steps.every((s) => s.done);
  useEffect(() => { if ((finished || closed) && !over) void endStart(role).catch(() => {}); }, [finished, closed, over, role]);

  if (over || closed !== false || !steps) return null;
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  const next = steps.findIndex((s) => !s.done);

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View>
          <Text style={styles.title} accessibilityRole="header">Get started</Text>
          <Text style={styles.small}>{done} of {steps.length} done</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Hide this list" hitSlop={12} onPress={() => { setClosed(true); void AsyncStorage.setItem(key, '1'); }}><X size={18} color={colors.textSecondary} /></Pressable>
      </View>
      <View style={styles.bar}><View style={[styles.fill, { width: `${(done / steps.length) * 100}%` }]} /></View>
      {steps.map((step, i) => (
        <Pressable key={step.title} disabled={step.done} accessibilityRole="button" accessibilityState={{ checked: step.done, disabled: step.done }} onPress={() => router.push(step.to as any)} style={styles.step}>
          <View style={[styles.mark, step.done && styles.markDone, !step.done && i === next && { borderColor: colors.accentPrimary }]}>
            {step.done ? <Check size={14} color="#fff" /> : <Text style={styles.number}>{i + 1}</Text>}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.name, step.done && styles.nameDone]}>{step.title}</Text>
            {i === next ? <Text style={styles.small}>{step.text}</Text> : null}
          </View>
          {!step.done && <ChevronRight size={18} color={colors.textSecondary} />}
        </Pressable>
      ))}
    </View>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  card: { backgroundColor: colors.glass, ...shadows.glass, borderRadius: 20, borderWidth: 1, borderColor: colors.glassBorder, padding: 18, marginBottom: 20 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  title: { fontSize: 16, fontWeight: 'bold', color: colors.textPrimary },
  small: { fontSize: 13, lineHeight: 18, color: colors.textSecondary, marginTop: 2 },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.bgPrimary, overflow: 'hidden', marginVertical: 14 },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.accentFill },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 6 },
  mark: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: colors.glassBorder, alignItems: 'center', justifyContent: 'center' },
  markDone: { backgroundColor: '#047857', borderColor: '#047857' },
  number: { fontSize: 12, fontWeight: 'bold', color: colors.textSecondary },
  name: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  nameDone: { color: colors.textSecondary, textDecorationLine: 'line-through' },
});
