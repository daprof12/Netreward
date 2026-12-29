import { ModalFrame } from '@/components/ui/Modal';
import { confirmAction } from '@/lib/confirm';
import { useState, useEffect, useCallback } from 'react';
import { AnimatePresence } from 'framer-motion';
import { CheckCircle, ExternalLink, Loader2, Plus, Trash2, X } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState';
import { hasEnded } from '@/lib/creatorTasks';
import { usePageTitle } from '@/hooks/usePageTitle';
import { webLink } from '@/lib/links';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { PlatformLogo, PlatformLogoCircle } from '@/components/ui/PlatformLogos';
import type { LegacyPlatformKey } from '@/hooks/useLinkedAccounts';

interface SocialAccount {
  platform: LegacyPlatformKey | string;
  url: string;
  handle: string;
}

const PLATFORMS = [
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

export default function InfluencerAccounts() {
  usePageTitle('My channels');
  const { user, profile } = useAuthStore();
  const { showToast } = useToastStore();
  const [socialLinks, setSocialLinks] = useState<SocialAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  /** Open campaigns for each channel. */
  const [openFor, setOpenFor] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newAccount, setNewAccount] = useState({ platform: '', url: '', handle: '' });

  const fetchProfile = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    const [mine, tasks] = await Promise.all([
      supabase.from('influencer_profiles').select('social_links').eq('user_id', user.id).maybeSingle(),
      supabase.from('earning_tasks').select('promotion_channels, end_date').eq('status', 'active'),
    ]);
    // Saving writes the whole list, so an empty list after a failed load would wipe it.
    setFailed(!!mine.error);
    setSocialLinks(Array.isArray(mine.data?.social_links) ? mine.data.social_links : []);
    const count: Record<string, number> = {};
    for (const t of tasks.data ?? []) if (!hasEnded(t)) for (const ch of t.promotion_channels ?? []) count[ch] = (count[ch] ?? 0) + 1;
    setOpenFor(count);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => { fetchProfile(); }, [fetchProfile]);

  const save = async (updated: SocialAccount[]) => {
    if (!user?.id) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('influencer_profiles')
        .upsert({ user_id: user.id, display_name: profile?.display_name || 'Influencer', social_links: updated }, { onConflict: 'user_id' });
      if (error) throw error;
      setSocialLinks(updated);
      showToast('Your channels are saved.', 'success');
      return true;
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const addAccount = async () => {
    if (!newAccount.platform || !newAccount.url) return;
    const url = webLink(newAccount.url.trim());
    if (!url) { showToast('Enter the full address of your profile, starting with https://', 'warning'); return; }
    if (socialLinks.some(a => a.url.replace(/\/$/, '').toLowerCase() === url.replace(/\/$/, '').toLowerCase())) { showToast('You already added this profile.', 'warning'); return; }
    if (!(await save([...socialLinks, { ...newAccount, url }]))) return;
    setShowAddModal(false);
    setNewAccount({ platform: '', url: '', handle: '' });
  };

  const removeAccount = async (index: number) => {
    if (!(await confirmAction({ title: `Remove ${socialLinks[index]?.platform || 'this account'}?`, message: 'You can no longer join new campaigns with it. Posts you already sent stay.', confirmLabel: 'Remove', danger: true }))) return;
    const updated = socialLinks.filter((_, i) => i !== index);
    await save(updated);
  };

  const add = (platform = '') => { setNewAccount({ platform, url: '', handle: '' }); setShowAddModal(true); };
  const missing = PLATFORMS.filter(p => !socialLinks.some(a => a.platform === p.key)).sort((a, b) => (openFor[b.key] ?? 0) - (openFor[a.key] ?? 0));
  const campaigns = (key: string) => { const n = openFor[key] ?? 0; return n ? `${n} open ${n === 1 ? 'campaign' : 'campaigns'}` : 'No open campaign now'; };

  return (
    <div className="min-h-screen bg-bg-primary pb-24">
      <div className="mx-auto max-w-3xl space-y-6 px-4 pt-6">
        <header className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-text-primary">My channels</h1>
            <p className="mt-1 text-sm text-text-secondary">You join a campaign with one of these. Reviewers check that your post is on the same channel.</p>
          </div>
          {!failed && socialLinks.length > 0 && <button onClick={() => add()} className="btn btn-primary shrink-0"><Plus size={16} /> Add</button>}
        </header>

        {loading ? (
          <div className="space-y-3" role="status" aria-label="Loading your channels">{[1, 2, 3].map(i => <Skeleton key={i} className="h-20 w-full rounded-2xl" />)}</div>
        ) : failed ? (
          <EmptyState icon={<ExternalLink size={28} />} title="Your channels did not load" message="Check your connection, then try again." action={{ label: 'Try again', onClick: fetchProfile }} />
        ) : (
          <>
            {socialLinks.length > 0 && (
              <ul className="space-y-3">
                {socialLinks.map((acct, i) => (
                  <li key={i} className="flex items-center gap-3 rounded-2xl border border-glass-border bg-bg-card p-4">
                    <PlatformLogoCircle platform={(acct.platform as LegacyPlatformKey)} size={44} iconSize={20} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-bold text-text-primary">{acct.handle || acct.url.replace(/^https?:\/\/(www\.)?/, '')}</p>
                      <p className="text-xs text-text-secondary">{PLATFORMS.find(p => p.key === acct.platform)?.label || acct.platform}, <span className={openFor[acct.platform] ? 'font-bold text-accent-primary' : ''}>{campaigns(acct.platform).toLowerCase()}</span></p>
                    </div>
                    <a aria-label={`Open ${acct.handle || acct.platform} in a new tab`} href={webLink(acct.url) || undefined} target="_blank" rel="noopener noreferrer" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-text-secondary hover:bg-bg-secondary hover:text-text-primary"><ExternalLink size={18} /></a>
                    <button aria-label={`Remove ${acct.handle || acct.platform}`} disabled={saving} onClick={() => removeAccount(i)} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-red-500 hover:bg-red-500/10"><Trash2 size={18} /></button>
                  </li>
                ))}
              </ul>
            )}

            {missing.length > 0 && (
              <section>
                <h2 className="mb-3 text-base font-bold text-text-primary">{socialLinks.length ? 'Add another channel' : 'Where do you post?'}</h2>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {missing.map(p => (
                    <button key={p.key} onClick={() => add(p.key)} className="flex min-w-0 flex-col items-start gap-3 rounded-2xl border border-glass-border bg-bg-card p-4 text-left transition-colors hover:border-accent-primary">
                      <PlatformLogoCircle platform={p.key as LegacyPlatformKey} size={36} iconSize={18} />
                      <span className="min-w-0"><span className="block text-sm font-bold text-text-primary">{p.label}</span><span className={`text-xs ${openFor[p.key] ? 'font-bold text-accent-primary' : 'text-text-secondary'}`}>{campaigns(p.key)}</span></span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* Add Account Modal */}
      <AnimatePresence>
        {showAddModal && (
          <ModalFrame onClose={() => setShowAddModal(false)} position="bottom" className="relative w-full max-w-lg bg-bg-card border-t border-glass-border rounded-t-3xl p-6 pb-10 overflow-y-auto max-h-[92dvh]">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h3 className="text-lg font-black text-text-primary">Add a channel</h3>
                  <p className="text-xs text-text-secondary">Use the profile you will post from</p>
                </div>
                <button aria-label="Close" onClick={() => setShowAddModal(false)} className="p-2 rounded-xl bg-bg-secondary text-text-secondary">
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-4">
                {/* Platform Select */}
                <div>
                  <label className="block text-xs font-bold text-text-secondary mb-2">Channel</label>
                  <div className="grid grid-cols-3 gap-2">
                    {PLATFORMS.map(p => {
                      const isSelected = newAccount.platform === p.key;
                      return (
                        <button
                          key={p.key}
                          onClick={() => setNewAccount(prev => ({ ...prev, platform: p.key }))}
                          className={`flex flex-col items-center gap-2 p-3 rounded-xl border text-xs font-medium transition-all ${
                            isSelected
                              ? 'border-accent-primary bg-accent-primary/10 text-accent-primary'
                              : 'border-glass-border bg-bg-secondary text-text-secondary hover:text-text-primary'
                          }`}
                        >
                          <PlatformLogo platform={p.key as LegacyPlatformKey} size={22} className={isSelected ? 'text-accent-primary' : 'text-text-secondary'} />
                          {p.label.split(' ')[0]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Handle */}
                <div>
                  <label className="block text-xs font-bold text-text-secondary mb-1.5">Name on the channel</label>
                  <input aria-label="Handle / Username"
                    type="text"
                    value={newAccount.handle}
                    onChange={e => setNewAccount(p => ({ ...p, handle: e.target.value }))}
                    placeholder="@yourhandle"
                    className="w-full px-4 py-2.5 bg-bg-secondary border border-glass-border rounded-xl text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
                  />
                </div>

                {/* URL */}
                <div>
                  <label className="block text-xs font-bold text-text-secondary mb-1.5">Address of your profile</label>
                  <input aria-label="Profile URL"
                    type="url"
                    value={newAccount.url}
                    onChange={e => setNewAccount(p => ({ ...p, url: e.target.value }))}
                    placeholder={`${PLATFORMS.find(p => p.key === newAccount.platform)?.urlPattern || 'https://'}yourprofile`}
                    className="w-full px-4 py-2.5 bg-bg-secondary border border-glass-border rounded-xl text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
                  />
                </div>

                <button
                  onClick={addAccount}
                  disabled={saving || !newAccount.platform || !newAccount.url}
                  className="w-full py-3 bg-accent-primary text-white rounded-xl font-bold text-sm active:scale-[0.98] transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {saving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />}
                  {saving ? 'Saving…' : 'Add channel'}
                </button>
              </div>
            </ModalFrame>
        )}
      </AnimatePresence>
    </div>
  );
}
