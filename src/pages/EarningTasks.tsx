import { ModalFrame } from '@/components/ui/Modal';
import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight, CalendarDays, CheckCircle, ChevronDown, Copy, Download, FileText, Loader2, MapPin, Megaphone, Plus, Send, Trash2, Trophy, X
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState';
import PostSteps from '@/components/creator/PostSteps';
import { bonuses, channelName, countriesText, hasEnded, nrt, postStatus, taskDates, type CreatorTask } from '@/lib/creatorTasks';
import { usePageTitle } from '@/hooks/usePageTitle';
import { webLink } from '@/lib/links';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { PlatformLogo, PlatformLogoCircle } from '@/components/ui/PlatformLogos';
import type { LegacyPlatformKey } from '@/hooks/useLinkedAccounts';
import { useLive } from '@/lib/liveSync';

interface Enrollment {
  id: string;
  task_id: string;
  status: string;
  promotion_channel: string;
  channel_link: string;
  submission_url: string;
  nrt_earned: number;
  enrolled_at: string;
}

const COUNTRIES = [
  'Nigeria', 'Ghana', 'Kenya', 'South Africa', 'United States', 'United Kingdom',
  'India', 'Brazil', 'Indonesia', 'Philippines', 'Mexico', 'Egypt',
  'Tanzania', 'Uganda', 'Cameroon', 'Canada', 'Australia', 'Germany',
  'France', 'Japan', 'South Korea', 'China', 'Thailand', 'Vietnam',
  'Colombia', 'Argentina', 'Pakistan', 'Bangladesh', 'Malaysia', 'Turkey'
];

