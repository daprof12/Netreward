import React, { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { ExternalLink, Zap } from 'lucide-react-native';
import { Card, Page, RoundButton } from '@/components/ui/Kit';
import { supabase } from '@/lib/supabase';
import { useSystemStore } from '@/stores/useSystemStore';
import { useThemeColors } from '@/theme';

export default function TokenInfo() {
  const c = useThemeColors(), price = useSystemStore((s) => s.settings.nrtUsdValue), [mint, setMint] = useState('');
  // Set in Admin > Token Config once the token has been created.
  useEffect(() => { void supabase.from('kv_settings').select('value').eq('key', 'nrt_mint_address').maybeSingle().then(({ data }) => setMint(typeof data?.value === 'string' ? data.value.replace(/"/g, '').trim() : '')); }, []);
  const row = (k: string, v: string) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: c.glassBorder, paddingBottom: 12 }}><Text style={{ fontSize: 14, color: c.textSecondary }}>{k}</Text><Text style={{ fontSize: 14, fontWeight: 'bold', color: c.textPrimary }}>{v}</Text></View>;
  return (
    <Page back title="NetReward Token" subtitle="NRT • Solana SPL">
      <Card style={{ alignItems: 'center', padding: 24, borderRadius: 24, gap: 8 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(4,120,87,0.2)', alignItems: 'center', justifyContent: 'center' }}><Zap size={32} color={c.accentText} /></View>
        <Text style={{ fontSize: 30, fontWeight: '900', color: c.textPrimary }}>${price.toLocaleString(undefined, { maximumFractionDigits: 7 })}</Text>
        <Text style={{ fontSize: 12, color: c.textSecondary }}>NetReward platform rate, not a market price</Text>
      </Card>
      <Card style={{ gap: 16 }}>
        <Text style={{ fontSize: 16, fontWeight: 'bold', color: c.textPrimary }}>On-Chain Info</Text>
        {row('Network', 'Solana Mainnet')}{row('Standard', 'Token-2022')}
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 12, color: c.textSecondary }}>Contract Address</Text>
          {mint ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 20, backgroundColor: c.bgSecondary }}><Text selectable style={{ flex: 1, fontFamily: 'monospace', fontSize: 12, color: c.textPrimary }}>{mint}</Text><RoundButton icon={ExternalLink} label="Open on Solscan" size={36} color={c.accentText} onPress={() => void Linking.openURL(`https://solscan.io/token/${encodeURIComponent(mint)}`)} /></View>
            : <Text style={{ fontSize: 14, color: c.textPrimary }}>Not launched yet. Any token sold as NRT today is not ours.</Text>}
        </View>
      </Card>
    </Page>
  );
}
