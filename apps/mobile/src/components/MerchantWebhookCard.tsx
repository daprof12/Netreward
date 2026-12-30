import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { Button, Card, Field } from '@/components/ui/Kit';
import { confirmAction } from '@/lib/confirm';
import { createWebhookSecret, getMerchantWebhook, sendTestWebhook, setMerchantWebhook, type MerchantWebhook, type WebhookDelivery } from '@/lib/merchantWebhooks';
import type { ProviderKeyKind } from '@/lib/providerKeys';
import { useToastStore } from '@/stores/useToastStore';
import { useThemeColors } from '@/theme';

const time = (t: string) => new Date(t).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
function result(d: WebhookDelivery) {
  if (d.status === 'delivered') return 'Delivered';
  if (d.status === 'failed') return `Failed. ${d.error ?? ''}`;
  if (!d.error) return 'Waiting to be sent';
  return `${d.error}. Trying again ${d.next_attempt_at ? `at ${time(d.next_attempt_at)}` : 'soon'}`.replace('..', '.');
}

/** Where a service or network owner chooses the address on their server that hears about payments. */
export default function MerchantWebhookCard({ kind, id }: { kind: ProviderKeyKind; id: string }) {
  const c = useThemeColors(), router = useRouter(), { showToast } = useToastStore(), current = useRef('');
  const [webhook, setWebhook] = useState<MerchantWebhook | null>(null), [loadError, setLoadError] = useState('');
  const [url, setUrl] = useState(''), [secret, setSecret] = useState(''), [busy, setBusy] = useState<'' | 'save' | 'secret' | 'test'>('');
  const load = useCallback(async () => {
    const w = await getMerchantWebhook(kind, id);
    if (current.current === id) { setWebhook(w); setLoadError(''); }
    return w;
  }, [kind, id]);
  useEffect(() => {
    current.current = id; setSecret(''); setWebhook(null);
    load().then((w) => { if (current.current === id) setUrl(w.url ?? ''); }).catch((e: any) => setLoadError(e.message));
    return () => { current.current = ''; };
  }, [id, load]);

  const run = async (name: typeof busy, work: () => Promise<void>) => {
    setBusy(name);
    try { await work(); } catch (e: any) { showToast(e.message || 'Something went wrong', 'danger'); } finally { setBusy(''); }
  };
  const save = async () => {
    const next = url.trim();
    if (!next && !(await confirmAction({ title: 'Remove this address?', message: 'Its signing secret and delivery log are deleted, and your server is no longer told about payments.', confirmLabel: 'Remove', danger: true }))) return;
    await run('save', async () => {
      const made = await setMerchantWebhook(kind, id, next);
      if (made || !next) setSecret(made ?? '');
      setUrl((await load()).url ?? '');
      showToast(next ? 'Payment address saved' : 'Payment address removed', 'success');
    });
  };
  const replaceSecret = async () => {
    if (!(await confirmAction({ title: 'Create a new signing secret?', message: 'The one you use now stops working right away, so your server must be updated.', confirmLabel: 'Create secret', danger: true }))) return;
    await run('secret', async () => { setSecret(await createWebhookSecret(kind, id)); await load(); });
  };
  const test = () => run('test', async () => {
    const testId = await sendTestWebhook(kind, id);
    for (let i = 0; i < 15 && current.current === id; i++) {
      await new Promise((done) => setTimeout(done, 1000));
      const sent = (await load()).deliveries.find((d) => d.id === testId);
      if (sent && sent.status !== 'pending') { showToast(sent.status === 'delivered' ? 'Your server received the test' : `The test failed. ${sent.error ?? ''}`, sent.status === 'delivered' ? 'success' : 'danger'); return; }
    }
    if (current.current === id) showToast('The test is still waiting. Look at the log below in a minute.', 'warning');
  });
  const link = (text: string, onPress: () => void, off = false) => <Pressable accessibilityRole="button" disabled={!!busy || off} hitSlop={8} onPress={onPress} style={{ opacity: busy || off ? 0.5 : 1 }}><Text style={{ fontSize: 12, fontWeight: 'bold', color: c.accentText }}>{text}</Text></Pressable>;
  const small = { fontSize: 12, lineHeight: 18, color: c.textSecondary }, line = { borderTopWidth: 1, borderTopColor: c.glassBorder, paddingTop: 16, gap: 10 }, saved = webhook?.url ?? '';

  return (
    <View style={{ gap: 12 }}>
      <View><Text style={{ fontSize: 14, fontWeight: 'bold', color: c.textPrimary }}>Payment Messages</Text>
        <Text style={[small, { marginTop: 4 }]}>NetReward tells your server when a customer has paid. <Text accessibilityRole="link" onPress={() => router.push('/documentation/payment' as any)} style={{ fontWeight: 'bold', color: c.accentText }}>How it works</Text></Text></View>
      <Card style={{ gap: 16 }}>
        {loadError ? <Text accessibilityRole="alert" style={{ fontSize: 12, color: c.error }}>{loadError}</Text> : !webhook ? <ActivityIndicator color={c.textSecondary} /> : (
          <>
            <View style={{ gap: 10 }}>
              <Field label="Address on your server" value={url} onChangeText={setUrl} placeholder="https://your-site.com/netreward" keyboardType="url" autoCapitalize="none" autoCorrect={false} />
              <Button busy={busy === 'save'} disabled={!!busy || url.trim() === saved} onPress={() => void save()}>{busy === 'save' ? 'Saving…' : 'Save address'}</Button>
            </View>
            {!!saved && (
              <>
                <View style={line}>
                  <Text style={[small, { fontWeight: 'bold' }]}>Signing secret</Text>
                  {secret ? (
                    <>
                      <Text selectable style={{ fontSize: 12, fontFamily: 'monospace', color: c.textPrimary, padding: 12, borderRadius: 16, backgroundColor: c.bgSecondary }}>{secret}</Text>
                      <Text style={{ fontSize: 12, lineHeight: 16, color: c.amber }}>Copy it now. It won&apos;t be shown again. Keep it on your server, never in a web page or app.</Text>
                      {link('Copy secret', () => { void Clipboard.setStringAsync(secret); showToast('Copied', 'success'); })}
                    </>
                  ) : !!webhook.secret_created_at && <Text style={{ fontSize: 12, color: c.textPrimary }}>Created {new Date(webhook.secret_created_at).toLocaleDateString()}</Text>}
                  {link('Replace secret', () => void replaceSecret())}
                </View>
                <View style={line}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={[small, { fontWeight: 'bold' }]}>Last messages</Text>{link(busy === 'test' ? 'Sending…' : 'Send test', () => void test(), url.trim() !== saved)}</View>
                  {!webhook.deliveries.length ? <Text style={small}>Nothing sent yet. Send a test to check your server.</Text> : webhook.deliveries.map((d) => (
                    <View key={d.id}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><Text style={{ fontSize: 12, fontWeight: 'bold', color: c.textPrimary }}>{d.session_id ? `Payment ${d.session_id.slice(0, 8)}` : 'Test'}</Text><Text style={small}>{time(d.created_at)}</Text></View>
                      <Text style={{ fontSize: 12, color: d.status === 'delivered' ? c.success : d.status === 'failed' ? c.error : c.amber }}>{result(d)}{d.attempts > 1 && ` (${d.attempts} tries)`}</Text>
                    </View>
                  ))}
                </View>
              </>
            )}
          </>
        )}
      </Card>
    </View>
  );
}
