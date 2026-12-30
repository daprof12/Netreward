import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ChevronLeft, ShieldCheck, Database } from 'lucide-react-native';
import MeasureCard from '@/components/MeasureCard';
import { useThemeColors } from '@/theme';

export default function PrivacyScreen() {
  const colors = useThemeColors();
  const styles = createStyles(colors);
  const router = useRouter();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.backBtn}>
          <ChevronLeft size={24} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>Privacy Settings</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <ShieldCheck size={32} color={colors.accentText} />
          </View>
          <Text style={styles.heroTitle}>Data & Privacy</Text>
          <Text style={styles.heroDesc}>Review our terms and manage how your data is tracked for campaign rewards.</Text>
        </View>

        <MeasureCard style={{ marginBottom: 24 }} />

        <View style={styles.linksContainer}>
          <Pressable style={styles.linkBtn} onPress={() => router.push('/settings/privacy/terms' as any)}>
            <View style={styles.linkLeft}>
              <Database size={20} color={colors.textSecondary} />
              <Text style={styles.linkText}>Terms of Service</Text>
            </View>
            <ChevronLeft size={20} color={colors.textSecondary} style={{ transform: [{ rotate: '180deg' }], opacity: 0.5 }} />
          </Pressable>

          <Pressable style={[styles.linkBtn, { marginTop: 12 }]} onPress={() => router.push('/settings/privacy/full' as any)}>
            <View style={styles.linkLeft}>
              <ShieldCheck size={20} color={colors.textSecondary} />
              <Text style={styles.linkText}>Full Privacy Policy</Text>
            </View>
            <ChevronLeft size={20} color={colors.textSecondary} style={{ transform: [{ rotate: '180deg' }], opacity: 0.5 }} />
          </Pressable>
        </View>
      </ScrollView>

    </SafeAreaView>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPrimary },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.glassBorder },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bgSecondary, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: colors.textPrimary },
  content: { padding: 16, paddingBottom: 40 },

  hero: { alignItems: 'center', marginBottom: 24, marginTop: 16 },
  heroIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(139, 92, 246, 0.1)', borderWidth: 1, borderColor: 'rgba(139, 92, 246, 0.2)', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  heroTitle: { fontSize: 24, fontWeight: 'bold', color: colors.textPrimary, marginBottom: 8 },
  heroDesc: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', maxWidth: 300, lineHeight: 22 },

  linksContainer: {},
  linkBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.bgSecondary, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.glassBorder },
  linkLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  linkText: { fontSize: 16, fontWeight: '500', color: colors.textPrimary },

  modalContainer: { flex: 1, backgroundColor: colors.bgPrimary },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.glassBorder },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: colors.textPrimary },
  modalCloseBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.bgSecondary, alignItems: 'center', justifyContent: 'center' },
  modalContent: { padding: 20 },
  docText: { fontSize: 14, color: colors.textSecondary, lineHeight: 24 },
});
