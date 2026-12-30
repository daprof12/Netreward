import React from 'react';
import { Image, Text, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import * as ImagePicker from 'expo-image-picker';
import { Image as ImageIcon } from 'lucide-react-native';
import { useToastStore } from '@/stores/useToastStore';
import { useThemeColors } from '@/theme';

/** Chooses a square picture from the phone. The picture is kept as text with the record, the same as on the web. */
export default function LogoPicker({ value, onChange, hint }: { value: string | null; onChange: (picture: string) => void; hint?: string }) {
  const c = useThemeColors(), { showToast } = useToastStore();
  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.5, base64: true });
    const a = r.canceled ? null : r.assets[0];
    if (!a?.base64) return;
    if (a.base64.length > 1_400_000) { showToast('This picture is too large. Choose one under 1 MB.', 'warning'); return; }
    onChange(`data:${a.mimeType ?? 'image/jpeg'};base64,${a.base64}`);
  };
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Choose a logo" onPress={() => void pick()} style={{ width: 96, height: 96, borderRadius: 24, borderWidth: 2, borderStyle: 'dashed', borderColor: c.glassBorder, backgroundColor: c.bgSecondary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {value ? <Image source={{ uri: value }} style={{ width: '100%', height: '100%' }} /> : <><ImageIcon size={28} color={c.textSecondary} /><Text style={{ fontSize: 12, fontWeight: 'bold', letterSpacing: 0.5, marginTop: 4, color: c.textSecondary }}>LOGO</Text></>}
      </Pressable>
      {!!hint && <Text style={{ fontSize: 12, color: c.textSecondary }}>{hint}</Text>}
    </View>
  );
}
