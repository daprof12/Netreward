import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { 
  ChevronLeft, Terminal, Globe, Layers, Copy, Check 
} from 'lucide-react-native';
import { useThemeColors, shadows } from '@/theme';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSpStore } from '@/stores/useSpStore';
import { useIspStore } from '@/stores/useIspStore';
import { partnerDocs } from '@/lib/partnerReporting';
import * as Clipboard from 'expo-clipboard';
import { useToastStore } from '@/stores/useToastStore';

type TabId = 'overview' | 'server' | 'browser';

export default function SdkDocumentationScreen() {
  const router = useRouter();
  const colors = useThemeColors();
  const styles = createStyles(colors);
  const { showToast } = useToastStore();
  const [activeTab, setActiveTab] = useState<TabId>('overview');

  const { profile } = useAuthStore();
  const { services } = useSpStore();
  const { networks } = useIspStore();

  const role = profile?.active_role || profile?.role;
  let apiKey: string | null = null;

  if (role === 'sp') apiKey = services[0]?.apiKey || null;
  else if (role === 'isp') apiKey = networks[0]?.apiKey || null;

  const isp = role === 'isp';
  const docs = partnerDocs(apiKey ?? 'YOUR_API_KEY', isp, `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/tracking`);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.backBtn}>
          <ChevronLeft size={24} color={colors.textPrimary} />
        </Pressable>
        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle}>Usage Reporting</Text>
          <Text style={styles.headerSubtitle}>For service providers and networks</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {/* Tabs Container */}
      <View style={styles.tabsWrapper}>
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false} 
          contentContainerStyle={styles.tabsScrollContent}
        >
          {[
            { id: 'overview' as const, label: 'Overview', icon: Layers },
            { id: 'server' as const, label: 'Your server', icon: Terminal },
            { id: 'browser' as const, label: 'Web pages', icon: Globe },
          ].map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
                style={[styles.tabButton, isSelected && styles.tabButtonActive]}
              >
                <Icon size={16} color={isSelected ? '#fff' : colors.textSecondary} style={{ marginRight: 6 }} />
                <Text style={[styles.tabButtonText, isSelected && styles.tabButtonTextActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Content Container */}
      <ScrollView style={styles.contentContainer} contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          
          {activeTab === 'overview' && (
            <View style={styles.tabContent}>
              <Text style={styles.tabSectionTitle}>How users earn from your service</Text>
              {[
                'You create a signing secret on the Edit ' + (isp ? 'Network' : 'Service') + ' page. It is shown once and stays on your server.',
                'A user joins your campaign and gets a code in NetReward. They enter it on your site while signed in there.',
                "Your server swaps the code for a member ID and saves it with that user's account.",
                'Your server reports how much data the member used. NetReward pays them from your campaign budget.',
              ].map((step, i) => <Text key={i} style={styles.sectionDesc}>{i + 1}. {step}</Text>)}
              <Text style={styles.tabSectionTitle}>What a report is worth</Text>
              <Text style={styles.sectionDesc}>
                (bytes up + bytes down) ÷ 1,000,000,000 × your campaign's NRT per GB. That amount leaves your budget. By default the user gets 85%, and the rest is set aside as service provider (10%) and network (5%) cashback. When the budget runs out, the campaign ends.
              </Text>
              <CredentialDisplay label="API key" value={apiKey} onCopy={() => apiKey && copyToClipboard(apiKey, 'API key')} colors={colors} />
            </View>
          )}

          {activeTab === 'server' && (
            <View style={styles.tabContent}>
              {([['1. Sign your requests', docs.server], ['2. Link a member', docs.link], ['3. Report usage', docs.report]] as const).map(([title, code]) => (
                <View key={title} style={styles.codeSnippetSection}>
                  <Text style={styles.tabSectionTitle}>{title}</Text>
                  <CodeBlock code={code} onCopy={() => copyToClipboard(code, 'Code')} colors={colors} />
                </View>
              ))}
            </View>
          )}

          {activeTab === 'browser' && (
            <View style={styles.tabContent}>
              <Text style={styles.tabSectionTitle}>Let web pages measure usage</Text>
              {isp ? <Text style={styles.sectionDesc}>Networks report from their own server only.</Text> : (
                <>
                  <Text style={styles.sectionDesc}>
                    First turn on "Let web pages measure usage" next to your signing secret and choose a daily limit. Your server then gives the page a pass for one member. A pass lasts 15 minutes and the script asks for a new one by itself. The secret never goes to the page.
                  </Text>
                  <CodeBlock code={docs.pass} onCopy={() => copyToClipboard(docs.pass, 'Code')} colors={colors} />
                </>
              )}
            </View>
          )}

        </View>

      </ScrollView>
    </SafeAreaView>
  );

  function copyToClipboard(text: string, label: string) {
    Clipboard.setStringAsync(text);
    showToast(`${label} copied to clipboard`, 'success');
  }
}

