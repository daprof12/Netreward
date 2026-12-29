import React from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Home } from 'lucide-react-native';
import { Button, Card } from '@/components/ui/Kit';
import { useThemeColors } from '@/theme';

/** Shown for an address the app does not have, as in the web app. */
export default function NotFound() {
  const c = useThemeColors(), router = useRouter();
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 16, backgroundColor: c.bgPrimary }}>
      <Card style={{ alignItems: 'center', padding: 32, gap: 12 }}>
        <Text style={{ fontSize: 96, lineHeight: 104, fontWeight: '900', color: c.accentText }}>404</Text>
        <Text accessibilityRole="header" style={{ fontSize: 24, fontWeight: 'bold', color: c.textPrimary }}>Page Not Found</Text>
        <Text style={{ fontSize: 16, lineHeight: 26, textAlign: 'center', marginBottom: 12, color: c.textSecondary }}>The page you are looking for doesn't exist or has been moved.</Text>
        <Button icon={Home} style={{ alignSelf: 'stretch' }} onPress={() => router.replace('/')}>Go to Homepage</Button>
        <Button icon={ArrowLeft} kind="secondary" style={{ alignSelf: 'stretch' }} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>Go Back</Button>
      </Card>
    </View>
  );
}
