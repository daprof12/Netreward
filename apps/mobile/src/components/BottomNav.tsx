import React, { useEffect, useState } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { usePathname, useRouter } from 'expo-router';
import { FileText, Home, Link2, Megaphone, Settings, Smartphone, Target, Wallet } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore } from '@/stores/useAuthStore';
import { shadows, useThemeColors } from '@/theme';

const DEFAULT = [
  { icon: Home, label: 'Home', to: '/' }, { icon: Target, label: 'Campaigns', to: '/campaigns' }, { icon: Smartphone, label: 'Devices', to: '/devices' },
  { icon: Wallet, label: 'Wallet', to: '/wallet' }, { icon: Settings, label: 'Settings', to: '/settings' },
];
const INFLUENCER = [
  { icon: Megaphone, label: 'Campaigns', to: '/earning-tasks' }, { icon: FileText, label: 'Posts', to: '/influencer/posts' }, { icon: Link2, label: 'Accounts', to: '/influencer/accounts' },
  { icon: Wallet, label: 'Wallet', to: '/wallet' }, { icon: Settings, label: 'Settings', to: '/settings' },
];

/** The bar at the bottom of every page, the same as on the web. Pages where something is made or paid use the whole screen. */
export default function BottomNav() {
  const colors = useThemeColors(), router = useRouter(), path = usePathname(), insets = useSafeAreaInsets();
  const role = useAuthStore((s) => s.active_role);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => setTyping(true)), b = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  if (typing || /\/(create|edit)-|^\/wallet\/(pay|scan-to-pay)$|^\/store\/apps$|^\/(onboarding|pin-setup)/.test(path)) return null;
  return (
    <View accessibilityRole="tablist" style={[styles.bar, shadows.glass, { backgroundColor: colors.glass, borderTopColor: colors.glassBorder, paddingBottom: 8 + insets.bottom }]}>
      {(role === 'influencer' ? INFLUENCER : DEFAULT).map(({ icon: Icon, label, to }) => {
        const on = path === to || (to !== '/' && path.startsWith(to)), color = on ? colors.accentText : colors.textSecondary;
        return (
          <Pressable key={label} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }} style={styles.item} onPress={() => { if (path !== to) router.dismissTo(to as any); }}>
            <Icon size={22} strokeWidth={on ? 2.5 : 2} color={color} />
            <Text style={[styles.label, { color, fontWeight: on ? '700' : '500' }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'space-around', borderTopWidth: 1, paddingTop: 8, paddingHorizontal: 8 },
  item: { alignItems: 'center', gap: 4, padding: 8, minWidth: 56 },
  label: { fontSize: 12, letterSpacing: 0.25, lineHeight: 16 },
});
