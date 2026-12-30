import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Linking, Text, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowRight, CalendarDays, CheckCircle, ChevronDown, ChevronUp, Copy, Download, FileText, MapPin, Megaphone, Plus, Send, Trophy } from 'lucide-react-native';
import { AddChannelSheet, POST_TONE, PostSteps } from '@/components/creator';
import { Badge, Bone, Button, Card, Chip, Empty, Field, Page, Pick, RoundButton, Sheet, Stats, Tabs } from '@/components/ui/Kit';
import { PlatformLogo, PlatformLogoCircle } from '@/components/ui/PlatformLogos';
import { useCreatorChannels, type Channel } from '@/hooks/useCreatorChannels';
import { COUNTRIES } from '@/lib/countries';
import { bonuses, channelName, countriesText, hasEnded, nrt, postStatus, taskDates, type CreatorTask, type PostStatus } from '@/lib/creatorTasks';
import { webLink } from '@/lib/links';
import { useLive } from '@/lib/liveSync';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { useThemeColors } from '@/theme';

interface Post { id: string; task_id: string; status: PostStatus; promotion_channel: string; nrt_earned: number }
const PAYS = [['When it is approved', 'The fixed price of the campaign.'], ['After 24 hours', 'A bonus for a strong first day, if the campaign has one.'], ['After 7 days', 'A second bonus when people keep watching.']];

