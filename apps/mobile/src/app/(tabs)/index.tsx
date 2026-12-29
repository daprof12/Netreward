import React from 'react';
import { Redirect } from 'expo-router';
import { useAuthStore } from '@/stores/useAuthStore';
import UserHomeScreen from '@/screens/UserHomeScreen';
import SpDashboardScreen from '@/screens/SpDashboardScreen';
import IspDashboardScreen from '@/screens/IspDashboardScreen';

export default function TabIndexScreen() {
  const role = useAuthStore((s) => s.active_role);

  if (role === 'sp') return <SpDashboardScreen />;
  if (role === 'store') return <SpDashboardScreen key="store" store />;
  if (role === 'influencer') return <Redirect href={'/earning-tasks' as any} />;
  if (role === 'isp') return <IspDashboardScreen />;
  return <UserHomeScreen />;
}
