import React, { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowLeft, ChevronDown, ChevronRight, ChevronUp } from 'lucide-react-native';
import { guides } from '@/lib/guides';
import { useAuthStore } from '@/stores/useAuthStore';
import { useThemeColors, shadows } from '@/theme';
import { Button } from '@/components/ui/Kit';

// These pages are only on the website, or have another address in this app.
const HERE: Record<string, string> = { '/settings/my-accounts': '/settings/gaming' };
const ON_WEBSITE = ['/campaigns/create-store', '/campaigns/create-store-service', '/documentation/payment', '/earning-tasks', '/influencer/accounts', '/influencer/posts'];

export default function GuidesScreen() {
  const colors = useThemeColors();
  const styles = createStyles(colors);
  const router = useRouter();
  const role = useAuthStore((s) => s.active_role) as string;
  const shown = guides.filter((g) => g.id !== 'admin');
  const [id, setId] = useState<string>(shown.some((g) => g.id === role) ? role : 'user');
  const [open, setOpen] = useState(0);
  const guide = shown.find((g) => g.id === id)!;
  const go = (to: string) => (ON_WEBSITE.includes(to) ? void Linking.openURL(`https://netreward.online${to}`) : router.push((HERE[to] ?? to) as any));

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" style={styles.back}><ArrowLeft size={22} color={colors.textPrimary} /></Pressable>
        <Text style={styles.title} accessibilityRole="header">Guides</Text>
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {shown.map((g) => (
            <Pressable key={g.id} accessibilityRole="button" accessibilityState={{ selected: g.id === id }} onPress={() => { setId(g.id); setOpen(0); }} style={[styles.chip, g.id === id && styles.chipOn]}>
              <Text style={[styles.chipText, g.id === id && { color: '#fff' }]}>{g.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.text}>{guide.intro}</Text>
        {guide.sections.map((s, i) => (
          <View key={s.title} style={styles.card}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === i }} onPress={() => setOpen(open === i ? -1 : i)} style={styles.row}>
              <Text style={styles.name}>{s.title}</Text>
              {open === i ? <ChevronUp size={18} color={colors.textSecondary} /> : <ChevronDown size={18} color={colors.textSecondary} />}
            </Pressable>
            {open === i && (
              <View style={styles.inside}>
                {s.text ? [s.text].flat().map((x) => <Text key={x} style={styles.text}>{x}</Text>) : null}
                {s.steps?.map((step, n) => (
                  <View key={step} style={styles.step}><Text style={styles.number}>{n + 1}</Text><Text style={[styles.text, { flex: 1 }]}>{step}</Text></View>
                ))}
                {s.to ? <Button kind="secondary" iconAfter={ChevronRight} onPress={() => go(s.to!)} style={{ alignSelf: 'flex-start' }}>{s.button ?? 'Open'}</Button> : null}
              </View>
            )}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPrimary },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  back: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.bgSecondary, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: 'bold', color: colors.textPrimary },
  chips: { paddingHorizontal: 16, gap: 8, paddingBottom: 4 },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', backgroundColor: colors.bgSecondary },
  chipOn: { backgroundColor: '#047857' },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  body: { padding: 16, paddingBottom: 48, gap: 12 },
  card: { backgroundColor: colors.glass, ...shadows.glass, borderRadius: 18, borderWidth: 1, borderColor: colors.glassBorder, paddingHorizontal: 16 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  name: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.textPrimary },
  inside: { paddingBottom: 18, gap: 12 },
  text: { fontSize: 15, lineHeight: 22, color: colors.textSecondary },
  step: { flexDirection: 'row', gap: 12 },
  number: { width: 16, fontSize: 15, lineHeight: 22, fontWeight: 'bold', color: colors.accentText },
  button: { alignSelf: 'flex-start', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, borderRadius: 20, backgroundColor: colors.bgSecondary },
  buttonText: { fontSize: 14, fontWeight: 'bold', color: colors.textPrimary },
});
