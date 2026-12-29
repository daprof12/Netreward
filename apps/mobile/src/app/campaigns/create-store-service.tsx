import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowRight, CheckCircle2, Clock, Save } from 'lucide-react-native';
import ApiKeyCard from '@/components/ApiKeyCard';
import MerchantWebhookCard from '@/components/MerchantWebhookCard';
import UsageReportingCard from '@/components/UsageReportingCard';
import { Button, Card, Field, Page, Pick } from '@/components/ui/Kit';
import LogoPicker from '@/components/ui/LogoPicker';
import { webLink } from '@/lib/links';
import { useStoreStore } from '@/stores/useStoreStore';
import { useToastStore } from '@/stores/useToastStore';
import { useThemeColors } from '@/theme';

const CATEGORIES = [
  { value: 'All', label: 'All Categories', note: 'e.g. Play Store, Steam – covers all service types' },
  { value: 'Streaming', label: 'Streaming', note: 'Video, music, podcast streaming' },
  { value: 'SaaS', label: 'SaaS', note: 'Software as a service tools and platforms' },
  { value: 'Gaming', label: 'Gaming', note: 'Games, gaming marketplaces' },
  { value: 'Social', label: 'Social', note: 'Social media, communities' },
  { value: 'Browsing', label: 'Browsing', note: 'Browser-based services' },
  { value: 'Cloud', label: 'Cloud', note: 'Cloud storage, computing' },
  { value: 'Ecommerce', label: 'Ecommerce', note: 'Online shopping and retail' },
  { value: 'Other', label: 'Other', note: 'Other digital services' },
];
const LINKS = [['webUrl', 'Web Platform', 'https://your-store.com'], ['androidUrl', 'Android', 'Play Store or APK URL'], ['iosUrl', 'iOS / Apple', 'App Store URL'], ['linuxUrl', 'Linux / Desktop App', 'Download or install URL']] as const;
const EMPTY = { name: '', description: '', category: '', webUrl: '', androidUrl: '', iosUrl: '', linuxUrl: '', businessAddress: '', businessRegNumber: '' };
const isBadLink = (v: string) => !!v.trim() && !webLink(v.trim());