export default function EarningTasks() {
  usePageTitle('Earn with posts');
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, profile, active_role: role } = useAuthStore();
  const [tasks, setTasks] = useState<CreatorTask[]>([]);
  const [enrollments, setEnrollments] = useState<Record<string, Enrollment[]>>({});
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<'open' | 'mine'>('open');
  const [channelFilter, setChannelFilter] = useState('all');
  const [expandedTask, setExpandedTask] = useState<string | null>(null);
  const [showEnrollModal, setShowEnrollModal] = useState<string | null>(null);
  const [showSubmitModal, setShowSubmitModal] = useState<string | null>(null);

  const [enrollForm, setEnrollForm] = useState({ country: '', promotion_channel: '', channel_link: '' });
  const [submissionUrl, setSubmissionUrl] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkSaving, setLinkSaving] = useState(false);
  const [linkedAccounts, setLinkedAccounts] = useState<{platform: string; url: string; handle: string}[]>([]);
  const [newSocialAccount, setNewSocialAccount] = useState({ platform: '', url: '', handle: '' });

  useEffect(() => {
    if (user?.id) {
      supabase.from('influencer_profiles').select('social_links').eq('user_id', user.id).maybeSingle()
        .then(({ data, error }) => {
          if (!error && data?.social_links) {
            setLinkedAccounts(data.social_links);
          }
        });
    }
  }, [user?.id]);
  const { showToast } = useToastStore();

  const fetchTasks = useCallback(async () => {
    setFailed(false);
    try {
      const { data, error } = await supabase
        .from('earning_tasks')
        .select('*')
                .order('created_at', { ascending: false });
      if (error) throw error;
      setTasks((data || []) as CreatorTask[]);

      if (user?.id) {
        const { data: enrollData, error: enrollError } = await supabase
          .from('earning_task_enrollments')
          .select('*')
          .eq('user_id', user.id);

        if (enrollError) throw enrollError;
        const map: Record<string, Enrollment[]> = {};
        (enrollData || []).forEach(e => {
          if (!map[e.task_id]) map[e.task_id] = [];
          map[e.task_id].push(e);
        });
        setEnrollments(map);
      }
    } catch (err) {
      console.error('Failed to fetch tasks:', err);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => { fetchTasks(); }, [fetchTasks]);
  useLive(['earning_tasks', 'earning_task_enrollments'], fetchTasks);

  // My posts links here with the post whose address should be sent.
  useEffect(() => {
    const id = params.get('send');
    if (!id || loading) return;
    const task = Object.entries(enrollments).find(([, list]) => list.some(e => e.id === id))?.[0];
    if (task) { setView('mine'); setExpandedTask(task); setShowSubmitModal(id); }
    setParams({}, { replace: true });
  }, [params, loading, enrollments, setParams]);

  const handleEnroll = async (taskId: string) => {
    if (!enrollForm.country || !enrollForm.promotion_channel || !enrollForm.channel_link) return;
    setActionLoading(true);
    try {
      const { error } = await supabase.from('earning_task_enrollments').insert({
        task_id: taskId,
        user_id: user?.id,
        country: enrollForm.country,
        promotion_channel: enrollForm.promotion_channel,
        channel_link: enrollForm.channel_link,
      });
      if (error) {
        showToast(error.message || 'You could not join. The campaign may not accept this channel.', 'error');
        throw error;
      }
      setShowEnrollModal(null);
      setView('mine');
      showToast('You joined. Publish your post, then send us the link.', 'success');
      setEnrollForm({ country: '', promotion_channel: '', channel_link: '' });
      fetchTasks();
    } catch (err) {
      console.error('Enrollment failed:', err);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmit = async (enrollmentId: string) => {
    if (!submissionUrl || !enrollmentId) return;
    const postUrl = webLink(submissionUrl.trim());
    if (!postUrl) { showToast('Enter the full address of your post, starting with https://', 'warning'); return; }
    setActionLoading(true);
    try {
      const { error } = await supabase.from('earning_task_enrollments')
        .update({ submission_url: postUrl, status: 'submitted', submitted_at: new Date().toISOString() })
        .eq('id', enrollmentId);
      if (error) {
        showToast(error.message || 'Submission failed.', 'error');
        throw error;
      }
      setShowSubmitModal(null);
      setSubmissionUrl('');
      showToast('Sent. We will review your post.', 'success');
      fetchTasks();
    } catch (err) {
      console.error('Submission failed:', err);
    } finally {
      setActionLoading(false);
    }
  };

  const LINK_PLATFORMS = [
    { key: 'instagram', label: 'Instagram', urlPattern: 'https://instagram.com/' },
    { key: 'tiktok', label: 'TikTok', urlPattern: 'https://tiktok.com/@' },
    { key: 'youtube', label: 'YouTube', urlPattern: 'https://youtube.com/@' },
    { key: 'twitter', label: 'Twitter', urlPattern: 'https://x.com/' },
    { key: 'facebook', label: 'Facebook', urlPattern: 'https://facebook.com/' },
    { key: 'snapchat', label: 'Snapchat', urlPattern: 'https://snapchat.com/add/' },
    { key: 'telegram', label: 'Telegram', urlPattern: 'https://t.me/' },
    { key: 'whatsapp', label: 'WhatsApp', urlPattern: 'https://wa.me/' },
    { key: 'blog', label: 'Blog', urlPattern: 'https://' },
  ];

  const addSocialAccount = async () => {
    if (!newSocialAccount.platform || !newSocialAccount.url) return;
    const url = webLink(newSocialAccount.url.trim());
    if (!url) { showToast('Enter the full address of your profile, starting with https://', 'warning'); return; }
    const updated = [...linkedAccounts, { ...newSocialAccount, url }];
    setLinkedAccounts(updated);
    setNewSocialAccount({ platform: '', url: '', handle: '' });
  };

  const removeSocialAccount = (index: number) => {
    setLinkedAccounts(prev => prev.filter((_, i) => i !== index));
  };

  const saveInfluencerAccounts = async () => {
    if (!user?.id || linkedAccounts.length === 0) return;
    setLinkSaving(true);
    try {
      if (role !== 'influencer') {
        const { error } = await supabase
          .from('users')
          .update({ role: 'influencer', active_role: 'influencer', is_influencer: true })
          .eq('id', user.id);
        if (error) throw error;
      }

      const { error: upsertError } = await supabase
        .from('influencer_profiles')
        .upsert(
          { user_id: user.id, display_name: profile?.display_name || 'Influencer', social_links: linkedAccounts },
          { onConflict: 'user_id' }
        );
      if (upsertError) throw upsertError;

      setShowLinkModal(false);
      
      if (role !== 'influencer') {
        showToast('You are a creator now. Pick a campaign to start.', 'success');
        navigate('/earning-tasks');
        setTimeout(() => window.location.reload(), 100);
      } else {
        showToast('Social accounts updated!', 'success');
        fetchTasks();
      }
    } catch (err: any) {
      console.error('Failed to save accounts:', err);
      showToast(err.message || 'Failed to save accounts', 'error');
    } finally {
      setLinkSaving(false);
    }
  };

  const copyScript = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2000);
  };

  const isCreator = role === 'influencer';
  const mine = Object.values(enrollments).flat();
  const joined = (t: CreatorTask) => (enrollments[t.id] ?? []).length > 0;
  const open = tasks.filter(t => t.status === 'active' && !hasEnded(t));
  const own = tasks.filter(joined);
  const base = view === 'open' ? open : own;
  const channels = [...new Set(base.flatMap(t => t.promotion_channels ?? []))];
  const filteredTasks = base.filter(t => channelFilter === 'all' || t.promotion_channels?.includes(channelFilter));
  const earned = mine.filter(e => e.status === 'paid').reduce((sum, e) => sum + Number(e.nrt_earned || 0), 0);
  const toPost = mine.filter(e => e.status === 'enrolled' || e.status === 'rejected').length;
  const inReview = mine.filter(e => e.status === 'submitted').length;

  const join = async (task: CreatorTask, free: { platform: string; url: string }[]) => {
    if (!free.length) {
      showToast(`Add your ${(task.promotion_channels ?? []).map(channelName).join(' or ')} account first.`, 'warning');
      setShowLinkModal(true);
      return;
    }
    if (!isCreator && user?.id) {
      const { error } = await supabase.from('users').update({ role: 'influencer', active_role: 'influencer', is_influencer: true }).eq('id', user.id);
      if (error) { showToast(error.message, 'error'); return; }
    }
    setShowEnrollModal(task.id);
    setEnrollForm({ country: '', promotion_channel: free[0].platform, channel_link: free[0].url });
  };

  return (
    <div className="min-h-screen bg-bg-primary pb-24">
      <div className="mx-auto max-w-3xl space-y-5 px-4 pt-6">
        <header className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-text-primary">Earn with posts</h1>
            <p className="mt-1 text-sm text-text-secondary">Tell your followers about a campaign and get paid in NRT.</p>
          </div>
          <button onClick={() => navigate('/leaderboard')} className="btn btn-secondary shrink-0 px-3" aria-label="Leaderboard"><Trophy size={18} /><span className="hidden sm:inline">Leaderboard</span></button>
        </header>

        {isCreator ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Earned', `${nrt(earned)} NRT`],
              ['Open campaigns', String(open.length)],
              ['Waiting for you', String(toPost)],
              ['In review', String(inReview)],
            ].map(([label, value], i) => (
              <div key={label} className={`min-w-0 rounded-2xl p-4 ${i === 0 ? 'bg-[#07380a] text-white' : 'border border-glass-border bg-bg-card text-text-primary'}`}>
                {loading ? <Skeleton className="h-7 w-16" /> : <p className="truncate text-xl font-black tabular-nums">{value}</p>}
                <p className={`mt-1 text-xs ${i === 0 ? 'text-white/80' : 'text-text-secondary'}`}>{label}</p>
              </div>
            ))}
          </div>
        ) : (
          <section className="rounded-3xl bg-[#07380a] p-6 text-white">
            <h2 className="text-xl font-black">One post can pay you three times</h2>
            <ol className="mt-4 grid gap-4 sm:grid-cols-3">
              {[
                ['When it is approved', 'The fixed price of the campaign.'],
                ['After 24 hours', 'A bonus for a strong first day, if the campaign has one.'],
                ['After 7 days', 'A second bonus when people keep watching.'],
              ].map(([title, text], i) => (
                <li key={title} className={`border-t-2 pt-3 ${i ? 'border-dashed border-[#6fd835]/60' : 'border-[#6fd835]'}`}>
                  <p className="font-bold">{title}</p>
                  <p className="mt-1 text-sm text-white/80">{text}</p>
                </li>
              ))}
            </ol>
            <button onClick={() => setShowLinkModal(true)} className="btn mt-6 w-full bg-white text-[#07380a] hover:bg-white/90 sm:w-auto">Add your channel and start <ArrowRight size={16} /></button>
          </section>
        )}

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-bg-secondary p-1" role="group" aria-label="Show">
            {([['open', 'Open', open.length], ['mine', 'Joined', own.length]] as const).map(([key, label, count]) => (
              <button key={key} aria-pressed={view === key} onClick={() => { setView(key); setChannelFilter('all'); }}
                className={`min-h-11 rounded-lg text-sm font-bold transition-colors ${view === key ? 'bg-bg-card text-text-primary shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}>
                {label} <span className="font-medium text-text-secondary">{loading ? '' : count}</span>
              </button>
            ))}
          </div>
          {channels.length > 1 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Channel">
              {['all', ...channels].map(key => (
                <button key={key} aria-pressed={channelFilter === key} onClick={() => setChannelFilter(key)}
                  className={`flex min-h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold transition-colors ${channelFilter === key ? 'bg-accent-primary text-white' : 'border border-glass-border bg-bg-card text-text-primary'}`}>
                  {key !== 'all' && <PlatformLogo platform={key as LegacyPlatformKey} size={14} />}{key === 'all' ? 'All channels' : channelName(key)}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <div className="space-y-3" role="status" aria-label="Loading campaigns">{[1, 2, 3].map(i => <Skeleton key={i} className="h-40 w-full rounded-2xl" />)}</div>
        ) : failed ? (
          <EmptyState icon={<Megaphone size={28} />} title="The campaigns did not load" message="Check your connection, then try again." action={{ label: 'Try again', onClick: fetchTasks }} />
        ) : filteredTasks.length === 0 ? (
          view === 'open'
            ? <EmptyState icon={<Megaphone size={28} />} title="No campaign is open today" message="Add your channels now, so you are ready when the next one opens." action={{ label: 'Add a channel', onClick: () => setShowLinkModal(true) }} />
            : <EmptyState icon={<FileText size={28} />} title="You have not joined a campaign yet" message="Pick one from the open campaigns to make your first post." action={{ label: 'See open campaigns', onClick: () => setView('open') }} />
        ) : (
          <ul className="space-y-4">
            {filteredTasks.map(task => {
              const posts = enrollments[task.id] ?? [];
              const isExpanded = expandedTask === task.id;
              const free = linkedAccounts.filter(a => task.promotion_channels?.includes(a.platform) && !posts.some(p => p.promotion_channel === a.platform));
              const running = task.status === 'active' && !hasEnded(task);
              const dates = taskDates(task);
              return (
                <li key={task.id} className="overflow-hidden rounded-2xl border border-glass-border bg-bg-card">
                  <div className="p-4 sm:p-5">
                    <div className="flex gap-4">
                      {task.cover_image_url
                        ? <img src={task.cover_image_url} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" />
                        : <div className="grid h-20 w-20 shrink-0 place-items-center rounded-xl bg-[#07380a] text-[#6fd835]"><Megaphone size={30} /></div>}
                      <div className="min-w-0 flex-1">
                        <h3 className="text-base font-bold leading-snug text-text-primary [overflow-wrap:anywhere]">{task.title}</h3>
                        {task.description && <p className="mt-1 line-clamp-2 text-sm text-text-secondary">{task.description}</p>}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                      <div>
                        <p className="text-2xl font-black tabular-nums text-accent-primary">{nrt(task.price_nrt)} NRT</p>
                        <p className="text-xs text-text-secondary">for an approved post{bonuses(task) > 0 && `, bonuses up to ${nrt(bonuses(task))}`}</p>
                      </div>
                      <div className="flex gap-1.5">
                        {(task.promotion_channels ?? []).map(ch => <span key={ch} title={channelName(ch)}><PlatformLogoCircle platform={ch as LegacyPlatformKey} size={28} iconSize={14} /><span className="sr-only">{channelName(ch)}</span></span>)}
                      </div>
                    </div>

                    <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary">
                      <span className="flex items-center gap-1.5"><MapPin size={14} />{countriesText(task)}</span>
                      {dates && <span className="flex items-center gap-1.5"><CalendarDays size={14} />{dates}</span>}
                      {!running && dates !== 'Ended' && <span>Closed for new posts</span>}
                    </p>

                    {posts.map(post => (
                      <div key={post.id} className="mt-4 rounded-xl bg-bg-secondary p-4">
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-sm font-bold text-text-primary"><PlatformLogo platform={post.promotion_channel as LegacyPlatformKey} size={16} />{channelName(post.promotion_channel)}</span>
                          <span className={`rounded-md px-2 py-1 text-xs font-bold ${postStatus(post.status).badge}`}>{post.status === 'paid' ? `Paid ${nrt(post.nrt_earned)} NRT` : postStatus(post.status).label}</span>
                        </div>
                        <PostSteps status={post.status} />
                        {(post.status === 'enrolled' || post.status === 'rejected') && (
                          <button onClick={() => { setSubmissionUrl(''); setShowSubmitModal(post.id); }} className="btn btn-primary mt-3 w-full"><Send size={16} />{post.status === 'rejected' ? 'Send the link again' : 'Send the link to my post'}</button>
                        )}
                      </div>
                    ))}

                    <div className="mt-4 flex gap-2">
                      <button aria-expanded={isExpanded} onClick={() => setExpandedTask(isExpanded ? null : task.id)} className="btn btn-secondary flex-1">
                        {isExpanded ? 'Hide the brief' : 'Read the brief'} <ChevronDown size={16} className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                      </button>
                      {running && (posts.length === 0 || free.length > 0) && (
                        <button disabled={actionLoading} onClick={() => join(task, free)} className={`btn flex-1 ${posts.length ? 'btn-secondary' : 'btn-primary'}`}>
                          {posts.length ? <><Plus size={16} /> Another channel</> : 'Join'}
                        </button>
                      )}
                    </div>
                  </div>

                  <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                        <div className="space-y-5 border-t border-glass-border p-4 sm:p-5">
                          {task.instructions
                            ? <div><h4 className="mb-1.5 text-sm font-bold text-text-primary">What to show</h4><p className="whitespace-pre-wrap text-sm leading-relaxed text-text-secondary">{task.instructions}</p></div>
                            : <p className="text-sm text-text-secondary">This campaign has no extra instructions. Follow the description above.</p>}
                          {task.script_example && (
                            <div>
                              <div className="mb-1.5 flex items-center justify-between">
                                <h4 className="text-sm font-bold text-text-primary">Words you can use</h4>
                                <button onClick={() => copyScript(task.script_example!)} className="flex min-h-10 items-center gap-1.5 px-2 text-xs font-bold text-accent-primary">{copiedScript ? <><CheckCircle size={14} /> Copied</> : <><Copy size={14} /> Copy</>}</button>
                              </div>
                              <p className="whitespace-pre-wrap rounded-xl bg-bg-secondary p-4 text-sm leading-relaxed text-text-primary">{task.script_example}</p>
                            </div>
                          )}
                          {!!task.resources?.length && (
                            <div>
                              <h4 className="mb-1.5 text-sm font-bold text-text-primary">Pictures and files</h4>
                              <ul className="space-y-2">
                                {task.resources.map((r, i) => {
                                  const href = webLink(r.url);
                                  return href && <li key={i}><a href={href} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2 rounded-xl bg-bg-secondary px-4 text-sm text-text-primary hover:bg-glass-border"><Download size={16} className="shrink-0 text-accent-primary" /><span className="truncate">{r.name}</span></a></li>;
                                })}
                              </ul>
                            </div>
                          )}
                          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                            {[
                              ['Approved', `${nrt(task.price_nrt)} NRT`],
                              ...(Number(task.bonus_24h_nrt) > 0 ? [['After 24 hours', `up to ${nrt(task.bonus_24h_nrt)} NRT`]] : []),
                              ...(Number(task.bonus_7d_nrt) > 0 ? [['After 7 days', `up to ${nrt(task.bonus_7d_nrt)} NRT`]] : []),
                              ...(task.payout_cap_nrt ? [['Campaign limit', `${nrt(task.payout_cap_nrt)} NRT`]] : []),
                            ].map(([k, v]) => <div key={k}><dt className="text-xs text-text-secondary">{k}</dt><dd className="font-bold text-text-primary">{v}</dd></div>)}
                          </dl>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <AnimatePresence>
        {showEnrollModal && (
          <ModalFrame onClose={() => setShowEnrollModal(null)} position="bottom" className="w-full max-w-md bg-bg-card border-t border-glass-border rounded-t-3xl p-6 overflow-y-auto max-h-[92dvh] pb-[calc(env(safe-area-inset-bottom)+2rem)]">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="text-lg font-black text-text-primary mb-1">Join this campaign</h3>
                  <p className="text-xs text-text-secondary">Where will you post?</p>
                </div>
                <button aria-label="Close" onClick={() => setShowEnrollModal(null)} className="p-2 rounded-xl bg-bg-secondary text-text-secondary">
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-text-secondary mb-1.5">Your country</label>
                  <select aria-label="Your Country"
                    value={enrollForm.country}
                    onChange={e => setEnrollForm(p => ({ ...p, country: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-bg-secondary border border-glass-border rounded-xl text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
                  >
                    <option value="">Select country</option>
                    {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-text-secondary">Channel</label>
                    <button
                      onClick={() => setShowLinkModal(true)}
                      className="text-[10px] font-bold text-accent-primary active:scale-95 transition-transform"
                    >
                      + Link another supported account
                    </button>
                  </div>
                  <select
                    value={enrollForm.promotion_channel}
                    onChange={e => {
                      const selectedPlatform = e.target.value;
                      const linkedAcc = linkedAccounts.find(a => a.platform === selectedPlatform);
                      setEnrollForm(p => ({ ...p, promotion_channel: selectedPlatform, channel_link: linkedAcc?.url || '' }));
                    }}
                    className="w-full px-4 py-2.5 bg-bg-secondary border border-glass-border rounded-xl text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
                  >
                    <option value="">Select channel</option>
                    {linkedAccounts
                      .filter(acc => {
                        const task = tasks.find(t => t.id === showEnrollModal);
                        if (!task) return false;
                        const taskEnrolls = enrollments[task.id] || [];
                        const isSupported = (task.promotion_channels || []).includes(acc.platform);
                        const isEnrolledAlready = taskEnrolls.some(e => e.promotion_channel === acc.platform);
                        return isSupported && !isEnrolledAlready;
                      })
                      .map(acc => (
                        <option key={acc.platform} value={acc.platform}>{channelName(acc.platform)}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-text-secondary mb-1.5">Your profile</label>
                  <input aria-label="Your Profile Link"
                    type="url"
                    value={enrollForm.channel_link}
                    readOnly
                    className="w-full px-4 py-2.5 bg-bg-secondary/50 border border-glass-border rounded-xl text-sm text-text-primary/70 placeholder:text-text-secondary/50 outline-none cursor-not-allowed"
                  />
                  <p className="text-[10px] text-text-secondary mt-1">This is your linked profile URL.</p>
                </div>

                <button
                  onClick={() => handleEnroll(showEnrollModal)}
                  disabled={actionLoading || !enrollForm.country || !enrollForm.promotion_channel || !enrollForm.channel_link}
                  className="w-full py-3 bg-accent-primary text-white rounded-xl font-bold text-sm active:scale-[0.98] transition-all shadow-lg shadow-accent-primary/30 disabled:opacity-50"
                >
                  {actionLoading ? 'Joining…' : 'Join'}
                </button>
              </div>
          </ModalFrame>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showSubmitModal && (
          <ModalFrame onClose={() => setShowSubmitModal(null)} position="bottom" className="relative w-full max-w-md bg-bg-card border-t border-glass-border rounded-t-3xl p-6 overflow-y-auto max-h-[92dvh] pb-[calc(env(safe-area-inset-bottom)+2rem)]">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="text-lg font-black text-text-primary mb-1">Send us your post</h3>
                  <p className="text-xs text-text-secondary">Paste the full address of the post you published</p>
                </div>
                <button aria-label="Close" onClick={() => setShowSubmitModal(null)} className="p-2 rounded-xl bg-bg-secondary text-text-secondary">
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-text-secondary mb-1.5">Address of your post</label>
                  <input aria-label="Content Link"
                    type="url"
                    value={submissionUrl}
                    onChange={e => setSubmissionUrl(e.target.value)}
                    placeholder="https://tiktok.com/@you/video/123..."
                    className="w-full px-4 py-2.5 bg-bg-secondary border border-glass-border rounded-xl text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
                  />
                </div>

                <button
                  onClick={() => handleSubmit(showSubmitModal)}
                  disabled={actionLoading || !submissionUrl}
                  className="btn btn-primary w-full"
                >
                  {actionLoading ? 'Sending…' : 'Send for review'}
                </button>
              </div>
            </ModalFrame>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showLinkModal && (
          <ModalFrame onClose={() => setShowLinkModal(false)} position="bottom" className="relative w-full max-w-md bg-bg-card border-t border-glass-border rounded-t-3xl p-6 pb-10 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h3 className="text-lg font-black text-text-primary">Link Social Account</h3>
                  <p className="text-xs text-text-secondary">Connect your channels to start earning</p>
                </div>
                <button aria-label="Close" onClick={() => setShowLinkModal(false)} className="p-2 rounded-xl bg-bg-secondary text-text-secondary">
                  <X size={18} />
                </button>
              </div>

              {linkedAccounts.length > 0 && (
                <div className="mb-4">
                  <p className="text-xs font-bold text-text-secondary mb-2">Linked ({linkedAccounts.length})</p>
                  <div className="space-y-2">
                    {linkedAccounts.map((acct, i) => {
                      const platform = LINK_PLATFORMS.find(p => p.key === acct.platform);
                      return (
                        <div key={i} className="bg-bg-secondary border border-glass-border rounded-xl p-3 flex items-center gap-3">
                          <PlatformLogoCircle platform={(acct.platform as LegacyPlatformKey)} size={32} iconSize={16} />
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-text-primary text-xs">{platform?.label || acct.platform}</p>
                            <p className="text-[10px] text-text-secondary truncate">{acct.handle || acct.url}</p>
                          </div>
                          <button aria-label="Delete"
                            onClick={() => removeSocialAccount(i)}
                            className="p-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-text-secondary mb-2">Platform *</label>
                  <div className="grid grid-cols-3 gap-2">
                    {LINK_PLATFORMS.map(p => {
                      const isSelected = newSocialAccount.platform === p.key;
                      return (
                        <button
                          key={p.key}
                          onClick={() => setNewSocialAccount(prev => ({ ...prev, platform: p.key }))}
                          className={`flex flex-col items-center gap-2 p-3 rounded-xl border text-xs font-medium transition-all ${
                            isSelected
                              ? 'border-accent-primary bg-accent-primary/10 text-accent-primary'
                              : 'border-glass-border bg-bg-secondary text-text-secondary hover:text-text-primary'
                          }`}
                        >
                          <PlatformLogo platform={p.key as LegacyPlatformKey} size={22} className={isSelected ? 'text-accent-primary' : 'text-text-secondary'} />
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-text-secondary mb-1.5">Handle / Username</label>
                  <input aria-label="Handle / Username"
                    type="text"
                    value={newSocialAccount.handle}
                    onChange={e => setNewSocialAccount(p => ({ ...p, handle: e.target.value }))}
                    placeholder="@yourhandle"
                    className="w-full px-4 py-2.5 bg-bg-secondary border border-glass-border rounded-xl text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-text-secondary mb-1.5">Profile URL *</label>
                  <input aria-label="Profile URL"
                    type="url"
                    value={newSocialAccount.url}
                    onChange={e => setNewSocialAccount(p => ({ ...p, url: e.target.value }))}
                    placeholder={`${LINK_PLATFORMS.find(p => p.key === newSocialAccount.platform)?.urlPattern || 'https://'}yourprofile`}
                    className="w-full px-4 py-2.5 bg-bg-secondary border border-glass-border rounded-xl text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
                  />
                </div>

                <button
                  onClick={addSocialAccount}
                  disabled={!newSocialAccount.platform || !newSocialAccount.url}
                  className="w-full py-2.5 bg-bg-secondary border border-glass-border text-text-primary rounded-xl font-bold text-sm active:scale-[0.98] transition-all disabled:opacity-40 flex items-center justify-center gap-2"
                >
                  <Plus size={16} /> Add Account
                </button>

                <button
                  onClick={saveInfluencerAccounts}
                  disabled={linkSaving || linkedAccounts.length === 0}
                  className="w-full py-3 bg-accent-primary text-white rounded-xl font-bold text-sm active:scale-[0.98] transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-accent-primary/20"
                >
                  {linkSaving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />}
                  {linkSaving ? 'Saving...' : role === 'influencer' ? `Save Accounts (${linkedAccounts.length} linked)` : `Start as a creator (${linkedAccounts.length} linked)`}
                </button>
              </div>
            </ModalFrame>
        )}
      </AnimatePresence>
    </div>
  );
}
