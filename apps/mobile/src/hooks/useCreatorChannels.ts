import { useCallback, useEffect, useState } from 'react';
import { webLink } from '@/lib/links';
import { useLive } from '@/lib/liveSync';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';

export interface Channel { platform: string; url: string; handle: string }
export const PLATFORMS = [
  { key: 'instagram', label: 'Instagram', urlPattern: 'https://instagram.com/' },
  { key: 'tiktok', label: 'TikTok', urlPattern: 'https://tiktok.com/@' },
  { key: 'youtube', label: 'YouTube', urlPattern: 'https://youtube.com/@' },
  { key: 'twitter', label: 'Twitter / X', urlPattern: 'https://x.com/' },
  { key: 'facebook', label: 'Facebook', urlPattern: 'https://facebook.com/' },
  { key: 'snapchat', label: 'Snapchat', urlPattern: 'https://snapchat.com/add/' },
  { key: 'telegram', label: 'Telegram', urlPattern: 'https://t.me/' },
  { key: 'whatsapp', label: 'WhatsApp', urlPattern: 'https://wa.me/' },
  { key: 'blog', label: 'Blog / Website', urlPattern: 'https://' },
];

/** The social media profiles a creator posts from. */
export function useCreatorChannels() {
  const { user, profile, active_role } = useAuthStore();
  const { showToast } = useToastStore();
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true), [failed, setFailed] = useState(false), [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!user?.id) return;
    const { data, error } = await supabase.from('influencer_profiles').select('social_links').eq('user_id', user.id).maybeSingle();
    // Saving writes the whole list, so an empty list after a failed load would wipe it.
    setFailed(!!error);
    if (!error) setChannels(Array.isArray(data?.social_links) ? data.social_links : []);
    setLoading(false);
  }, [user?.id]);
  useEffect(() => { void load(); }, [load]);
  useLive(['influencer_profiles'], () => void load());

  /** Makes the account a creator account. */
  const becomeCreator = async () => {
    if (active_role === 'influencer' || !user?.id) return true;
    const { error } = await supabase.from('users').update({ role: 'influencer', active_role: 'influencer', is_influencer: true }).eq('id', user.id);
    if (error) { showToast(error.message, 'danger'); return false; }
    await useAuthStore.getState().refreshProfile();
    return true;
  };

  const save = async (next: Channel[]) => {
    if (!user?.id || failed) return false;
    setSaving(true);
    try {
      if (!(await becomeCreator())) return false;
      const { error } = await supabase.from('influencer_profiles').upsert({ user_id: user.id, display_name: profile?.display_name || 'Influencer', social_links: next }, { onConflict: 'user_id' });
      if (error) { showToast(error.message, 'danger'); return false; }
      setChannels(next); showToast('Your channels are saved.', 'success');
      return true;
    } finally { setSaving(false); }
  };

  const add = async (c: Channel) => {
    const url = webLink(c.url.trim());
    if (!url) { showToast('Enter the full address of your profile, starting with https://', 'warning'); return false; }
    const same = (u: string) => u.replace(/\/$/, '').toLowerCase();
    if (channels.some((a) => same(a.url) === same(url))) { showToast('You already added this profile.', 'warning'); return false; }
    return save([...channels, { ...c, url }]);
  };
  return { channels, loading, failed, saving, load, add, remove: (i: number) => save(channels.filter((_, n) => n !== i)), becomeCreator };
}
