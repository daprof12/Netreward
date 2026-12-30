import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { ExternalLink, Plus, Trash2 } from 'lucide-react-native';
import { AddChannelSheet } from '@/components/creator';
import { Bone, Button, Card, Empty, Page } from '@/components/ui/Kit';
import { PlatformLogoCircle } from '@/components/ui/PlatformLogos';
import { PLATFORMS, useCreatorChannels } from '@/hooks/useCreatorChannels';
import { confirmAction } from '@/lib/confirm';
import { hasEnded } from '@/lib/creatorTasks';
import { webLink } from '@/lib/links';
import { useLive } from '@/lib/liveSync';
import { supabase } from '@/lib/supabase';
import { useThemeColors } from '@/theme';

export default function CreatorAccounts() {
  const c = useThemeColors(), { channels, loading, failed, saving, load, add, remove } = useCreatorChannels();
  const [openFor, setOpenFor] = useState<Record<string, number>>({}), [form, setForm] = useState<string | null>(null);
  const count = useCallback(async () => {
    const { data } = await supabase.from('earning_tasks').select('promotion_channels, end_date').eq('status', 'active');
    const n: Record<string, number> = {};
    for (const t of data ?? []) if (!hasEnded(t)) for (const ch of t.promotion_channels ?? []) n[ch] = (n[ch] ?? 0) + 1;
    setOpenFor(n);
  }, []);
  useEffect(() => { void count(); }, [count]);
  useLive(['earning_tasks'], () => void count());

  const campaigns = (key: string) => { const n = openFor[key] ?? 0; return n ? `${n} open ${n === 1 ? 'campaign' : 'campaigns'}` : 'No open campaign now'; };
  const missing = PLATFORMS.filter((p) => !channels.some((a) => a.platform === p.key)).sort((a, b) => (openFor[b.key] ?? 0) - (openFor[a.key] ?? 0));
  const note = (key: string) => ({ fontSize: 12, color: openFor[key] ? c.accentText : c.textSecondary, fontWeight: openFor[key] ? ('bold' as const) : ('400' as const) });
  const drop = async (i: number) => { if (await confirmAction({ title: `Remove ${channels[i]?.platform || 'this account'}?`, message: 'You can no longer join new campaigns with it. Posts you already sent stay.', confirmLabel: 'Remove', danger: true })) await remove(i); };

  return (
    <Page title="My channels" subtitle="You join a campaign with one of these. Reviewers check that your post is on the same channel." refresh={load}
      right={!failed && channels.length > 0 ? <Button icon={Plus} onPress={() => setForm('')}>Add</Button> : undefined}>
      {loading ? [1, 2, 3].map((i) => <Bone key={i} height={80} />) : failed ? <Empty icon={ExternalLink} title="Your channels did not load" message="Check your connection, then try again." action={{ label: 'Try again', onPress: () => void load() }} /> : (
        <>
          {channels.length > 0 && (
            <View style={{ gap: 12 }}>
              {channels.map((a, i) => (
                <Card key={a.url} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <PlatformLogoCircle platform={a.platform} size={44} iconSize={20} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: 'bold', color: c.textPrimary }}>{a.handle || a.url.replace(/^https?:\/\/(www\.)?/, '')}</Text>
                    <Text style={{ fontSize: 12, color: c.textSecondary }}>{PLATFORMS.find((p) => p.key === a.platform)?.label || a.platform}, <Text style={note(a.platform)}>{campaigns(a.platform).toLowerCase()}</Text></Text>
                  </View>
                  <Pressable accessibilityRole="link" accessibilityLabel={`Open ${a.handle || a.platform}`} hitSlop={8} onPress={() => { const u = webLink(a.url); if (u) void Linking.openURL(u); }}><ExternalLink size={18} color={c.textSecondary} /></Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${a.handle || a.platform}`} hitSlop={8} disabled={saving} onPress={() => void drop(i)} style={{ marginLeft: 8 }}><Trash2 size={18} color={c.error} /></Pressable>
                </Card>
              ))}
            </View>
          )}
          {missing.length > 0 && (
            <View style={{ gap: 12 }}>
              <Text style={{ fontSize: 16, fontWeight: 'bold', color: c.textPrimary }}>{channels.length ? 'Add another channel' : 'Where do you post?'}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {missing.map((p) => (
                  <Card key={p.key} onPress={() => setForm(p.key)} style={{ flexGrow: 1, flexBasis: '45%', gap: 12 }}>
                    <PlatformLogoCircle platform={p.key} size={36} iconSize={18} />
                    <View><Text style={{ fontSize: 14, fontWeight: 'bold', color: c.textPrimary }}>{p.label}</Text><Text style={note(p.key)}>{campaigns(p.key)}</Text></View>
                  </Card>
                ))}
              </View>
            </View>
          )}
        </>
      )}
      <AddChannelSheet open={form !== null} start={form ?? ''} saving={saving} onClose={() => setForm(null)} onAdd={add} />
    </Page>
  );
}
