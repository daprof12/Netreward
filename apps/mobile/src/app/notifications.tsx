import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { useRouter } from 'expo-router';
import { Bell, ChevronRight, CreditCard, MessageCircle, Package, ShieldAlert } from 'lucide-react-native';
import { Bone, Button, Card, Chip, Empty, Page } from '@/components/ui/Kit';
import { openPage } from '@/lib/webPaths';
import { useAuthStore } from '@/stores/useAuthStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useThemeColors } from '@/theme';

const ICON: Record<string, typeof Bell> = { payment: CreditCard, campaign: Package, p2p: MessageCircle, system: ShieldAlert };
const KINDS = [['all', 'All'], ['payment', 'Payments'], ['campaign', 'Campaigns'], ['p2p', 'P2P'], ['system', 'Account']] as const, PAGE = 30;

export default function Notifications() {
  const c = useThemeColors(), router = useRouter(), id = useAuthStore((s) => s.user?.id);
  const { notifications, unreadCount, isLoading, error, markAsRead, markAllAsRead, fetchNotifications } = useNotificationStore();
  const [kind, setKind] = useState<string>('all'), [shown, setShown] = useState(PAGE), list = notifications.filter((n) => kind === 'all' || n.type === kind);
  return (
    <Page back title="Notifications" refresh={async () => { if (id) await fetchNotifications(id); }} right={unreadCount > 0 ? <Pressable accessibilityRole="button" hitSlop={8} onPress={() => void markAllAsRead()}><Text style={{ fontSize: 14, fontWeight: 'bold', color: c.accentText }}>Mark all as read</Text></Pressable> : undefined}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{KINDS.map(([k, label]) => <Chip key={k} on={kind === k} onPress={() => { setKind(k); setShown(PAGE); }}>{label}</Chip>)}</ScrollView>
      {isLoading && !notifications.length ? [1, 2, 3].map((i) => <Bone key={i} height={80} />)
        : error && !notifications.length ? <Text accessibilityRole="alert" style={{ paddingVertical: 48, textAlign: 'center', color: c.textSecondary }}>Your notifications could not be loaded.</Text>
        : !list.length ? <Empty icon={Bell} title="Nothing here yet" message="News about your campaigns, payments and account shows up here." />
        : (
          <Card style={{ padding: 0 }}>
            {list.slice(0, shown).map((n, i) => {
              const I = ICON[n.type] ?? Bell;
              return (
                <Pressable key={n.id} accessibilityRole="button" onPress={() => { if (!n.is_read) void markAsRead(n.id); if (n.link) openPage(router, n.link); }} style={{ flexDirection: 'row', gap: 12, padding: 16, borderTopWidth: i ? 1 : 0, borderColor: c.glassBorder, backgroundColor: n.is_read ? undefined : 'rgba(4,120,87,0.05)' }}>
                  <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.bgSecondary, alignItems: 'center', justifyContent: 'center' }}><I size={18} color={c.accentText} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: 'bold', color: c.textPrimary }}>{!n.is_read && <Text accessibilityLabel="New: " style={{ color: c.accentPrimary }}>● </Text>}{n.title}</Text>
                    <Text style={{ fontSize: 14, color: c.textSecondary, marginTop: 2 }}>{n.message}</Text>
                    <Text style={{ fontSize: 12, color: c.textSecondary, marginTop: 4 }}>{new Date(n.created_at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</Text>
                  </View>
                  {!!n.link && <ChevronRight size={18} color={c.textSecondary} style={{ alignSelf: 'center' }} />}
                </Pressable>
              );
            })}
          </Card>
        )}
      {list.length > shown && <Button kind="secondary" onPress={() => setShown(shown + PAGE)}>Show more</Button>}
    </Page>
  );
}
