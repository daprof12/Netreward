import ToastHost from '@/components/ui/ToastHost';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useThemeColors } from '@/theme';
import { createLinkCode, disconnectPartner, getLinkableCampaigns } from '@/lib/partnerReporting';
import { authenticateWith } from '@/lib/connectPartner';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { Button } from '@/components/ui/Kit';

/** On a joined campaign: connects the user's account at the partner with one tap, or with a code where that isn't possible. */
export default function ConnectPartner({ campaignId }: { campaignId: string }) {
  const colors = useThemeColors();
  const styles = createStyles(colors);
  const { user } = useAuthStore();
  const { showToast } = useToastStore();
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ['linkable_campaigns', user?.id], queryFn: getLinkableCampaigns, enabled: !!user });
  const partner = data?.find(c => c.campaign_id === campaignId);
  const [code, setCode] = useState<{ code: string; expires_at: string } | null>(null);
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!code) return;
    const tick = () => setLeft(Math.max(0, Math.ceil((Date.parse(code.expires_at) - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [code]);

  if (!partner) return null;

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['linkable_campaigns', user?.id] });
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (e: any) {
      showToast(e.message || 'Something went wrong', 'danger');
    } finally {
      setBusy(false);
    }
  };
  const getCode = () => run(async () => setCode(await createLinkCode(campaignId)));
  const authenticate = () => run(async () => {
    const done = await authenticateWith(partner.partner_kind, partner.partner_id);
    if (done) showToast(`${done.connects.join(' and ')} connected`, 'success');
    await refresh();
  });
  const disconnect = () => Alert.alert(`Disconnect ${partner.partner_name}?`, 'Usage there will stop earning NRT.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Disconnect', style: 'destructive', onPress: () => run(async () => {
      await disconnectPartner(partner.link_id!);
      showToast(`${partner.partner_name} disconnected`, 'success');
      await refresh();
    }) },
  ]);
  const close = () => { setCode(null); refresh(); };

  return (
    <View>
      {!partner.link_id && partner.one_tap ? <View style={{ gap: 8, marginTop: 12 }}>
        <Button busy={busy} onPress={authenticate} style={{ width: '100%' }}>{`Authenticate with ${partner.partner_name}`}</Button>
        <Pressable accessibilityRole="button" onPress={getCode} disabled={busy} hitSlop={8}><Text style={[styles.action, { textAlign: 'center' }]}>Use a code on a TV or console</Text></Pressable>
      </View> :
      <View style={styles.row}>
      <Text style={styles.text} numberOfLines={1}>{partner.link_id ? `Connected to ${partner.partner_name}${partner.account_name ? ` as ${partner.account_name}` : ''}` : `Connect ${partner.partner_name} to earn`}</Text>
      <Pressable onPress={partner.link_id ? disconnect : getCode} disabled={busy} hitSlop={8}>
        {busy ? <ActivityIndicator size="small" color={colors.accentText} /> : <Text style={[styles.action, partner.link_id && { color: colors.textSecondary }]}>{partner.link_id ? 'Disconnect' : 'Get code'}</Text>}
      </Pressable>
      </View>}
      <Modal visible={!!code} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.overlay}>
          <View style={styles.dialog}>
            <Text style={styles.title}>Connect {partner.partner_name}</Text>
            <Text style={styles.body}>Sign in at {partner.partner_name} and enter this code there. Don't give it to anyone else.</Text>
            <Text selectable style={[styles.code, !left && { color: colors.textSecondary, textDecorationLine: 'line-through' }]}>{code?.code}</Text>
            <Text style={styles.body}>{left ? `Works once. Expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'This code has expired.'}</Text>
            <Button disabled={busy} onPress={left ? close : getCode} style={{ width: '100%' }}>{left ? 'Done' : 'Get a new code'}</Button>
            {!left && <Pressable onPress={close}><Text style={styles.action}>Close</Text></Pressable>}
          </View>
        </View>
        <ToastHost />
      </Modal>
    </View>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 12 },
  text: { flex: 1, fontSize: 12, color: colors.textSecondary },
  action: { fontSize: 12, fontWeight: 'bold', color: colors.accentText },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 380, backgroundColor: colors.bgPrimary, borderRadius: 24, borderWidth: 1, borderColor: colors.glassBorder, padding: 24, alignItems: 'center', gap: 12 },
  title: { fontSize: 18, fontWeight: 'bold', color: colors.textPrimary },
  body: { fontSize: 12, lineHeight: 18, color: colors.textSecondary, textAlign: 'center' },
  code: { fontFamily: 'monospace', fontSize: 28, fontWeight: 'bold', color: colors.accentText, marginVertical: 12 },
  button: { width: '100%', backgroundColor: colors.accentFill, borderRadius: 20, paddingVertical: 14, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
});
