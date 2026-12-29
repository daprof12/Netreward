import React from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';

// The same address as on the web.
export default function Go() {
  const p = useLocalSearchParams<Record<string, string>>();
  return <Redirect href={{ pathname: '/wallet/deposit/p2p', params: { ...p, mode: 'my-offers' } } as any} />;
}
