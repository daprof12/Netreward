import React from 'react';
import { View, Text } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { useRouter } from 'expo-router';
import { ShieldAlert } from 'lucide-react-native';
import { useThemeColors } from '@/theme';

/** Shown to people who cannot post an offer or sell yet. The database refuses them too. */
export default function P2PIdentity({ pending }: { pending: boolean }) {
  const router = useRouter();
  const colors = useThemeColors();
  return (
    <View style={{ padding: 16, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(245, 158, 11, 0.25)', backgroundColor: 'rgba(245, 158, 11, 0.1)', gap: 8, marginBottom: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <ShieldAlert size={18} color="#f59e0b" />
        <Text style={{ flex: 1, fontSize: 14, fontWeight: 'bold', color: colors.textPrimary }}>{pending ? 'Your identity check is being reviewed' : 'Identity check needed'}</Text>
      </View>
      <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textSecondary }}>
        {pending ? 'You can post offers and sell NRT as soon as it is approved.' : 'Only people with an approved identity check can post offers or sell NRT. It protects both sides of a trade.'}
      </Text>
      {!pending && (
        <Pressable accessibilityRole="button" onPress={() => router.push('/settings/kyc')} hitSlop={8}>
          <Text style={{ fontSize: 13, fontWeight: 'bold', color: colors.accentText }}>Start the identity check</Text>
        </Pressable>
      )}
    </View>
  );
}
