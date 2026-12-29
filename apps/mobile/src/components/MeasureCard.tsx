import React, { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Activity } from 'lucide-react-native';
import { shadows, useThemeColors } from '@/theme';
import { useAuthStore } from '@/stores/useAuthStore';
import { useMeasureStore } from '@/stores/useMeasureStore';

/** The switch for measuring this phone's internet use, with what it does and does not see. */
export default function MeasureCard({ style }: { style?: object }) {
  const colors = useThemeColors(), s = styles(colors), id = useAuthStore((x) => x.user?.id);
  const { available, on, sentAt, notLinked, setOn } = useMeasureStore();
  const [saving, setSaving] = useState(false);
  const change = async (value: boolean) => { if (!id) return; setSaving(true); try { await setOn(id, value); } finally { setSaving(false); } };
  const state = !available ? 'Measuring works in the NetReward app for Android and in the desktop app.'
    : !on ? 'Off. This phone earns nothing from provider campaigns by itself.'
    : notLinked ? 'Link this phone under My Devices first. Then its data counts.'
    : sentAt ? `On. Last sent at ${new Date(sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.` : 'On. Data is sent when you open the app.';
  return (
    <View style={[s.card, style]}>
      <View style={s.row}>
        <Activity size={20} color={colors.accentText} />
        <Text style={s.title}>Measure this phone's data</Text>
        {available && <Switch accessibilityLabel="Measure this phone's data" value={on} disabled={saving} onValueChange={change} trackColor={{ false: colors.bgSecondary, true: colors.accentPrimary }} thumbColor="#fff" />}
      </View>
      <Text style={s.text}>Counts how much Wi-Fi and mobile data this phone uses, also while the app is closed, for the internet provider campaigns you joined. Only totals: never which apps or websites.</Text>
      <Text style={[s.state, on && notLinked && { color: colors.error }]}>{state}</Text>
    </View>
  );
}

const styles = (c: any) => StyleSheet.create({
  card: { backgroundColor: c.glass, ...shadows.glass, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: c.glassBorder },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  title: { flex: 1, fontSize: 16, fontWeight: 'bold', color: c.textPrimary },
  text: { fontSize: 13, lineHeight: 19, color: c.textSecondary },
  state: { marginTop: 10, fontSize: 13, fontWeight: '600', color: c.textPrimary },
});
