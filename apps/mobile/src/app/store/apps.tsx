import React, { useCallback, useEffect, useState } from 'react';
import { Image, Linking, Text, TextInput, View } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { Code, Filter, Package, Plus, Search, ShieldCheck, Upload } from 'lucide-react-native';
import { Badge, Bone, Button, Card, Chip, Empty, Field, Label, Page, Pick, Sheet, type Tone } from '@/components/ui/Kit';
import { webLink } from '@/lib/links';
import { useLive } from '@/lib/liveSync';
import { SERVICE_CATEGORIES } from '@/lib/platformConstants';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { useThemeColors } from '@/theme';

interface StoreApp { id: string; app_name: string; app_category: string; app_logo_url: string | null; integration_status: 'pending' | 'integrated' | 'suspended'; api_key_hint: string | null; unclaimed_nrt: number; claimed_nrt: number; source: string; sp_service_name: string | null; sp_logo_url: string | null; sp_verified: boolean | null; [url: `${string}_url`]: string | null }
const STATUS: Record<StoreApp['integration_status'], [string, Tone]> = { integrated: ['Integrated', 'green'], pending: ['Pending', 'amber'], suspended: ['Suspended', 'red'] };
const LINKS = [['web_url', 'Web'], ['android_url', 'Android'], ['ios_url', 'iOS'], ['steam_url', 'Steam'], ['playstation_url', 'PS'], ['xbox_url', 'Xbox']] as const;
const BLANK = { name: '', category: 'Other', description: '' };