/** Adds a store service, or edits one when the address has a service id. */
export default function StoreServiceForm() {
  const c = useThemeColors(), router = useRouter(), { id } = useLocalSearchParams<{ id?: string }>();
  const { addStoreService, updateStoreService, replaceServiceKey, services, profileId, isLoading } = useStoreStore(), { showToast } = useToastStore();
  const service = id ? services.find((s) => s.id === id) : undefined, loaded = useRef('');
  const [v, setV] = useState(EMPTY), [logo, setLogo] = useState<string | null>(null), [left, setLeft] = useState<Record<string, boolean>>({}), [step, setStep] = useState<'form' | 'busy' | 'done'>('form');
  const set = (k: keyof typeof EMPTY) => (x: string) => setV((old) => ({ ...old, [k]: x }));

  useEffect(() => {
    if (!id) return;
    if (service) {
      if (loaded.current === service.id) return; // keep unsaved edits when the list reloads
      loaded.current = service.id;
      setV(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, (service as any)[k] || ''])) as typeof EMPTY); setLogo(service.logoUrl || null);
    } else if (profileId && !isLoading) { showToast('Service not found', 'danger'); router.replace('/campaigns?tab=services' as any); }
  }, [id, service, profileId, isLoading, router, showToast]);

  const links = LINKS.map(([k]) => v[k]), ready = !!v.name.trim() && !!v.category && links.some((x) => x.trim()) && !links.some(isBadLink);
  const submit = async () => {
    if (!ready || step === 'busy') return;
    const values = { ...(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()])) as typeof EMPTY), logoUrl: logo || undefined };
    setStep('busy');
    try {
      if (id) { await updateStoreService(id, values); showToast('Service updated', 'success'); router.replace('/campaigns?tab=services' as any); }
      else { await addStoreService(values); setStep('done'); }
    } catch (e: any) { showToast(e.message || 'Could not save the service', 'danger'); setStep('form'); }
  };
  const title = id ? 'Edit Store Service' : 'New Store Service', h3 = { fontSize: 14, fontWeight: 'bold' as const, color: c.textPrimary }, small = { fontSize: 12, lineHeight: 18, color: c.textSecondary, marginTop: 4 }, part = { gap: 16, borderTopWidth: 1, borderTopColor: c.glassBorder, paddingTop: 20 };

  if (id && !service) return <Page back title={title}><ActivityIndicator color={c.accentText} style={{ marginTop: 60 }} /></Page>;
  if (step === 'done') return (
    <Page back title={title}>
      <Card style={{ alignItems: 'center', gap: 12, padding: 24 }}>
        <CheckCircle2 size={48} color={c.success} />
        <Text style={{ fontSize: 20, fontWeight: '900', color: c.textPrimary }}>Service submitted</Text>
        <Text style={{ fontSize: 14, lineHeight: 21, textAlign: 'center', color: c.textSecondary }}>An admin checks it now. Once it is approved you get your API key and can create campaigns.</Text>
        <Button onPress={() => router.replace('/campaigns?tab=services' as any)}>See my services</Button>
      </Card>
    </Page>
  );
  return (
    <Page back title={title}>
      <LogoPicker value={logo} onChange={setLogo} hint="Tap to choose the store logo" />
      <Field label="Store / Business Name *" value={v.name} onChangeText={set('name')} placeholder="e.g. Steam, Play Store, Nike Digital" />
      <Field label="Description" multiline value={v.description} onChangeText={set('description')} placeholder="Briefly describe your store or digital service..." />
      <Pick label="Service Category *" placeholder="Select a category..." value={v.category} options={CATEGORIES} onChange={set('category')} />
      <View style={part}>
        <View><Text style={h3}>Platform URLs *</Text><Text style={small}>Give at least one address where your service can be found.</Text></View>
        {LINKS.map(([k, label, hint]) => <Field key={k} label={label} value={v[k]} onChangeText={set(k)} onBlur={() => setLeft((o) => ({ ...o, [k]: true }))} error={left[k] && isBadLink(v[k]) ? 'Enter the full address, starting with https://' : undefined} placeholder={hint} keyboardType="url" autoCapitalize="none" autoCorrect={false} />)}
      </View>
      <View style={part}>
        <View><Text style={h3}>Business Information <Text style={{ fontWeight: '400', color: c.textSecondary }}>(Optional)</Text></Text><Text style={small}>This helps the admin check your service faster.</Text></View>
        <Field label="Business / Physical Address" value={v.businessAddress} onChangeText={set('businessAddress')} placeholder="e.g. 123 Main St, Lagos, Nigeria" />
        <Field label="Business Registration Number" value={v.businessRegNumber} onChangeText={set('businessRegNumber')} placeholder="e.g. RC1234567" />
      </View>
      {service && (service.verified ? (
        <View style={part}>
          <ApiKeyCard apiKey={service.apiKey} onReplace={() => replaceServiceKey(service.id)} />
          <UsageReportingCard kind="service" id={service.id} />
          <MerchantWebhookCard kind="service" id={service.id} />
        </View>
      ) : <Card style={{ flexDirection: 'row', gap: 12 }}><Clock size={18} color={c.amber} /><Text style={{ flex: 1, fontSize: 12, lineHeight: 18, color: c.textSecondary }}>{service.status === 'suspended' ? 'This service is suspended. Contact support if you think this is a mistake.' : 'This service is waiting for approval. You can still correct it. The API key and usage reporting appear here once it is approved.'}</Text></Card>)}
      <Button icon={id ? Save : ArrowRight} busy={step === 'busy'} disabled={!ready} onPress={() => void submit()}>{id ? 'Save changes' : 'Submit for approval'}</Button>
    </Page>
  );
}
