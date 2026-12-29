import React from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';

// The same address as on the web.
export default function Go() {
  const p = useLocalSearchParams<Record<string, string>>();
  return <Redirect href={{ pathname: '/campaigns', params: { open: p.id } } as any} />;
}
