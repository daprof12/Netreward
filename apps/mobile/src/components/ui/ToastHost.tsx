import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import Animated, { FadeInUp, FadeOut, LinearTransition, ReduceMotion } from 'react-native-reanimated';
import { FullWindowOverlay } from 'react-native-screens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react-native';
import { useSecurityStore } from '@/stores/useSecurityStore';
import { useToastStore } from '@/stores/useToastStore';
import { useThemeColors } from '@/theme';

/**
 * Shows the short messages that screens send with showToast().
 * There is one in the root layout. Android draws a Modal above everything else, so every Modal has its own: <ToastHost />.
 * Nothing is shown while the app is locked, also not in the sign-out window of the lock screen.
 */
export default function ToastHost({ root = false }: { root?: boolean }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { toasts, removeToast } = useToastStore();
  const isOpen = useSecurityStore((s) => s.status === 'unlocked');
  const announced = useRef<string[]>([]);

  useEffect(() => {
    if (!root) return;
    // Two messages can come at once: read them all out, one after the other.
    toasts.filter((t) => !announced.current.includes(t.id))
      .forEach((t) => AccessibilityInfo.announceForAccessibilityWithOptions(t.message, { queue: true }));
    announced.current = toasts.map((t) => t.id);
  }, [root, toasts]);

  if (!root && Platform.OS === 'ios') return null; // there the root one is above windows already
  if (!isOpen || toasts.length === 0) return null;

  const list = (
    <View pointerEvents="box-none" style={[styles.area, { top: insets.top + 12 }]}>
      {toasts.map((toast) => {
        const [Icon, tint] = toast.type === 'success' ? [CheckCircle2, colors.accentSecondary] as const
          : toast.type === 'warning' ? [AlertTriangle, colors.warning] as const : [XCircle, colors.error] as const;
        return (
          <Animated.View key={toast.id} entering={FadeInUp.duration(220).reduceMotion(ReduceMotion.System)} exiting={FadeOut.duration(150)} layout={LinearTransition.duration(180)}>
            <Pressable onPress={() => removeToast(toast.id)} accessibilityRole="alert" accessibilityHint="Tap to dismiss"
              style={[styles.toast, { backgroundColor: colors.bgSecondary, borderColor: colors.glassBorder }]}>
              <Icon size={20} color={tint} />
              <Text style={[styles.text, { color: colors.textPrimary }]}>{toast.message}</Text>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
  return root && Platform.OS === 'ios' ? <FullWindowOverlay>{list}</FullWindowOverlay> : list;
}

const styles = StyleSheet.create({
  area: { position: 'absolute', left: 16, right: 16, zIndex: 1000, elevation: 1000, gap: 8, alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, maxWidth: 420, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 16, borderWidth: 1, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 8 },
  text: { flexShrink: 1, fontSize: 14, lineHeight: 20, fontWeight: '500' },
});
