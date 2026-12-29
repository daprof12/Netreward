import { useEffect } from 'react';
import { useRouter, useSegments } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { openPage } from '@/lib/webPaths';
import { registerPush } from '@/lib/push';
import { useAuthStore } from '@/stores/useAuthStore';

/** Registers this phone for push messages, and opens the right page when somebody taps one. */
export default function PushMessages() {
  const router = useRouter(), area = useSegments()[0] as string | undefined;
  const id = useAuthStore((s) => s.user?.id), wants = useAuthStore((s) => (s.profile as any)?.notification_preferences?.push !== false && !!s.profile);
  const tapped = Notifications.useLastNotificationResponse();

  useEffect(() => { if (id && wants) void registerPush(); }, [id, wants]);

  useEffect(() => {
    // The app may still be on its way from the start screen to the first page.
    if (!tapped || !id || !area || area === '(auth)' || area === 'onboarding') return;
    const link = tapped.notification.request.content.data?.link;
    Notifications.clearLastNotificationResponse();
    openPage(router, typeof link === 'string' && link ? link : '/notifications');
  }, [tapped, id, area, router]);
  return null;
}
