import { useEffect } from 'react';
import { Text, View } from 'react-native';
import type { ErrorBoundaryProps } from 'expo-router';
import { useThemeColors } from '@/theme';
import { errors } from '@/lib/errors';
import { Button } from '@/components/ui/Kit';

/** Shown when a screen breaks, so the person is not left with an empty app. */
export default function ScreenError({ error, retry }: ErrorBoundaryProps) {
  const c = useThemeColors();
  useEffect(() => { errors.report(error, 'crash'); }, [error]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, backgroundColor: c.bgPrimary }}>
      <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '700', color: c.textPrimary }}>Something went wrong</Text>
      <Text style={{ fontSize: 14, textAlign: 'center', maxWidth: 320, color: c.textSecondary }}>This page could not be shown. Your balance and campaigns are not affected. We get a report of this automatically.</Text>
      <Button onPress={() => void retry()}>Try again</Button>
    </View>
  );
}
