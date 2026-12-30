// What only a phone can do. The web app has its own version of this file with the same names, so everything else can be shared.
import NetInfo from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';
import { supabase } from './supabase';

export type DeviceKind = 'phone' | 'laptop' | 'tablet' | 'desktop' | 'other';

/** Is this the phone app? */
export const inPhoneApp = true;
export const newId = () => Crypto.randomUUID();

const DEVICE = 'nrt_device_fingerprint';
/** The number this device got the first time, or nothing. */
export const savedDeviceId = () => SecureStore.getItemAsync(DEVICE);
export const saveDeviceId = (id: string) => SecureStore.setItemAsync(DEVICE, id);

/** Runs when someone comes back to the app or the internet returns. Gives a function that stops it. */
export function onReturn(run: (seconds?: number) => void) {
  const front = AppState.addEventListener('change', (state) => { if (state === 'active') run(); });
  let online = true;
  const net = NetInfo.addEventListener((n) => { const now = n.isConnected !== false; if (now && !online) run(3); online = now; });
  return () => { front.remove(); net(); };
}

/** Tells whether the app is on screen. Gives a function that stops it. */
export function onScreen(change: (visible: boolean) => void) {
  const now = AppState.addEventListener('change', (state) => { if (state === 'active') change(true); else if (state === 'background' || state === 'inactive') change(false); });
  return () => now.remove();
}

/** The place as our own server sees it. */
export async function serverPlace(): Promise<{ ip: string; country: string; isp: string } | null> {
  const { data, error } = await supabase.functions.invoke('get-location', { headers: { 'x-client-info': 'netreward-web' } });
  if (error || !data?.country) return null;
  return { ip: data.ip || '0.0.0.0', country: data.country_name || data.country || 'Unknown', isp: data.org || data.isp || 'Unknown ISP' };
}

export const detectDeviceType = (): DeviceKind => (Device.deviceType === Device.DeviceType.TABLET ? 'tablet' : 'phone');
export const detectOS = () => (Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : 'Unknown OS');
export const buildDeviceName = (os: string, type: DeviceKind) => Device.modelName || `${os} ${type === 'tablet' ? 'Tablet' : 'Phone'}`;

/** What this phone says about itself. The server decides what to do with it. */
export async function deviceChecks() {
  // A rooted phone is a real phone, so that only asks an admin for a look.
  const rooted = await Device.isRootedExperimentalAsync().catch(() => false);
  return {
    virtual: !Device.isDevice, why: Device.isDevice ? undefined : 'Emulator', unsure: rooted ? 'Rooted phone' : undefined,
    hardware: [Device.manufacturer, Device.modelName, Device.osVersion].filter(Boolean).join(' ').slice(0, 120),
  };
}
