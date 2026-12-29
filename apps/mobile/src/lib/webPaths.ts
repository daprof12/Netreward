import { Linking } from 'react-native';
import type { useRouter } from 'expo-router';
import { webLink } from '@/lib/links';

const SAME = /^\/(about|campaigns|devices|documentation|earning-tasks|guides|influencer|leaderboard|notifications|pay|reports|settings|store|support|token-info|transactions|wallet)(\/|\?|$)/;
/** Opens a link from a notification. Most pages have the same address in both apps; the rest go to the home page. */
export function openPage(router: ReturnType<typeof useRouter>, link: string) {
  const outside = webLink(link);
  if (outside) void Linking.openURL(outside);
  else router.push((SAME.test(link) ? link : '/') as any);
}
