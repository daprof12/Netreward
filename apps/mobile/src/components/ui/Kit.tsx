// The parts most screens are built from, with the looks of the web app: page frame, card, button, field, chips, tabs, sheet.
import React from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronDown, ChevronLeft, X } from 'lucide-react-native';
import ToastHost from '@/components/ui/ToastHost';
import { radius, shadow } from '@/lib/designTokens';
import { shadows, useThemeColors } from '@/theme';

type Icon = React.ComponentType<{ size?: number; color?: string }>;

export function Page({ title, subtitle, back, right, children, refresh }: { title: string; subtitle?: string; back?: boolean; right?: React.ReactNode; children: React.ReactNode; refresh?: () => Promise<unknown> }) {
  const c = useThemeColors(), router = useRouter(), [busy, setBusy] = React.useState(false);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bgPrimary }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 16, paddingTop: 24, paddingBottom: 48, gap: 20 }}
          refreshControl={refresh && <RefreshControl refreshing={busy} tintColor={c.accentText} onRefresh={() => { setBusy(true); void refresh().finally(() => setBusy(false)); }} />}>
          <View style={{ flexDirection: 'row', alignItems: subtitle && !back ? 'flex-start' : 'center', gap: 12 }}>
            {back && <RoundButton icon={ChevronLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" style={{ fontSize: back ? 20 : 24, fontWeight: 'bold', letterSpacing: back ? 0 : -0.6, color: c.textPrimary }}>{title}</Text>
              {!!subtitle && <Text style={{ fontSize: back ? 12 : 14, lineHeight: back ? 16 : 20, marginTop: back ? 0 : 4, color: c.textSecondary }}>{subtitle}</Text>}
            </View>
            {right}
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function RoundButton({ icon: I, label, onPress, color, bg, size = 40 }: { icon: Icon; label: string; onPress: () => void; color?: string; bg?: string; size?: number }) {
  const c = useThemeColors();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={4} onPress={onPress} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg ?? c.bgSecondary, alignItems: 'center', justifyContent: 'center' }}><I size={20} color={color ?? c.textPrimary} /></Pressable>;
}

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const c = useThemeColors(), s = [{ backgroundColor: c.glass, borderWidth: 1, borderColor: c.glassBorder, borderRadius: radius['2xl'], padding: 16 }, shadows.glass, style];
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={s}>{children}</Pressable> : <View style={s}>{children}</View>;
}

export function Button({ children, icon: I, iconAfter: After, accessibilityLabel, testID, kind = 'primary', busy, disabled, onPress, style }: { children: string; icon?: Icon; iconAfter?: Icon; accessibilityLabel?: string; testID?: string; kind?: 'primary' | 'secondary' | 'danger'; busy?: boolean; disabled?: boolean; onPress: () => unknown; style?: StyleProp<ViewStyle> }) {
  const c = useThemeColors(), ink = kind === 'secondary' ? c.textPrimary : '#fff';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} testID={testID} accessibilityState={{ disabled: !!(disabled || busy), busy }} disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [{ minHeight: 44, paddingHorizontal: 20, paddingVertical: 10, borderRadius: radius.xl, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', opacity: disabled || busy ? 0.5 : 1, transform: [{ scale: pressed ? 0.98 : 1 }],
        backgroundColor: kind === 'primary' ? c.accentFill : kind === 'danger' ? '#DC2626' : c.bgSecondary }, kind === 'secondary' && { borderWidth: 1, borderColor: c.glassBorder }, style]}>
      {busy ? <ActivityIndicator size="small" color={ink} /> : I && <I size={16} color={ink} />}
      <Text style={{ fontSize: 14, fontWeight: 'bold', color: ink, textAlign: 'center', flexShrink: 1 }}>{children}</Text>
      {!busy && After && <After size={16} color={ink} />}
    </Pressable>
  );
}

export function Label({ children }: { children: string }) { const c = useThemeColors(); return <Text style={{ fontSize: 12, fontWeight: 'bold', color: c.textSecondary, marginBottom: 6 }}>{children}</Text>; }

