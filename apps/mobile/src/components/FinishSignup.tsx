import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import CountrySelect from '@/components/CountrySelect';
import NrtLoader from '@/components/ui/NrtLoader';
import { forgetSignupChoices, signupChoices } from '@/lib/socialLogin';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import { useThemeColors } from '@/theme';

const TYPES = [
  ['user', 'Personal', 'Earn NRT for the internet you use'],
  ['influencer', 'Influencer', 'Earn by completing tasks and sharing'],
  ['sp', 'Service provider', 'Reward people for using your app or website'],
  ['isp', 'Internet provider', 'Reward your customers for their data'],
  ['store', 'Store', 'Sell and accept NRT'],
] as const;

/** Google and Apple give us an e-mail address only. Someone new answers the sign-up questions here, once, before the app opens. */
export default function FinishSignup({ onDone }: { onDone: () => void }) {
  const { user, refreshProfile, signOut } = useAuthStore();
  const colors = useThemeColors();
  const styles = createStyles(colors);
  const [asking, setAsking] = useState(false);
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  const [type, setType] = useState<string>('user');
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.rpc('needs_signup_details').then(({ data }) => {
      if (!active) return;
      if (data !== true) { onDone(); return; }
      setName(signupChoices.displayName || user?.user_metadata?.full_name || user?.user_metadata?.name || '');
      setCountry(signupChoices.country || '');
      setAsking(true);
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  if (!asking) return <NrtLoader message="Signing in…" size="lg" />;

  const save = async () => {
    setProblem('');
    if (name.trim().length < 2) { setProblem('Choose a display name.'); return; }
    if (!country) { setProblem('Choose your country.'); return; }
    setSaving(true);
    const { error } = await supabase.rpc('finish_social_signup', { p_display_name: name.trim(), p_country: country, p_role: type });
    if (error) { setProblem(error.message); setSaving(false); return; }
    forgetSignupChoices();
    await refreshProfile();
    onDone();
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title} accessibilityRole="header">Finish your account</Text>
        <Text style={styles.text}>You are signed in as {user?.email}. Three answers and you are ready.</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} maxLength={40} accessibilityLabel="Display name"
          placeholder="Display name (others can see it)" placeholderTextColor={colors.textTertiary} />
        <CountrySelect value={country} onChange={setCountry} placeholder="Select your country" />
        <Text style={styles.label}>Account type</Text>
        {TYPES.map(([id, label, text]) => (
          <Pressable key={id} onPress={() => setType(id)} accessibilityRole="radio" accessibilityState={{ checked: type === id }}
            style={[styles.type, type === id && { borderColor: colors.accentPrimary }]}>
            <View style={[styles.dot, type === id && { borderColor: colors.accentPrimary, backgroundColor: colors.accentFill }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.typeName}>{label}</Text>
              <Text style={styles.typeText}>{text}</Text>
            </View>
          </Pressable>
        ))}
        {!!problem && <Text style={styles.problem} accessibilityRole="alert">{problem}</Text>}
        <Pressable style={styles.button} disabled={saving} onPress={save} accessibilityRole="button">
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Continue</Text>}
        </Pressable>
        <Pressable onPress={() => void signOut()} accessibilityRole="button" style={{ padding: 12 }}>
          <Text style={[styles.text, { marginBottom: 0 }]}>Use another account</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ReturnType<typeof useThemeColors>) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPrimary },
  content: { padding: 24, gap: 12, flexGrow: 1, justifyContent: 'center' },
  title: { fontSize: 24, letterSpacing: -0.6, fontWeight: '800', color: colors.textPrimary, textAlign: 'center' },
  text: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', marginBottom: 8 },
  label: { fontSize: 14, fontWeight: '600', color: colors.textPrimary, marginTop: 4 },
  input: { backgroundColor: colors.bgSecondary, borderWidth: 1, borderColor: colors.glassBorder, borderRadius: 20, padding: 14, fontSize: 16, color: colors.textPrimary },
  type: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: colors.glassBorder, borderRadius: 20, padding: 12 },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.textTertiary },
  typeName: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  typeText: { fontSize: 12, color: colors.textSecondary },
  problem: { color: colors.error, fontSize: 14 },
  button: { backgroundColor: colors.accentFill, borderRadius: 20, padding: 16, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