function CodeBlock({ code, onCopy, colors }: { code: string; onCopy: () => void; colors: any }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    onCopy();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <View style={{ backgroundColor: '#0f172a', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: colors.glassBorder, marginTop: 8 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Text style={{ fontFamily: 'monospace', fontSize: 12, color: '#10b981', lineHeight: 18 }}>
          {code}
        </Text>
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Copy" onPress={handleCopy} style={{ position: 'absolute', top: 10, right: 10, padding: 6, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 6 }}>
        {copied ? <Check size={14} color="#10b981" /> : <Copy size={14} color="#64748b" />}
      </Pressable>
    </View>
  );
}

function CredentialDisplay({ label, value, onCopy, colors }: { label: string; value: string | null; onCopy: () => void; colors: any }) {
  const [copied, setCopied] = useState(false);

  const display = value ?? 'Not generated yet — create a service/network first';

  const handleCopy = () => {
    if (!value) return;
    onCopy();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <View style={{ backgroundColor: colors.bgSecondary, borderWidth: 1, borderColor: colors.glassBorder, padding: 12, borderRadius: 12 }}>
      <Text style={{ fontSize: 12, fontWeight: 'bold', color: colors.textSecondary, textTransform: 'uppercase', marginBottom: 4 }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text numberOfLines={1} ellipsizeMode="middle" style={{ flex: 1, fontFamily: 'monospace', fontSize: 12, color: value ? colors.accentText : colors.textSecondary }}>
          {display}
        </Text>
        {value && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 8 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Copy" onPress={handleCopy} style={{ padding: 4 }}>
              {copied ? <Check size={14} color="#10b981" /> : <Copy size={14} color={colors.textSecondary} />}
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bgPrimary },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.glassBorder },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bgSecondary, alignItems: 'center', justifyContent: 'center' },
  headerTitleContainer: { flex: 1, marginLeft: 12 },
  headerTitle: { fontSize: 16, fontWeight: 'bold', color: colors.textPrimary },
  headerSubtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  
  tabsWrapper: { borderBottomWidth: 1, borderBottomColor: colors.glassBorder, backgroundColor: colors.bgSecondary },
  tabsScrollContent: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  tabButton: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, backgroundColor: 'transparent' },
  tabButtonActive: { backgroundColor: colors.accentFill },
  tabButtonText: { fontSize: 13, fontWeight: 'bold', color: colors.textSecondary },
  tabButtonTextActive: { color: '#fff' },
  
  contentContainer: { flex: 1, padding: 16 },
  card: { backgroundColor: colors.glass, ...shadows.glass, borderRadius: 16, borderWidth: 1, borderColor: colors.glassBorder, padding: 16 },
  
  tabContent: { gap: 16 },
  introRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  introIconWrapper: { width: 44, height: 44, borderRadius: 20, backgroundColor: 'rgba(5, 150, 105, 0.1)', alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  sectionTitle: { fontSize: 16, fontWeight: 'bold', color: colors.textPrimary },
  sectionDesc: { fontSize: 13, color: colors.textSecondary, lineHeight: 20, marginTop: 4 },
  
  featuresStack: { gap: 12, marginTop: 8 },
  featureBox: { backgroundColor: colors.bgSecondary, borderRadius: 20, borderWidth: 1, borderColor: colors.glassBorder, padding: 12 },
  featureHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  featureTitle: { fontSize: 14, fontWeight: 'bold', color: colors.textPrimary },
  featureDesc: { fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
  
  tabSectionTitle: { fontSize: 16, fontWeight: 'bold', color: colors.textPrimary },
  codeSnippetSection: { gap: 4 },
  codeLabel: { fontSize: 13, fontWeight: 'bold', color: colors.textSecondary, marginTop: 4 },
  
  warningBox: { backgroundColor: 'rgba(245, 158, 11, 0.1)', borderWidth: 1, borderColor: 'rgba(245, 158, 11, 0.2)', padding: 12, borderRadius: 20, marginTop: 12 },
  warningTitle: { fontSize: 13, fontWeight: 'bold', color: '#d97706' },
  warningDesc: { fontSize: 12, color: 'rgba(217, 119, 6, 0.8)', marginTop: 4, lineHeight: 16 },
  
  apiRefButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 24, paddingVertical: 12 },
  apiRefButtonText: { fontSize: 14, fontWeight: 'bold', color: colors.accentText },
});
