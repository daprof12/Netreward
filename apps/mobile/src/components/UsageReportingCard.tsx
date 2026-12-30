import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useThemeColors, shadows } from '@/theme';
import { createSigningSecret, getReportingSettings, setBrowserReporting, type ReportingSettings } from '@/lib/partnerReporting';
import type { ProviderKeyKind } from '@/lib/providerKeys';
import { useToastStore } from '@/stores/useToastStore';
import { Input } from '@/components/ui/Kit';

/** Where a service or network owner sets up usage reports from their own server. */
export default function UsageReportingCard({ kind, id }: { kind: ProviderKeyKind; id: string }) {
  const colors = useThemeColors();
  const styles = createStyles(colors);
  const router = useRouter();
  const { showToast } = useToastStore();
  const [settings, setSettings] = useState<ReportingSettings | null>(null);
  const [loadError, setLoadError] = useState('');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [dailyMb, setDailyMb] = useState('2000');

  const load = useCallback(async () => {
    try {
      const s = await getReportingSettings(kind, id);
      setSettings(s);
      setEnabled(s.browser_enabled);
      setDailyMb(String(s.browser_daily_mb));
      setLoadError('');
    } catch (e: any) {
      setLoadError(e.message);
    }
  }, [kind, id]);
  useEffect(() => { setSecret(''); load(); }, [load]);

  const run = async (work: () => Promise<void>, failed: string) => {
    setBusy(true);
    try {
      await work();
      await load();
    } catch (e: any) {
      showToast(e.message || failed, 'danger');
    } finally {
      setBusy(false);
    }
  };
  const newSecret = () => run(async () => setSecret(await createSigningSecret(kind, id)), 'Could not create the secret');
  const askNewSecret = () => settings?.has_secret
    ? Alert.alert('Replace secret?', 'The one you use now stops working right away, so your server must be updated.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Replace', style: 'destructive', onPress: newSecret },
      ])
    : newSecret();
  const saveBrowser = () => run(async () => {
    await setBrowserReporting(id, enabled, Number(dailyMb));
    showToast('Browser reporting saved', 'success');
  }, 'Could not save');
  const unchanged = !settings || (enabled === settings.browser_enabled && Number(dailyMb) === settings.browser_daily_mb);

  return (
    <View style={styles.card}>
      <Text style={styles.label}>SIGNING SECRET</Text>
      {loadError ? <Text style={[styles.text, { color: colors.error }]}>{loadError}</Text> : !settings ? <ActivityIndicator color={colors.accentText} /> : (
        <>
          {secret ? (
            <>
              <Text selectable style={styles.secret}>{secret}</Text>
              <Text style={[styles.text, { color: '#d97706' }]}>Copy it now. It won't be shown again. Keep it on your server, never in a web page or app.</Text>
              <Pressable onPress={async () => { await Clipboard.setStringAsync(secret); showToast('Secret copied', 'success'); }}>
                <Text style={styles.link}>Copy secret</Text>
              </Pressable>
            </>
          ) : (
            <Text style={styles.text}>
              {settings.has_secret ? `Created ${new Date(settings.secret_created_at!).toLocaleDateString()}. Your server signs its usage reports with it.` : 'None yet. Usage reports are refused until you create one.'}
            </Text>
          )}
          <Pressable onPress={askNewSecret} disabled={busy} style={{ opacity: busy ? 0.5 : 1 }}>
            <Text style={styles.link}>{settings.has_secret ? 'Replace secret' : 'Create secret'}</Text>
          </Pressable>
          <Text style={[styles.text, { marginTop: 12 }]}>Linked members: {settings.members}</Text>
          {kind === 'service' && settings.has_secret && (
            <View style={styles.section}>
              <View style={styles.row}>
                <Text style={[styles.text, { flex: 1, color: colors.textPrimary, fontWeight: 'bold' }]}>Let web pages measure usage</Text>
                <Switch accessibilityLabel="Let web pages measure usage" value={enabled} onValueChange={setEnabled} trackColor={{ true: colors.accentPrimary, false: colors.glassBorder }} />
              </View>
              <Text style={styles.text}>Easier to set up, but a user can inflate numbers measured in their own browser. The limit below caps that.</Text>
              <View style={[styles.row, { marginTop: 10 }]}>
                <Input accessibilityLabel="Daily limit in MB" style={{ width: 90 }} value={dailyMb} onChangeText={setDailyMb} keyboardType="number-pad" />
                <Text style={[styles.text, { flex: 1 }]}>MB per user per day</Text>
                <Pressable onPress={saveBrowser} disabled={busy || unchanged} style={{ opacity: busy || unchanged ? 0.4 : 1 }}><Text style={[styles.link, { marginTop: 0 }]}>Save limit</Text></Pressable>
              </View>
            </View>
          )}
          <Pressable onPress={() => router.push('/documentation/sdk')}><Text style={styles.link}>How it works</Text></Pressable>
        </>
      )}
    </View>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  card: { width: '100%', backgroundColor: colors.glass, ...shadows.glass, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.glassBorder, marginBottom: 12 },
  label: { fontSize: 12, fontWeight: 'bold', color: colors.textSecondary, marginBottom: 8 },
  text: { fontSize: 12, lineHeight: 18, color: colors.textSecondary },
  secret: { fontFamily: 'monospace', fontSize: 12, color: colors.textPrimary, backgroundColor: colors.bgSecondary, borderRadius: 16, padding: 10, marginBottom: 6 },
  link: { color: colors.accentText, fontSize: 12, fontWeight: '700', marginTop: 12 },
  section: { borderTopWidth: 1, borderTopColor: colors.glassBorder, marginTop: 12, paddingTop: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { width: 90, backgroundColor: colors.bgSecondary, borderWidth: 1, borderColor: colors.glassBorder, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, color: colors.textPrimary },
});