export default function EarningTasks() {
  const c = useThemeColors(), router = useRouter(), { send } = useLocalSearchParams<{ send?: string }>();
  const { user, profile, active_role } = useAuthStore(), { showToast } = useToastStore();
  const { channels, saving, add, becomeCreator } = useCreatorChannels();
  const isCreator = active_role === 'influencer';
  const [tasks, setTasks] = useState<CreatorTask[]>([]), [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true), [failed, setFailed] = useState(false), [busy, setBusy] = useState(false);
  const [view, setView] = useState<'open' | 'mine'>('open'), [channel, setChannel] = useState('all'), [brief, setBrief] = useState('');
  const [joining, setJoining] = useState<CreatorTask | null>(null), [form, setForm] = useState({ country: '', platform: '' });
  const [sending, setSending] = useState(''), [address, setAddress] = useState(''), [adding, setAdding] = useState(false), [copied, setCopied] = useState('');

  const load = useCallback(async () => {
    if (!user?.id) return;
    const [t, p] = await Promise.all([supabase.from('earning_tasks').select('*').order('created_at', { ascending: false }), supabase.from('earning_task_enrollments').select('*').eq('user_id', user.id)]);
    setFailed(!!(t.error || p.error));
    if (!t.error) setTasks((t.data ?? []) as CreatorTask[]);
    if (!p.error) setPosts((p.data ?? []) as Post[]);
    setLoading(false);
  }, [user?.id]);
  useEffect(() => { void load(); }, [load]);
  useLive(['earning_tasks', 'earning_task_enrollments'], () => void load());

  // My posts opens this page with the post whose address should be sent.
  useEffect(() => {
    const post = send && !loading && posts.find((p) => p.id === send);
    if (!post) return;
    setView('mine'); setBrief(post.task_id); setAddress(''); setSending(post.id); router.setParams({ send: undefined } as any);
  }, [send, loading, posts, router]);

  const of = (t: CreatorTask) => posts.filter((p) => p.task_id === t.id);
  const free = (t: CreatorTask): Channel[] => channels.filter((a) => t.promotion_channels?.includes(a.platform) && !of(t).some((p) => p.promotion_channel === a.platform));
  const open = tasks.filter((t) => t.status === 'active' && !hasEnded(t)), own = tasks.filter((t) => of(t).length), base = view === 'open' ? open : own;
  const kinds = [...new Set(base.flatMap((t) => t.promotion_channels ?? []))], shown = base.filter((t) => channel === 'all' || t.promotion_channels?.includes(channel));
  const lands = useMemo(() => COUNTRIES.map((x) => ({ value: x.name, label: x.name })), []);

  const start = async (t: CreatorTask) => {
    const mine = free(t);
    if (!mine.length) { showToast(`Add your ${(t.promotion_channels ?? []).map(channelName).join(' or ')} account first.`, 'warning'); setAdding(true); return; }
    if (!(await becomeCreator())) return;
    setForm({ country: profile?.country ?? '', platform: mine[0].platform }); setJoining(t);
  };
  const join = async () => {
    const link = joining && free(joining).find((a) => a.platform === form.platform)?.url;
    if (!joining || !link || !form.country) return;
    setBusy(true);
    const { error } = await supabase.from('earning_task_enrollments').insert({ task_id: joining.id, user_id: user?.id, country: form.country, promotion_channel: form.platform, channel_link: link });
    setBusy(false);
    if (error) { showToast(error.message || 'You could not join. The campaign may not accept this channel.', 'danger'); return; }
    setJoining(null); setView('mine'); showToast('You joined. Publish your post, then send us the link.', 'success'); void load();
  };
  const submit = async () => {
    const url = webLink(address.trim());
    if (!url) { showToast('Enter the full address of your post, starting with https://', 'warning'); return; }
    setBusy(true);
    const { error } = await supabase.from('earning_task_enrollments').update({ submission_url: url, status: 'submitted', submitted_at: new Date().toISOString() }).eq('id', sending);
    setBusy(false);
    if (error) { showToast(error.message || 'Your post could not be sent.', 'danger'); return; }
    setSending(''); showToast('Sent. We will review your post.', 'success'); void load();
  };
  const h4 = { fontSize: 14, fontWeight: 'bold' as const, color: c.textPrimary }, text = { fontSize: 14, lineHeight: 21, color: c.textSecondary };

  return (
    <Page title="Earn with posts" subtitle="Tell your followers about a campaign and get paid in NRT." refresh={load} back={!isCreator} right={<RoundButton icon={Trophy} label="Leaderboard" onPress={() => router.push('/wallet/leaderboard')} />}>
      {isCreator ? (
        <Stats lead loading={loading} items={[['Earned', `${nrt(posts.filter((p) => p.status === 'paid').reduce((n, p) => n + Number(p.nrt_earned || 0), 0))} NRT`], ['Open campaigns', String(open.length)], ['Waiting for you', String(posts.filter((p) => p.status === 'enrolled' || p.status === 'rejected').length)], ['In review', String(posts.filter((p) => p.status === 'submitted').length)]]} />
      ) : (
        <View style={{ borderRadius: 24, backgroundColor: '#07380a', padding: 24, gap: 16 }}>
          <Text style={{ fontSize: 20, fontWeight: '900', color: '#fff' }}>One post can pay you three times</Text>
          {PAYS.map(([title, t], i) => <View key={title} style={{ borderTopWidth: 2, borderStyle: i ? 'dashed' : 'solid', borderColor: i ? 'rgba(111,216,53,0.6)' : '#6fd835', paddingTop: 12 }}><Text style={{ fontWeight: 'bold', color: '#fff' }}>{title}</Text><Text style={{ fontSize: 14, marginTop: 4, color: 'rgba(255,255,255,0.8)' }}>{t}</Text></View>)}
          <Pressable accessibilityRole="button" onPress={() => setAdding(true)} style={{ minHeight: 44, borderRadius: 20, backgroundColor: '#fff', flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 14, fontWeight: 'bold', color: '#07380a' }}>Add your channel and start</Text><ArrowRight size={16} color="#07380a" /></Pressable>
        </View>
      )}

      <View style={{ gap: 12 }}>
        <Tabs value={view} onChange={(v) => { setView(v); setChannel('all'); }} items={[['open', 'Open', loading ? '' : open.length], ['mine', 'Joined', loading ? '' : own.length]]} />
        {kinds.length > 1 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{['all', ...kinds].map((k) => <Chip key={k} on={channel === k} onPress={() => setChannel(k)} icon={k !== 'all' && <PlatformLogo platform={k} size={14} color={channel === k ? '#fff' : c.textPrimary} />}>{k === 'all' ? 'All channels' : channelName(k)}</Chip>)}</View>}
      </View>

      {loading ? [1, 2, 3].map((i) => <Bone key={i} height={160} />)
        : failed && !tasks.length ? <Empty icon={Megaphone} title="The campaigns did not load" message="Check your connection, then try again." action={{ label: 'Try again', onPress: () => void load() }} />
        : !shown.length ? (view === 'open' ? <Empty icon={Megaphone} title="No campaign is open today" message="Add your channels now, so you are ready when the next one opens." action={{ label: 'Add a channel', onPress: () => setAdding(true) }} /> : <Empty icon={FileText} title="You have not joined a campaign yet" message="Pick one from the open campaigns to make your first post." action={{ label: 'See open campaigns', onPress: () => setView('open') }} />)
        : shown.map((t) => {
          const mine = of(t), wide = brief === t.id, running = t.status === 'active' && !hasEnded(t), dates = taskDates(t);
          return (
            <Card key={t.id} style={{ gap: 16 }}>
              <View style={{ flexDirection: 'row', gap: 16 }}>
                {t.cover_image_url ? <Image source={{ uri: t.cover_image_url }} style={{ width: 80, height: 80, borderRadius: 20 }} /> : <View style={{ width: 80, height: 80, borderRadius: 20, backgroundColor: '#07380a', alignItems: 'center', justifyContent: 'center' }}><Megaphone size={30} color="#6fd835" /></View>}
                <View style={{ flex: 1 }}><Text style={{ fontSize: 16, fontWeight: 'bold', color: c.textPrimary }}>{t.title}</Text>{!!t.description && <Text numberOfLines={2} style={[text, { marginTop: 4 }]}>{t.description}</Text>}</View>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
                <View><Text style={{ fontSize: 24, fontWeight: '900', color: c.accentText }}>{nrt(t.price_nrt)} NRT</Text><Text style={{ fontSize: 12, color: c.textSecondary }}>for an approved post{bonuses(t) > 0 && `, bonuses up to ${nrt(bonuses(t))}`}</Text></View>
                <View style={{ flexDirection: 'row', gap: 6 }}>{(t.promotion_channels ?? []).map((ch) => <View key={ch} accessible accessibilityLabel={channelName(ch)}><PlatformLogoCircle platform={ch} size={28} iconSize={14} /></View>)}</View>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 }}>
                <View style={{ flexDirection: 'row', gap: 6 }}><MapPin size={14} color={c.textSecondary} /><Text style={{ fontSize: 12, color: c.textSecondary }}>{countriesText(t)}</Text></View>
                {!!dates && <View style={{ flexDirection: 'row', gap: 6 }}><CalendarDays size={14} color={c.textSecondary} /><Text style={{ fontSize: 12, color: c.textSecondary }}>{dates}</Text></View>}
                {!running && dates !== 'Ended' && <Text style={{ fontSize: 12, color: c.textSecondary }}>Closed for new posts</Text>}
              </View>
              {mine.map((p) => (
                <View key={p.id} style={{ borderRadius: 20, backgroundColor: c.bgSecondary, padding: 16, gap: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><PlatformLogo platform={p.promotion_channel} size={16} color={c.textPrimary} /><Text style={[h4, { flex: 1 }]}>{channelName(p.promotion_channel)}</Text><Badge tone={POST_TONE[p.status] ?? 'blue'}>{p.status === 'paid' ? `Paid ${nrt(p.nrt_earned)} NRT` : postStatus(p.status).label}</Badge></View>
                  <PostSteps status={p.status} />
                  {(p.status === 'enrolled' || p.status === 'rejected') && <Button icon={Send} onPress={() => { setAddress(''); setSending(p.id); }}>{p.status === 'rejected' ? 'Send the link again' : 'Send the link to my post'}</Button>}
                </View>
              ))}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button kind="secondary" icon={wide ? ChevronUp : ChevronDown} style={{ flex: 1 }} onPress={() => setBrief(wide ? '' : t.id)}>{wide ? 'Hide the brief' : 'Read the brief'}</Button>
                {running && (!mine.length || free(t).length > 0) && <Button kind={mine.length ? 'secondary' : 'primary'} icon={mine.length ? Plus : undefined} style={{ flex: 1 }} onPress={() => void start(t)}>{mine.length ? 'Another channel' : 'Join'}</Button>}
              </View>
              {wide && (
                <View style={{ borderTopWidth: 1, borderColor: c.glassBorder, paddingTop: 16, gap: 20 }}>
                  {t.instructions ? <View style={{ gap: 6 }}><Text style={h4}>What to show</Text><Text style={text}>{t.instructions}</Text></View> : <Text style={text}>This campaign has no extra instructions. Follow the description above.</Text>}
                  {!!t.script_example && (
                    <View style={{ gap: 6 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={[h4, { flex: 1 }]}>Words you can use</Text>
                        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => { void Clipboard.setStringAsync(t.script_example!); setCopied(t.id); setTimeout(() => setCopied(''), 2000); }} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>{copied === t.id ? <CheckCircle size={14} color={c.accentText} /> : <Copy size={14} color={c.accentText} />}<Text style={{ fontSize: 12, fontWeight: 'bold', color: c.accentText }}>{copied === t.id ? 'Copied' : 'Copy'}</Text></Pressable></View>
                      <Text style={{ fontSize: 14, lineHeight: 21, color: c.textPrimary, backgroundColor: c.bgSecondary, borderRadius: 20, padding: 16 }}>{t.script_example}</Text>
                    </View>
                  )}
                  {!!t.resources?.length && <View style={{ gap: 8 }}><Text style={h4}>Pictures and files</Text>{t.resources.map((r, i) => { const u = webLink(r.url); return u && <Pressable key={i} accessibilityRole="link" onPress={() => void Linking.openURL(u)} style={{ minHeight: 44, flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 16, borderRadius: 20, backgroundColor: c.bgSecondary }}><Download size={16} color={c.accentText} /><Text numberOfLines={1} style={{ flex: 1, fontSize: 14, color: c.textPrimary }}>{r.name}</Text></Pressable>; })}</View>}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                    {([['Approved', `${nrt(t.price_nrt)} NRT`], Number(t.bonus_24h_nrt) > 0 && ['After 24 hours', `up to ${nrt(t.bonus_24h_nrt)} NRT`], Number(t.bonus_7d_nrt) > 0 && ['After 7 days', `up to ${nrt(t.bonus_7d_nrt)} NRT`], t.payout_cap_nrt && ['Campaign limit', `${nrt(t.payout_cap_nrt)} NRT`]].filter(Boolean) as [string, string][]).map(([k, v]) => <View key={k} style={{ flexBasis: '45%', flexGrow: 1 }}><Text style={{ fontSize: 12, color: c.textSecondary }}>{k}</Text><Text style={h4}>{v}</Text></View>)}
                  </View>
                </View>
              )}
            </Card>
          );
        })}

      <Sheet open={!!joining} onClose={() => setJoining(null)} title="Join this campaign" subtitle="Where will you post?">
        <Pick label="Your country" placeholder="Select country" value={form.country} options={lands} onChange={(country) => setForm({ ...form, country })} />
        <Pick label="Channel" placeholder="Select channel" value={form.platform} options={joining ? free(joining).map((a) => ({ value: a.platform, label: channelName(a.platform), note: a.handle || a.url })) : []} onChange={(platform) => setForm({ ...form, platform })} />
        <Button busy={busy} disabled={!form.country || !form.platform} onPress={() => void join()}>{busy ? 'Joining…' : 'Join'}</Button>
      </Sheet>
      <Sheet open={!!sending} onClose={() => setSending('')} title="Send us your post" subtitle="Paste the full address of the post you published">
        <Field label="Address of your post" value={address} onChangeText={setAddress} placeholder="https://tiktok.com/@you/video/123..." keyboardType="url" autoCapitalize="none" autoCorrect={false} />
        <Button icon={Send} busy={busy} disabled={!address} onPress={() => void submit()}>{busy ? 'Sending…' : 'Send for review'}</Button>
      </Sheet>
      <AddChannelSheet open={adding} saving={saving} onClose={() => setAdding(false)} onAdd={add} />
    </Page>
  );
}
