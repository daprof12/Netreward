import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useThemeColors } from '@/theme';
import { finishOnce } from '@/lib/connectPartner';
import { Button } from '@/components/ui/Kit';

/** netreward://connect?done=... : the partner sent the person back. Only the account that started can finish. */
export default function Connect() {
  const c = useThemeColors(), queryClient = useQueryClient(), { done } = useLocalSearchParams<{ done?: string }>();
  const [name, setName] = useState(''), [error, setError] = useState('');
  useEffect(() => {
    if (!done) { setError('This link is not complete.'); return; }
    finishOnce(done).then(d => {
      setName(d.connects.join(' and '));
      void queryClient.invalidateQueries({ queryKey: ['linkable_campaigns'] });
      void queryClient.invalidateQueries({ queryKey: ['devices'] });
    }, e => setError(e.message || 'Could not connect'));
  }, [done, queryClient]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, backgroundColor: c.bgPrimary }}>
      {!name && !error ? <ActivityIndicator color={c.accentText} /> : <>
        <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: 'bold', textAlign: 'center', color: c.textPrimary }}>{error ? 'Not connected' : `${name} connected`}</Text>
        <Text style={{ fontSize: 14, lineHeight: 20, textAlign: 'center', color: c.textSecondary }}>{error || 'Use it on any device, as you normally do. Your joined campaigns earn from now on.'}</Text>
        <Button onPress={() => router.replace('/(tabs)/campaigns' as any)} style={{ alignSelf: 'stretch' }}>My campaigns</Button>
      </>}
    </View>
  );
}
