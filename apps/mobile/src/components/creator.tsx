// Parts shared by the pages for creators: how far a post is, and the form for a new channel.
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { Check, CheckCircle, X } from 'lucide-react-native';
import { Button, Field, Label, Sheet, type Tone } from '@/components/ui/Kit';
import { PlatformLogo } from '@/components/ui/PlatformLogos';
import { PLATFORMS, type Channel } from '@/hooks/useCreatorChannels';
import { postStatus, type PostStatus } from '@/lib/creatorTasks';
import { useThemeColors } from '@/theme';

export const POST_TONE: Record<PostStatus, Tone> = { enrolled: 'blue', submitted: 'amber', approved: 'green', rejected: 'red', paid: 'green' };
const STEPS = ['Joined', 'Sent', 'Approved', 'Paid'], REACHED: Record<string, number> = { enrolled: 1, submitted: 2, rejected: 2, approved: 3, paid: 4 };

export function PostSteps({ status }: { status: string }) {
  const c = useThemeColors(), reached = REACHED[status] ?? 1;
  return (
    <View accessible accessibilityLabel={`Status: ${postStatus(status).label}. ${postStatus(status).next}`}>
      <View style={{ flexDirection: 'row' }}>
        {STEPS.map((step, i) => {
          const done = i < reached, stopped = status === 'rejected' && i === 2;
          return (
            <View key={step} style={{ flex: 1, alignItems: 'center' }}>
              {i > 0 && <View style={{ position: 'absolute', top: 11, right: '50%', width: '100%', height: 2, backgroundColor: done ? c.accentPrimary : c.glassBorder }} />}
              <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: done || stopped ? 0 : 1, borderColor: c.glassBorder, backgroundColor: stopped ? '#DC2626' : done ? c.accentFill : c.bgSecondary }}>
                {stopped ? <X size={13} color="#fff" /> : done ? <Check size={13} color="#fff" /> : <Text style={{ fontSize: 12, fontWeight: 'bold', color: c.textSecondary }}>{i + 1}</Text>}
              </View>
              <Text style={{ marginTop: 4, fontSize: 12, fontWeight: done || stopped ? '600' : '400', color: done || stopped ? c.textPrimary : c.textSecondary }}>{stopped ? 'Not approved' : step}</Text>
            </View>
          );
        })}
      </View>
      <Text style={{ marginTop: 8, fontSize: 12, textAlign: 'center', color: c.textSecondary }}>{postStatus(status).next}</Text>
    </View>
  );
}

export function AddChannelSheet({ open, start, saving, onClose, onAdd }: { open: boolean; start?: string; saving: boolean; onClose: () => void; onAdd: (c: Channel) => Promise<boolean> }) {
  const c = useThemeColors(), [v, setV] = useState<Channel>({ platform: '', url: '', handle: '' });
  useEffect(() => { if (open) setV({ platform: start ?? '', url: '', handle: '' }); }, [open, start]);
  return (
    <Sheet open={open} onClose={onClose} title="Add a channel" subtitle="Use the profile you will post from">
      <View>
        <Label>Channel</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {PLATFORMS.map((p) => {
            const on = v.platform === p.key;
            return (
              <Pressable key={p.key} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setV({ ...v, platform: p.key })} style={{ flexGrow: 1, flexBasis: '30%', alignItems: 'center', gap: 8, padding: 12, borderRadius: 20, borderWidth: 1, borderColor: on ? c.accentPrimary : c.glassBorder, backgroundColor: on ? 'rgba(4,120,87,0.1)' : c.bgSecondary }}>
                <PlatformLogo platform={p.key} size={22} color={on ? c.accentText : c.textSecondary} />
                <Text style={{ fontSize: 12, fontWeight: '500', color: on ? c.accentText : c.textSecondary }}>{p.label.split(' ')[0]}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <Field label="Name on the channel" value={v.handle} onChangeText={(handle) => setV({ ...v, handle })} placeholder="@yourhandle" autoCapitalize="none" autoCorrect={false} />
      <Field label="Address of your profile" value={v.url} onChangeText={(url) => setV({ ...v, url })} placeholder={`${PLATFORMS.find((p) => p.key === v.platform)?.urlPattern || 'https://'}yourprofile`} keyboardType="url" autoCapitalize="none" autoCorrect={false} />
      <Button icon={CheckCircle} busy={saving} disabled={!v.platform || !v.url} onPress={async () => { if (await onAdd(v)) onClose(); }}>{saving ? 'Saving…' : 'Add channel'}</Button>
    </Sheet>
  );
}
