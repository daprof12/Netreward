import { create } from 'zustand';
import NetInfo from '@react-native-community/netinfo';
import * as SecureStore from 'expo-secure-store';
import meter from '../../modules/data-meter';
import { customStorage } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { makeReports, pickCampaign, type Sample, type UsageReport } from '@/lib/usageReports';

/*
 * Measures this phone's internet use for the provider campaigns the person joined (Android only). Off until the person switches it on.
 * The counting is in modules/data-meter; here it becomes reports for the server, which decides what is paid.
 */
const onKey = (id: string) => `nrt_measure_${id}`, listKey = (id: string) => `nrt_usage_${id}`, WIFI = 'nrt_wifi_provider';
const BATCH = 100; // the server takes at most 100 reports at a time

interface MeasureState {
  /** False on iPhone, in a browser and in old builds. */
  available: boolean;
  on: boolean;
  /** When reports last reached the server. */
  sentAt: number | null;
  /** This phone is not in the person's list of devices, so nothing can be reported. */
  notLinked: boolean;
  load: (userId: string) => Promise<void>;
  setOn: (userId: string, on: boolean) => Promise<void>;
  send: (userId: string) => Promise<void>;
  /** On sign-out: the next person's use is not this person's. The choice stays for the next sign-in. */
  leave: () => void;
}

let busy = false, askedAt = 0;

/** The provider behind the Wi-Fi, looked up while the phone is on it. */
async function wifiProvider() {
  const saved = (await customStorage.getItem(WIFI)) ?? '';
  const net = await NetInfo.fetch();
  if (net.type !== 'wifi' || Date.now() - askedAt < 15 * 60_000) return saved;
  const { data, error } = await supabase.functions.invoke('get-location');
  const name = String(data?.org || data?.isp || '');
  if (error || !name) return saved;
  askedAt = Date.now();
  await customStorage.setItem(WIFI, name);
  return name;
}

export const useMeasureStore = create<MeasureState>((set, get) => ({
  available: !!meter, on: false, sentAt: null, notLinked: false,

  load: async (userId) => {
    if (!meter) return;
    const on = (await customStorage.getItem(onKey(userId))) === 'on';
    if (on) meter.start(userId); else meter.stop();
    set({ on, sentAt: null, notLinked: false });
    if (on) await get().send(userId);
  },

  setOn: async (userId, on) => {
    if (!meter) return;
    if (on) meter.start(userId);
    else { await get().send(userId); meter.stop(); await customStorage.removeItem(listKey(userId)); }
    await customStorage.setItem(onKey(userId), on ? 'on' : 'off');
    set({ on, notLinked: false });
    if (on) await get().send(userId);
  },

  send: async (userId) => {
    if (!meter || busy) return;
    busy = true;
    try {
      const device = await SecureStore.getItemAsync('nrt_device_fingerprint');
      const { data: linked, error: noAnswer } = await supabase.from('devices').select('id').eq('user_id', userId).eq('fingerprint', device ?? '').maybeSingle();
      if (noAnswer) return; // offline: the phone keeps counting
      set({ notLinked: !linked });
      if (!linked || !device) return;
      const { data, error } = await supabase.from('user_campaigns').select('campaign:campaigns!inner(id, network:networks!inner(name))')
        .eq('user_id', userId).eq('campaign.status', 'active').order('enrolled_at', { ascending: false });
      if (error) return;
      const joined = (data ?? []).map((r: any) => ({ id: r.campaign.id as string, name: String(r.campaign.network.name ?? '') }));
      const provider = { w: await wifiProvider(), c: meter.carrier() };

      const samples: Sample[] = JSON.parse(meter.read(userId));
      let list: UsageReport[] = JSON.parse((await customStorage.getItem(listKey(userId))) || '[]');
      if (samples.length) {
        const known = new Set(list.map((r) => r.session_id));
        list = [...list, ...makeReports(samples, Date.now(), device, (kind) => pickCampaign(joined, provider[kind])).filter((r) => !known.has(r.session_id))].slice(-400);
        await customStorage.setItem(listKey(userId), JSON.stringify(list)); // kept until the server has them
        meter.drop(samples[samples.length - 1].e);
      }
      while (list.length) {
        const { error: refused } = await supabase.functions.invoke('tracking', { body: { events: list.slice(0, BATCH) } });
        if (refused) return;
        list = list.slice(BATCH);
        await customStorage.setItem(listKey(userId), JSON.stringify(list));
        set({ sentAt: Date.now() });
      }
    } catch (e) {
      console.warn('Usage not sent', e); // tried again in a few minutes
    } finally {
      busy = false;
    }
  },

  leave: () => { meter?.stop(); set({ on: false, sentAt: null, notLinked: false }); },
}));
