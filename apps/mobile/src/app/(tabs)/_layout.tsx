import React from 'react';
import { Tabs } from 'expo-router';

// The bar itself is components/BottomNav, so it also shows on the pages behind these five.
export default function TabLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={() => null}>
      {['index', 'campaigns', 'devices', 'wallet', 'settings'].map((name) => <Tabs.Screen key={name} name={name} />)}
    </Tabs>
  );
}
