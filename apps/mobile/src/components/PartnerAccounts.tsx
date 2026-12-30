import React, { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useThemeColors } from '@/theme';
import { authenticateWith } from '@/lib/connectPartner';
import { disconnectPartner, getPartnerAccounts, type PartnerAccount } from '@/lib/partnerReporting';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { Button } from '@/components/ui/Kit';

/** Accounts at NetReward's partners: connected by signing in there, never by typing a name. */
export default function PartnerAccounts() {
  const colors = useThemeColors(), styles = createStyles(colors), { user } = useAuthStore(), { showToast } = useToastStore(), queryClient = useQueryClient();
  const { data, error } = useQuery({ queryKey: ['linkable_campaigns', 'accounts', user?.id], queryFn: getPartnerAccounts, enabled: !!user, retry: false });
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (p: PartnerAccount, work: () => Promise<void>) => {
    setBusy(p.partner_id);
    try { await work(); } catch (e: any) { showToast(e.message || 'Something went wrong', 'danger'); }
    setBusy(null);
    void queryClient.invalidateQueries({ queryKey: ['linkable_campaigns'] });
    void queryClient.invalidateQueries({ queryKey: ['gaming_accounts'] });
  };
  const connect = (p: PartnerAccount) => run(p, async () => {
    const done = await authenticateWith(p.partner_kind, p.partner_id);
    if (!done) return;
    if (done.player?.state === 'taken') showToast(`Connected, but the player ID ${done.player.id} belongs to another NetReward account.`, 'warning');
    else showToast(`${done.connects.join(' and ')} connected`, 'success');
  });
  const disconnect = (p: PartnerAccount) => Alert.alert(`Disconnect ${p.name}?`, 'Usage there will stop earning NRT.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Disconnect', style: 'destructive', onPress: () => run(p, async () => { for (const id of p.link_ids) await disconnectPartner(id); showToast(`${p.name} disconnected`, 'success'); }) },
  ]);

  if (error) return <Text style={styles.small}>Your partner accounts could not be loaded. Please try again later.</Text>;
  if (!data) return <ActivityIndicator color={colors.accentText} />;
  if (!data.length) return <Text style={styles.small}>No partner offers sign-in yet.</Text>;
  return (
    <View style={{ gap: 12 }}>
      {data.map(p => {
        const on = p.link_ids.length > 0;
        return (
          <View key={p.partner_id} style={styles.card}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{p.connects.join(' and ')}</Text>
                <Text style={styles.small}>{on ? `Connected${p.account_name ? ` as ${p.account_name}` : ''}${p.player_id ? `, player ID ${p.player_id}` : ''}` : 'Sign in there once. It works on all your devices.'}</Text>
              </View>
              {on && <Pressable accessibilityRole="button" onPress={() => disconnect(p)} disabled={!!busy} hitSlop={12}>{busy === p.partner_id ? <ActivityIndicator size="small" color={colors.accentText} /> : <Text style={styles.small}>Disconnect</Text>}</Pressable>}
            </View>
            {!(on && p.connected) && p.one_tap && <Button busy={!!(busy === p.partner_id)} disabled={!!busy} onPress={() => connect(p)}>{`Authenticate with ${p.name}`}</Button>}
          </View>
        );
      })}
    </View>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  card: { padding: 16, gap: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.bgSecondary },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontSize: 15, fontWeight: 'bold', color: colors.textPrimary },
  small: { fontSize: 12, lineHeight: 18, color: colors.textSecondary },
  button: { minHeight: 48, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentFill },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
});
