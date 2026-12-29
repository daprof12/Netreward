import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ExternalLink, Eye, FileText, Heart, MessageSquare, Send, Share2, Users } from 'lucide-react-native';
import { POST_TONE, PostSteps } from '@/components/creator';
import { Badge, Bone, Button, Card, Chip, Empty, Page, Stats } from '@/components/ui/Kit';
import { PlatformLogoCircle } from '@/components/ui/PlatformLogos';
import { channelName, nrt, postStatus, POST_STATUS, type PostStatus } from '@/lib/creatorTasks';
import { webLink } from '@/lib/links';
import { useLive } from '@/lib/liveSync';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import { useThemeColors } from '@/theme';

const RESULTS = [['views', 'Views', Eye], ['likes', 'Likes', Heart], ['comments', 'Comments', MessageSquare], ['shares', 'Shares', Share2], ['referrals', 'Sign-ups', Users]] as const;
type Post = { id: string; status: PostStatus; submission_url: string | null; nrt_earned: number | null; enrolled_at: string; submitted_at: string | null; promotion_channel: string; earning_tasks: { title: string } | null } & Record<(typeof RESULTS)[number][0], number | null>;
const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n));

export default function CreatorPosts() {
  const c = useThemeColors(), router = useRouter(), id = useAuthStore((s) => s.user?.id);
  const [posts, setPosts] = useState<Post[] | null>(null), [failed, setFailed] = useState(false), [filter, setFilter] = useState<'all' | PostStatus>('all');
  const load = useCallback(async () => {
    if (!id) return;
    const { data, error } = await supabase.from('earning_task_enrollments').select('*, earning_tasks(title, cover_image_url)').eq('user_id', id).order('enrolled_at', { ascending: false });
    setFailed(!!error); if (!error) setPosts(data as Post[]);
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  useLive(['earning_task_enrollments'], () => void load());

  const all = posts ?? [], count = (s: PostStatus) => all.filter((p) => p.status === s).length, shown = filter === 'all' ? all : all.filter((p) => p.status === filter);
  const sum = (list: Post[], f: (p: Post) => number | null) => list.reduce((n, p) => n + Number(f(p) || 0), 0);
  return (
    <Page title="My posts" subtitle="See where each post is on its way to being paid." refresh={load}>
      <Stats lead loading={!posts && !failed} items={[['Earned', `${nrt(sum(all.filter((p) => p.status === 'paid'), (p) => p.nrt_earned))} NRT`], ['Posts', nrt(all.length)], ['In review', nrt(count('submitted'))], ['Views', nrt(sum(all, (p) => p.views))]]} />
      {all.length > 1 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(['all', ...(Object.keys(POST_STATUS) as PostStatus[]).filter(count)] as const).map((k) => <Chip key={k} on={filter === k} onPress={() => setFilter(k)}>{k === 'all' ? `All ${all.length}` : `${POST_STATUS[k].label} ${count(k)}`}</Chip>)}
        </View>
      )}
      {failed && !posts ? <Empty icon={FileText} title="Your posts did not load" message="Check your connection, then try again." action={{ label: 'Try again', onPress: () => void load() }} />
        : !posts ? [1, 2].map((i) => <Bone key={i} height={176} />)
        : !shown.length ? <Empty icon={FileText} title="No posts yet" message="Join a campaign and publish your first post." action={{ label: 'See open campaigns', onPress: () => router.navigate('/earning-tasks' as any) }} />
        : shown.map((p) => {
          const link = webLink(p.submission_url), again = p.status === 'enrolled' || p.status === 'rejected';
          return (
            <Card key={p.id} style={{ gap: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <PlatformLogoCircle platform={p.promotion_channel} size={44} iconSize={20} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 16, fontWeight: 'bold', color: c.textPrimary }}>{p.earning_tasks?.title ?? 'A campaign that has closed'}</Text>
                  <Text style={{ fontSize: 12, color: c.textSecondary }}>{channelName(p.promotion_channel)}, {p.submitted_at ? 'sent' : 'joined'} {new Date(p.submitted_at ?? p.enrolled_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
                </View>
                <Badge tone={POST_TONE[p.status] ?? 'blue'}>{p.status === 'paid' ? `+${nrt(p.nrt_earned)} NRT` : postStatus(p.status).label}</Badge>
              </View>
              <PostSteps status={p.status} />
              {(p.status === 'approved' || p.status === 'paid') && (
                <View style={{ flexDirection: 'row', backgroundColor: c.bgSecondary, borderRadius: 20, padding: 12 }}>
                  {RESULTS.map(([key, label, I]) => <View key={key} style={{ flex: 1, alignItems: 'center', gap: 4 }}><I size={15} color={c.textSecondary} /><Text style={{ fontSize: 11, color: c.textSecondary }}>{label}</Text><Text style={{ fontSize: 14, fontWeight: 'bold', color: c.textPrimary }}>{short(Number(p[key] ?? 0))}</Text></View>)}
                </View>
              )}
              {(link || again) && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {link && <Button kind="secondary" icon={ExternalLink} style={{ flex: 1 }} onPress={() => void Linking.openURL(link)}>Open my post</Button>}
                  {again && <Button icon={Send} style={{ flex: 1 }} onPress={() => router.navigate({ pathname: '/earning-tasks', params: { send: p.id } } as any)}>{p.status === 'rejected' ? 'Send again' : 'Send the link'}</Button>}
                </View>
              )}
            </Card>
          );
        })}
    </Page>
  );
}
