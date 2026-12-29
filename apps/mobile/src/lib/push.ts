import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { supabase } from '@/lib/supabase';

/** What happened: 'ok', 'denied' (the person said no, or did so before), or 'unavailable' (this build has no push keys, or no connection). */
export type PushState = 'ok' | 'denied' | 'unavailable';
let token: string | null = null;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Asks for permission when needed and tells the server where to send this person's messages. Done each time the app opens. */
export async function registerPush(): Promise<PushState> {
  try {
    // Android asks for permission only once the app has a channel.
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'NetReward', importance: Notifications.AndroidImportance.HIGH });
    let { granted, canAskAgain } = await Notifications.getPermissionsAsync();
    if (!granted && canAskAgain) ({ granted } = await Notifications.requestPermissionsAsync());
    if (!granted) return 'denied';
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId: Constants.expoConfig?.extra?.eas?.projectId });
    const { error } = await supabase.rpc('register_push_device', { p_token: data, p_platform: Platform.OS });
    if (error) throw error;
    token = data;
    return 'ok';
  } catch (e) {
    console.warn('Push messages are not set up', e);
    return 'unavailable';
  }
}

/** Before signing out: the next person on this phone must not get these messages. Never holds up the sign-out for long. */
export async function forgetPush() {
  const old = token;
  token = null;
  if (!old) return;
  await Promise.race([supabase.rpc('forget_push_device', { p_token: old }), new Promise((r) => setTimeout(r, 3000))]).catch(() => {});
}