/** The text field of the whole app. Give it a style only for its place, width or special text. */
export function Input({ style, error, ...p }: TextInputProps & { error?: boolean; ref?: React.Ref<TextInput> }) {
  const c = useThemeColors();
  return (
    <TextInput placeholderTextColor={c.textSecondary} {...p}
      style={[{ backgroundColor: c.bgSecondary, borderWidth: 1, borderColor: error ? '#EF4444' : c.glassBorder, borderRadius: radius.xl, paddingHorizontal: 16, paddingVertical: 12, minHeight: 44, fontSize: 14, color: c.textPrimary, opacity: p.editable === false ? 0.7 : 1 }, p.multiline && { minHeight: 84, textAlignVertical: 'top' }, style]} />
  );
}

export function Field({ label, error, help, style, ...p }: TextInputProps & { label: string; error?: string; help?: string }) {
  const c = useThemeColors();
  return (
    <View>
      <Label>{label}</Label>
      <Input accessibilityLabel={label} {...p} error={!!error} style={style} />
      {error ? <Text accessibilityRole="alert" style={{ fontSize: 12, color: c.error, marginTop: 6 }}>{error}</Text> : help ? <Text style={{ fontSize: 12, color: c.textSecondary, marginTop: 4 }}>{help}</Text> : null}
    </View>
  );
}

