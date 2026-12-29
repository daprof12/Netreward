import React from 'react';
import { Text, View } from 'react-native';
import { Card, Page } from '@/components/ui/Kit';
import { LEGAL_UPDATED } from '@/lib/legal';
import { useThemeColors } from '@/theme';

export default function LegalPage({ title, parts }: { title: string; parts: [string, string][] }) {
  const c = useThemeColors();
  return (
    <Page back title={title}>
      <Card style={{ gap: 20 }}>{parts.map(([h, t]) => <View key={h} style={{ gap: 8 }}><Text accessibilityRole="header" style={{ fontSize: 16, fontWeight: '600', color: c.textPrimary }}>{h}</Text><Text style={{ fontSize: 14, lineHeight: 23, color: c.textSecondary }}>{t}</Text></View>)}</Card>
      <Text style={{ textAlign: 'center', fontSize: 12, color: c.textSecondary }}>Last updated: {LEGAL_UPDATED}</Text>
    </Page>
  );
}