export default function StoreApps() {
  const c = useThemeColors(), id = useAuthStore((s) => s.user?.id), { showToast } = useToastStore();
  const [apps, setApps] = useState<StoreApp[] | null>(null), [storeId, setStoreId] = useState(''), [failed, setFailed] = useState(false);
  const [search, setSearch] = useState(''), [category, setCategory] = useState('All'), [status, setStatus] = useState('All');
  const [sheet, setSheet] = useState<'' | 'filter' | 'add' | 'list'>(''), [form, setForm] = useState(BLANK), [list, setList] = useState(''), [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const { data: sp } = await supabase.from('store_profiles').select('id').eq('user_id', id).maybeSingle();
    if (!sp) { setApps([]); return; }
    setStoreId(sp.id);
    const { data, error } = await supabase.from('store_platform_apps_view').select('*').eq('store_id', sp.id).order('created_at', { ascending: false });
    setFailed(!!error); if (!error) setApps((data ?? []) as StoreApp[]);
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  useLive(['services', 'campaigns'], () => void load());

  const insert = async (rows: { app_name: string; app_category: string; app_description: string | null; source: string }[], done: string) => {
    if (!storeId) { showToast('Create a store service first.', 'warning'); return; }
    setBusy(true);
    const { error } = await supabase.from('store_platform_apps').insert(rows.map((r) => ({ ...r, store_id: storeId, integration_status: 'pending' })));
    setBusy(false);
    if (error) { showToast(error.message || 'The app could not be added', 'danger'); return; }
    showToast(done, 'success'); setSheet(''); setForm(BLANK); setList(''); void load();
  };
  const names = list.split('\n').map((l) => l.split(',').map((x) => x.trim().replace(/^"|"$/g, ''))).filter((x) => x[0] && x[0].toLowerCase() !== 'name');

  const all = apps ?? [], q = search.toLowerCase(), filtered = category !== 'All' || status !== 'All';
  const shown = all.filter((a) => (!q || a.app_name.toLowerCase().includes(q) || (a.sp_service_name ?? '').toLowerCase().includes(q)) && (category === 'All' || a.app_category === category) && (status === 'All' || a.integration_status === status));
  const square = (I: typeof Plus, label: string, onPress: () => void, main = false, on = false) => <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 44, height: 44, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: main ? 0 : 1, borderColor: on ? c.accentPrimary : c.glassBorder, backgroundColor: main ? c.accentFill : c.bgSecondary }}><I size={17} color={main ? '#fff' : on ? c.accentText : c.textSecondary} /></Pressable>;

  return (
    <Page back title="Store Apps" subtitle="The apps your store offers" refresh={load}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {([['Total Apps', String(all.length), c.blue], ['Integrated', String(all.filter((a) => a.integration_status === 'integrated').length), c.success], ['Unclaimed NRT', all.reduce((n, a) => n + (Number(a.unclaimed_nrt) || 0), 0).toFixed(2), c.amber]] as const).map(([k, v, ink]) => (
          <Card key={k} style={{ flex: 1, padding: 12 }}><Text style={{ fontSize: 12, fontWeight: 'bold', color: c.textSecondary }}>{k}</Text><Text numberOfLines={1} style={{ fontSize: 18, fontWeight: '900', marginTop: 4, color: ink }}>{v}</Text></Card>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: c.glassBorder, backgroundColor: c.bgSecondary }}><Search size={15} color={c.textSecondary} /><TextInput accessibilityLabel="Search apps" value={search} onChangeText={setSearch} placeholder="Search apps..." placeholderTextColor={c.textSecondary} style={{ flex: 1, minWidth: 0, height: 42, fontSize: 14, color: c.textPrimary }} /></View>
        {square(Filter, 'Filter', () => setSheet('filter'), false, filtered)}{square(Upload, 'Add many apps', () => setSheet('list'))}{square(Plus, 'Add app', () => setSheet('add'), true)}
      </View>
      {!apps && !failed ? [1, 2, 3].map((i) => <Bone key={i} height={96} />)
        : failed && !apps ? <Empty icon={Package} title="Your apps did not load" message="Check your connection, then try again." action={{ label: 'Try again', onPress: () => void load() }} />
        : !shown.length ? <Empty icon={Package} title="No Apps Found" message={all.length ? 'No apps match your current filters.' : 'Add your first app. When providers register services on your platform, they are linked on their own.'} action={all.length ? undefined : { label: 'Add App', onPress: () => setSheet('add') }} />
        : shown.map((a) => {
          const name = a.sp_service_name || a.app_name, logo = a.sp_logo_url || a.app_logo_url, [label, tone] = STATUS[a.integration_status] ?? STATUS.pending;
          return (
            <Card key={a.id} style={{ flexDirection: 'row', gap: 16 }}>
              <View style={{ width: 48, height: 48, borderRadius: 20, overflow: 'hidden', backgroundColor: c.bgSecondary, borderWidth: 1, borderColor: c.glassBorder, alignItems: 'center', justifyContent: 'center' }}>{logo ? <Image source={{ uri: logo }} style={{ width: '100%', height: '100%' }} /> : <Text style={{ fontSize: 18, fontWeight: '900', color: c.accentText }}>{name[0]?.toUpperCase()}</Text>}</View>
              <View style={{ flex: 1, gap: 8 }}>
                <View><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 14, fontWeight: 'bold', color: c.textPrimary }}>{name}</Text>{a.sp_verified && <ShieldCheck size={13} color={c.success} />}</View><Text style={{ fontSize: 12, color: c.textSecondary }}>{a.app_category}</Text></View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                  <Badge tone={tone}>{label}</Badge>{a.source === 'auto_linked' ? <Badge tone="blue">Auto</Badge> : a.source === 'csv_import' ? <Badge tone="purple">List</Badge> : null}
                  {!!a.api_key_hint && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Code size={10} color={c.textSecondary} /><Text style={{ fontSize: 12, fontFamily: 'monospace', color: c.textSecondary }}>{a.api_key_hint}</Text></View>}
                </View>
                <View style={{ flexDirection: 'row', gap: 20 }}>{([['Unclaimed', a.unclaimed_nrt, c.amber], ['Claimed', a.claimed_nrt, c.success]] as const).map(([k, v, ink]) => <View key={k}><Text style={{ fontSize: 12, fontWeight: 'bold', color: c.textSecondary }}>{k}</Text><Text style={{ fontSize: 12, fontWeight: '900', color: ink }}>{Number(v || 0).toFixed(4)} NRT</Text></View>)}</View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{LINKS.map(([k, text]) => { const u = webLink(a[k]); return u && <Pressable key={k} accessibilityRole="link" hitSlop={8} onPress={() => void Linking.openURL(u)}><Text style={{ fontSize: 12, fontWeight: 'bold', color: c.accentText }}>{text}</Text></Pressable>; })}</View>
              </View>
            </Card>
          );
        })}

      <Sheet open={sheet === 'filter'} onClose={() => setSheet('')} title="Filters">
        <View><Label>Category</Label><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{SERVICE_CATEGORIES.map((x) => <Chip key={x} on={category === x} onPress={() => setCategory(x)}>{x}</Chip>)}</View></View>
        <View><Label>Integration status</Label><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{['All', ...Object.keys(STATUS)].map((x) => <Chip key={x} on={status === x} onPress={() => setStatus(x)}>{x === 'All' ? x : STATUS[x as keyof typeof STATUS][0]}</Chip>)}</View></View>
        <View style={{ flexDirection: 'row', gap: 12 }}><Button kind="secondary" style={{ flex: 1 }} onPress={() => { setCategory('All'); setStatus('All'); setSheet(''); }}>Clear</Button><Button style={{ flex: 1 }} onPress={() => setSheet('')}>Apply</Button></View>
      </Sheet>
      <Sheet open={sheet === 'add'} onClose={() => setSheet('')} title="Add App Manually">
        <Field label="App / Service Name *" value={form.name} onChangeText={(name) => setForm({ ...form, name })} placeholder="e.g. Netflix, Spotify, PlayStation Store" />
        <Pick label="Category" placeholder="Other" value={form.category} options={SERVICE_CATEGORIES.filter((x) => x !== 'All').map((x) => ({ value: x, label: x }))} onChange={(x) => setForm({ ...form, category: x })} />
        <Field label="Description (Optional)" multiline value={form.description} onChangeText={(description) => setForm({ ...form, description })} placeholder="Brief description of this app/service..." />
        <Text style={{ fontSize: 12, lineHeight: 18, color: c.textSecondary }}>It shows as integrated once its provider registers the service and links it to your store.</Text>
        <Button icon={Plus} busy={busy} disabled={!form.name.trim()} onPress={() => void insert([{ app_name: form.name.trim(), app_category: form.category, app_description: form.description.trim() || null, source: 'manual' }], 'App added.')}>Add App</Button>
      </Sheet>
      <Sheet open={sheet === 'list'} onClose={() => setSheet('')} title="Add many apps" subtitle="One app on each line: name, category, description">
        <Field label="Your list" multiline value={list} onChangeText={setList} placeholder={'Netflix, Streaming, Video streaming\nSpotify, Music'} style={{ minHeight: 160 }} autoCorrect={false} />
        <Button icon={Upload} busy={busy} disabled={!names.length} onPress={() => void insert(names.map((x) => ({ app_name: x[0], app_category: x[1] || 'Other', app_description: x[2] || null, source: 'csv_import' })), `${names.length} ${names.length === 1 ? 'app' : 'apps'} added.`)}>{names.length ? `Add ${names.length} ${names.length === 1 ? 'app' : 'apps'}` : 'Add apps'}</Button>
      </Sheet>
    </Page>
  );
}