/** A field that opens a list to choose from. */
export function Pick({ label, value, placeholder, options, onChange }: { label: string; value: string; placeholder: string; options: { value: string; label: string; note?: string }[]; onChange: (v: string) => void }) {
  const c = useThemeColors(), [open, setOpen] = React.useState(false), now = options.find((o) => o.value === value);
  return (
    <View>
      <Label>{label}</Label>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${now?.label ?? placeholder}`} onPress={() => setOpen(true)} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', backgroundColor: c.bgSecondary, borderWidth: 1, borderColor: c.glassBorder, borderRadius: radius.xl, paddingHorizontal: 16, paddingVertical: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, color: now ? c.textPrimary : c.textSecondary, fontWeight: now ? '600' : '400' }}>{now?.label ?? placeholder}</Text>
          {!!now?.note && <Text style={{ fontSize: 12, color: c.textSecondary, marginTop: 2 }}>{now.note}</Text>}
        </View>
        <ChevronDown size={18} color={c.textSecondary} />
      </Pressable>
      <Sheet open={open} title={label} onClose={() => setOpen(false)}>
        <View style={{ gap: 8 }}>
          {!options.length && <Text style={{ fontSize: 14, color: c.textSecondary }}>Nothing to choose from yet.</Text>}
          {options.map((o) => (
            <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: o.value === value }} onPress={() => { onChange(o.value); setOpen(false); }} style={{ padding: 14, borderRadius: radius.xl, borderWidth: 1, borderColor: o.value === value ? c.accentPrimary : c.glassBorder, backgroundColor: o.value === value ? 'rgba(4,120,87,0.1)' : c.glass }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: o.value === value ? c.accentText : c.textPrimary }}>{o.label}</Text>
              {!!o.note && <Text style={{ fontSize: 12, color: c.textSecondary, marginTop: 2 }}>{o.note}</Text>}
            </Pressable>
          ))}
        </View>
      </Sheet>
    </View>
  );
}

export function Tabs<T extends string>({ items, value, onChange }: { items: readonly (readonly [T, string, (number | string)?])[]; value: T; onChange: (v: T) => void }) {
  const c = useThemeColors();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: radius.xl, backgroundColor: c.bgSecondary }}>
      {items.map(([id, label, n]) => (
        <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: value === id }} onPress={() => onChange(id)} style={[{ flex: 1, minHeight: 40, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' }, value === id && [{ backgroundColor: c.isDark ? c.bgCard : c.bgPrimary }, shadows.sm]]}>
          <Text style={{ fontSize: 14, fontWeight: 'bold', color: value === id ? c.textPrimary : c.textSecondary }}>{label}{n !== undefined && <Text style={{ fontWeight: '500', color: c.textSecondary }}> {n}</Text>}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Chip({ on, children, icon, onPress }: { on: boolean; children: string; icon?: React.ReactNode; onPress: () => void }) {
  const c = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: 999, flexDirection: 'row', gap: 6, alignItems: 'center', borderWidth: 1, borderColor: on ? c.accentFill : c.glassBorder, backgroundColor: on ? c.accentFill : c.glass }}>
      {icon}<Text style={{ fontSize: 12, fontWeight: 'bold', color: on ? '#fff' : c.textPrimary }}>{children}</Text>
    </Pressable>
  );
}

const TONES = { green: '16,185,129', amber: '245,158,11', red: '239,68,68', blue: '59,130,246', purple: '168,85,247', grey: '107,114,128' } as const;
export type Tone = keyof typeof TONES;
export function Badge({ children, tone }: { children: string; tone: Tone }) {
  const c = useThemeColors(), ink = { green: c.success, amber: c.amber, red: c.error, blue: c.blue, purple: c.purple, grey: c.textSecondary }[tone];
  return <View style={{ alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.md, backgroundColor: `rgba(${TONES[tone]},0.15)` }}><Text style={{ fontSize: 12, fontWeight: 'bold', color: ink }}>{children}</Text></View>;
}

/** Figures, two beside each other. The first one can be the dark green one. */
export function Stats({ items, loading, lead }: { items: [string, string][]; loading?: boolean; lead?: boolean }) {
  const c = useThemeColors();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {items.map(([label, value], i) => {
        const dark = lead && i === 0;
        return (
          <View key={label} style={[{ flexGrow: 1, flexBasis: '45%', borderRadius: radius['2xl'], padding: 16, borderWidth: 1, borderColor: dark ? '#07380a' : c.glassBorder, backgroundColor: dark ? '#07380a' : c.bgCard }]}>
            {loading ? <Bone height={24} width={64} /> : <Text numberOfLines={1} style={{ fontSize: 20, fontWeight: '900', color: dark ? '#fff' : c.textPrimary }}>{value}</Text>}
            <Text style={{ fontSize: 12, marginTop: 4, color: dark ? 'rgba(255,255,255,0.8)' : c.textSecondary }}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** Grey place holder while something loads. */
export function Bone({ height, width }: { height: number; width?: number }) { const c = useThemeColors(); return <View accessibilityLabel="Loading" style={{ height, width: width ?? '100%', borderRadius: radius['2xl'], backgroundColor: c.bgSecondary }} />; }

export function Empty({ icon: I, title, message, action }: { icon: Icon; title: string; message: string; action?: { label: string; onPress: () => void } }) {
  const c = useThemeColors();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 32, paddingHorizontal: 24, borderRadius: radius['2xl'], borderWidth: 1, borderColor: c.glassBorder, backgroundColor: c.bgSecondary }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: c.glass, marginBottom: 12 }}><I size={26} color={c.textSecondary} /></View>
      <Text style={{ fontSize: 16, fontWeight: 'bold', color: c.textPrimary, textAlign: 'center' }}>{title}</Text>
      <Text style={{ fontSize: 14, lineHeight: 20, color: c.textSecondary, textAlign: 'center', marginTop: 4 }}>{message}</Text>
      {action && <Button onPress={action.onPress} style={{ marginTop: 16 }}>{action.label}</Button>}
    </View>
  );
}

/** A window that comes up from the bottom. Its content scrolls. */
export function Sheet({ open, onClose, title, subtitle, children }: { open: boolean; onClose: () => void; title: string; subtitle?: string; children: React.ReactNode }) {
  const c = useThemeColors(), insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, justifyContent: 'flex-end' }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable accessibilityLabel="Close" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.5)' }]} onPress={onClose} />
        <View style={{ maxHeight: '90%', backgroundColor: c.bgCard, borderTopLeftRadius: radius['3xl'], borderTopRightRadius: radius['3xl'], borderWidth: 1, borderColor: c.glassBorder, boxShadow: shadow.card }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', padding: 24, paddingBottom: 12, gap: 12 }}>
            <View style={{ flex: 1 }}><Text style={{ fontSize: 18, fontWeight: '900', color: c.textPrimary }}>{title}</Text>{!!subtitle && <Text style={{ fontSize: 12, color: c.textSecondary, marginTop: 2 }}>{subtitle}</Text>}</View>
            <RoundButton icon={X} label="Close" size={36} onPress={onClose} color={c.textSecondary} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 24, paddingTop: 4, paddingBottom: insets.bottom + 32, gap: 16 }}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
      <ToastHost />
    </Modal>
  );
}
