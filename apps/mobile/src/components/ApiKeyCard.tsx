import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import * as Clipboard from 'expo-clipboard';
import { Check, Copy } from 'lucide-react-native';
import { Card } from '@/components/ui/Kit';
import { confirmAction } from '@/lib/confirm';
import { useToastStore } from '@/stores/useToastStore';
import { useThemeColors } from '@/theme';

/** Shows an API key, with copy and replace. `onReplace` makes the new key and stores it. */
export default function ApiKeyCard({ apiKey, onReplace }: { apiKey?: string | null; onReplace: () => Promise<unknown> }) {
  const c = useThemeColors(), { showToast } = useToastStore(), [copied, setCopied] = useState(false), [busy, setBusy] = useState(false);
  const replace = async () => {
    if (!(await confirmAction({ title: 'Create a new API key?', message: 'Any key you use now stops working right away, so update every app and website that uses it.', confirmLabel: 'Create key', danger: true }))) return;
    setBusy(true);
    try { await onReplace(); showToast('New API key created', 'success'); } catch (e: any) { showToast(e.message || 'Could not replace the key', 'danger'); } finally { setBusy(false); }
  };
  return (
    <View style={{ gap: 12 }}>
      <View><Text style={{ fontSize: 14, fontWeight: 'bold', color: c.textPrimary }}>API Key</Text><Text style={{ fontSize: 12, color: c.textSecondary, marginTop: 4 }}>Names your service in usage reports and payment checkout.</Text></View>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, borderWidth: 1, borderColor: c.glassBorder, backgroundColor: c.bgSecondary, paddingLeft: 12 }}>
          <Text selectable style={{ flex: 1, paddingVertical: 10, fontSize: 12, fontFamily: 'monospace', color: c.textPrimary }}>{apiKey || 'No key yet'}</Text>
          {!!apiKey && <Pressable accessibilityRole="button" accessibilityLabel={copied ? 'Copied' : 'Copy API key'} onPress={() => { void Clipboard.setStringAsync(apiKey); setCopied(true); setTimeout(() => setCopied(false), 2000); }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>{copied ? <Check size={16} color={c.accentText} /> : <Copy size={16} color={c.accentText} />}</Pressable>}
        </View>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void replace()} hitSlop={8} style={{ marginTop: 12, opacity: busy ? 0.5 : 1 }}><Text style={{ fontSize: 12, fontWeight: 'bold', color: c.accentText }}>{busy ? 'Replacing…' : 'Replace key'}</Text></Pressable>
      </Card>
    </View>
  );
}
