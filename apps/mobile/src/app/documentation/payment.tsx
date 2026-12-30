import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { Copy } from 'lucide-react-native';
import { Card, Page, RoundButton } from '@/components/ui/Kit';
import { t } from '@/lib/i18n';
import { paymentDocs } from '@/lib/paymentDocs';
import { useToastStore } from '@/stores/useToastStore';
import { useThemeColors } from '@/theme';

const SECTIONS = paymentDocs(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/checkout-sessions`);

export default function PaymentDocs() {
  const c = useThemeColors(), router = useRouter(), { showToast } = useToastStore(), body = { fontSize: 14, lineHeight: 22, color: c.textSecondary };
  const words = (s: string) => t(s).split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((w, i) => (w[0] === '`' ? <Text key={i} style={{ fontFamily: 'monospace', fontSize: 12, color: c.textPrimary }}>{w.slice(1, -1)}</Text> : w.startsWith('**') ? <Text key={i} style={{ fontWeight: 'bold' }}>{w.slice(2, -2)}</Text> : w));
  return (
    <Page back title="Accept NRT payments" subtitle="Your server asks for a payment, your customer pays on NetReward.">
      <Card style={{ gap: 28 }}>
        {SECTIONS.map(({ title, parts }) => (
          <View key={title} style={{ gap: 12 }}>
            <Text accessibilityRole="header" style={{ fontSize: 18, fontWeight: 'bold', color: c.textPrimary }}>{title}</Text>
            {parts.map((x, i) => 'code' in x ? (
              <View key={i} style={{ borderRadius: 20, backgroundColor: '#0f172a' }}>
                <ScrollView horizontal contentContainerStyle={{ padding: 16, paddingRight: 56 }}><Text selectable style={{ fontFamily: 'monospace', fontSize: 12, lineHeight: 17, color: '#d1d5db' }}>{x.code}</Text></ScrollView>
                <View style={{ position: 'absolute', top: 6, right: 6 }}><RoundButton icon={Copy} label="Copy" size={36} color="#d1d5db" bg="#1e293b" onPress={() => { void Clipboard.setStringAsync(x.code); showToast('Copied', 'success'); }} /></View>
              </View>
            ) : 'warning' in x ? <Text key={i} style={{ fontSize: 14, lineHeight: 21, color: c.amber, padding: 12, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(245,158,11,0.2)', backgroundColor: 'rgba(245,158,11,0.1)' }}>{words(x.warning)}</Text>
              : 'list' in x ? <View key={i} style={{ gap: 6 }}>{x.list.map((l) => <View key={l} style={{ flexDirection: 'row', gap: 8 }}><Text style={body}>•</Text><Text style={[body, { flex: 1 }]}>{words(l)}</Text></View>)}</View>
              : <Text key={i} style={body}>{words(x.text)}</Text>)}
          </View>
        ))}
        <Text style={body}>To reward usage of your service, see <Text accessibilityRole="link" onPress={() => router.push('/documentation/sdk' as any)} style={{ fontWeight: 'bold', color: c.accentText }}>usage reporting</Text>.</Text>
      </Card>
    </Page>
  );
}
