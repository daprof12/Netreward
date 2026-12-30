import ToastHost from '@/components/ui/ToastHost';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import PinCheck from '@/components/PinCheck';
import { useIdentityStore } from '@/lib/identity';
import { useSecurityStore } from '@/stores/useSecurityStore';
import { useConfirmStore } from '@/lib/confirm';
import { useThemeColors, shadows } from '@/theme';
import { Input } from '@/components/ui/Kit';

type Request = NonNullable<ReturnType<typeof useConfirmStore.getState>['request']>;

/** Shows the questions asked with confirmAction() and askText(). There is one of these, in the root layout. */
export default function ConfirmHost() {
  const request = useConfirmStore((s) => s.request);
  const identity = useIdentityStore((s) => s.request);
  const checkPin = useSecurityStore((s) => s.checkPin);
  const colors = useThemeColors();
  const styles = createStyles(colors);
  return (<>
    <Modal visible={!!identity} transparent animationType="fade" onRequestClose={() => identity?.answer(false)}>
      <View style={[styles.fill, { backgroundColor: 'rgba(0,0,0,0.6)' }]}>
        <View style={[styles.card, { alignItems: 'center' }]} accessibilityViewIsModal>
          <Text style={styles.title}>{identity?.title}</Text>
          <PinCheck check={checkPin} onSuccess={() => identity?.answer(true)} />
          <Pressable accessibilityRole="button" onPress={() => identity?.answer(false)} style={{ padding: 14 }}><Text style={styles.cancelText}>Cancel</Text></Pressable>
        </View>
      </View>
      <ToastHost />
    </Modal>
    <Modal visible={!!request} transparent animationType="fade" onRequestClose={() => request?.answer(null)}>
      {request && <Question key={request.id} q={request} />}
      <ToastHost />
    </Modal>
  </>);
}

function Question({ q }: { q: Request }) {
  const colors = useThemeColors();
  const styles = createStyles(colors);
  const [text, setText] = useState(q.input?.value ?? '');
  const [typed, setTyped] = useState('');
  const ready = (!q.input?.required || text.trim() !== '') && (!q.typeToConfirm || typed.trim() === q.typeToConfirm);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
      <Pressable style={styles.shade} onPress={() => q.answer(null)} accessibilityLabel="Cancel" />
      <View style={styles.card} accessibilityViewIsModal>
        <Text style={styles.title} accessibilityRole="header">{q.title}</Text>
        {q.message ? <Text style={styles.message}>{q.message}</Text> : null}
        {q.details ? (
          <View style={styles.details}>
            {q.details.map(([k, v]) => (
              <View key={k} style={styles.row}><Text style={styles.key}>{k}</Text><Text style={styles.value}>{v}</Text></View>
            ))}
          </View>
        ) : null}
        {q.input ? (
          <Input style={{ marginBottom: 16 }} value={text} onChangeText={setText} placeholder={q.input.placeholder ?? q.input.label} accessibilityLabel={q.input.label} />
        ) : null}
        {q.typeToConfirm ? (
          <>
            <Text style={styles.message}>Type {q.typeToConfirm} to go on</Text>
            <Input style={{ marginBottom: 16 }} value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false} accessibilityLabel={`Type ${q.typeToConfirm} to go on`} />
          </>
        ) : null}
        <View style={styles.buttons}>
          <Pressable accessibilityRole="button" onPress={() => q.answer(null)} style={({ pressed }) => [styles.button, styles.cancel, pressed && styles.pressed]}>
            <Text style={styles.cancelText}>{q.cancelLabel ?? 'Cancel'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={!ready} onPress={() => q.answer(text.trim())}
            style={({ pressed }) => [styles.button, { backgroundColor: q.danger ? '#DC2626' : '#047857' }, !ready && { opacity: 0.5 }, pressed && styles.pressed]}>
            <Text style={styles.confirmText}>{q.confirmLabel ?? 'Confirm'}</Text>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  fill: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  shade: { ...{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, backgroundColor: 'rgba(0,0,0,0.6)' },
  card: { width: '100%', maxWidth: 380, backgroundColor: colors.glass, ...shadows.glass, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: colors.glassBorder },
  title: { fontSize: 18, fontWeight: 'bold', color: colors.textPrimary, marginBottom: 8 },
  message: { fontSize: 14, lineHeight: 20, color: colors.textSecondary, marginBottom: 16 },
  details: { backgroundColor: colors.bgPrimary, borderRadius: 14, padding: 14, gap: 10, marginBottom: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  key: { fontSize: 14, color: colors.textSecondary },
  value: { fontSize: 14, fontWeight: '600', color: colors.textPrimary, flexShrink: 1, textAlign: 'right' },
  input: { minHeight: 48, borderRadius: 20, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.bgSecondary, color: colors.textPrimary, paddingHorizontal: 14, fontSize: 16, marginBottom: 16 },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 4 },
  button: { flex: 1, minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  cancel: { backgroundColor: colors.bgSecondary, borderWidth: 1, borderColor: colors.glassBorder },
  cancelText: { color: colors.textPrimary, fontWeight: 'bold', fontSize: 14 },
  confirmText: { color: '#fff', fontWeight: 'bold', fontSize: 14, textAlign: 'center' },
  pressed: { transform: [{ scale: 0.98 }], opacity: 0.9 },
});
