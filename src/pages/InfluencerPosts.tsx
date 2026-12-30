import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, Eye, FileText, Heart, MessageSquare, Send, Share2, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { webLink } from '@/lib/links';
import { channelName, nrt, postStatus, POST_STATUS, type PostStatus } from '@/lib/creatorTasks';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePageTitle } from '@/hooks/usePageTitle';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState';
import { PlatformLogoCircle } from '@/components/ui/PlatformLogos';
import PostSteps from '@/components/creator/PostSteps';
import type { LegacyPlatformKey } from '@/hooks/useLinkedAccounts';
import { useLive } from '@/lib/liveSync';
import { Button } from '@/components/ui/Button';

interface Post {
  id: string;
  status: PostStatus;
  submission_url: string | null;
  nrt_earned: number | null;
  enrolled_at: string;
  submitted_at: string | null;
  promotion_channel: string;
  earning_tasks: { title: string; cover_image_url: string | null } | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  referrals: number | null;
  /** Why the post was refused. */
  review_note?: string | null;
}

const RESULTS = [
  { key: 'views', label: 'Views', icon: Eye },
  { key: 'likes', label: 'Likes', icon: Heart },
  { key: 'comments', label: 'Comments', icon: MessageSquare },
  { key: 'shares', label: 'Shares', icon: Share2 },
  { key: 'referrals', label: 'Sign-ups', icon: Users },
] as const;

export default function InfluencerPosts() {
  usePageTitle('My posts');
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<'all' | PostStatus>('all');

  const load = useCallback(async () => {
    if (!user?.id) return;
    setFailed(false);
    const { data, error } = await supabase
      .from('earning_task_enrollments')
      .select('*, earning_tasks(title, cover_image_url)')
      .eq('user_id', user.id)
      .order('enrolled_at', { ascending: false });
    if (error) { console.error(error); setFailed(true); return; }
    setPosts(data as Post[]);
  }, [user?.id]);
  useEffect(() => { void load(); }, [load]);
  useLive(['earning_task_enrollments'], () => void load());

  const all = posts ?? [];
  const count = (s: PostStatus) => all.filter(p => p.status === s).length;
  const shown = filter === 'all' ? all : all.filter(p => p.status === filter);
  const earned = all.filter(p => p.status === 'paid').reduce((sum, p) => sum + Number(p.nrt_earned || 0), 0);
  const views = all.reduce((sum, p) => sum + Number(p.views || 0), 0);

  return (
    <div className="min-h-screen bg-bg-primary pb-24">
      <div className="mx-auto max-w-3xl space-y-5 px-4 pt-6">
        <header>
          <h1 className="text-2xl font-black text-text-primary">My posts</h1>
          <p className="mt-1 text-sm text-text-secondary">See where each post is on its way to being paid.</p>
        </header>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[['Earned', `${nrt(earned)} NRT`], ['Posts', nrt(all.length)], ['In review', nrt(count('submitted'))], ['Views', nrt(views)]].map(([label, value], i) => (
            <div key={label} className={`min-w-0 rounded-2xl p-4 ${i === 0 ? 'bg-[#07380a] text-white' : 'border border-glass-border bg-bg-card text-text-primary'}`}>
              {!posts && !failed ? <Skeleton className="h-7 w-16" /> : <p className="truncate text-xl font-black tabular-nums">{value}</p>}
              <p className={`mt-1 text-xs ${i === 0 ? 'text-white/80' : 'text-text-secondary'}`}>{label}</p>
            </div>
          ))}
        </div>

        {all.length > 1 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
            {(['all', ...(Object.keys(POST_STATUS) as PostStatus[]).filter(count)] as const).map(key => (
              <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}
                className={`min-h-10 rounded-full px-4 text-xs font-bold transition-colors ${filter === key ? 'bg-accent-primary text-white' : 'border border-glass-border bg-bg-card text-text-primary'}`}>
                {key === 'all' ? `All ${all.length}` : `${POST_STATUS[key].label} ${count(key)}`}
              </button>
            ))}
          </div>
        )}

        {failed ? (
          <EmptyState icon={<FileText size={28} />} title="Your posts did not load" message="Check your connection, then try again." action={{ label: 'Try again', onClick: load }} />
        ) : !posts ? (
          <div className="space-y-3" role="status" aria-label="Loading your posts">{[1, 2].map(i => <Skeleton key={i} className="h-44 w-full rounded-2xl" />)}</div>
        ) : !shown.length ? (
          <EmptyState icon={<FileText size={28} />} title="No posts yet" message="Join a campaign and publish your first post." action={{ label: 'See open campaigns', onClick: () => navigate('/earning-tasks') }} />
        ) : (
          <ul className="space-y-4">
            {shown.map(post => {
              const link = post.submission_url && webLink(post.submission_url);
              const day = new Date(post.submitted_at ?? post.enrolled_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
              return (
                <li key={post.id} className="rounded-2xl border border-glass-border bg-bg-card p-4 sm:p-5">
                  <div className="flex items-center gap-3">
                    <PlatformLogoCircle platform={post.promotion_channel as LegacyPlatformKey} size={44} iconSize={20} />
                    <div className="min-w-0 flex-1">
                      <h2 className="text-base font-bold leading-snug text-text-primary [overflow-wrap:anywhere]">{post.earning_tasks?.title ?? 'A campaign that has closed'}</h2>
                      <p className="text-xs text-text-secondary">{channelName(post.promotion_channel)}, {post.submitted_at ? 'sent' : 'joined'} {day}</p>
                    </div>
                    <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-bold ${postStatus(post.status).badge}`}>{post.status === 'paid' ? `+${nrt(post.nrt_earned)} NRT` : postStatus(post.status).label}</span>
                  </div>

                  <div className="mt-5"><PostSteps status={post.status} /></div>
                  {post.status === 'rejected' && post.review_note && <p className="mt-4 rounded-xl border border-glass-border bg-bg-secondary p-3 text-sm [overflow-wrap:anywhere]"><b>Why it was not approved:</b> {post.review_note}</p>}

                  {(post.status === 'approved' || post.status === 'paid') && (
                    <dl className="mt-4 grid grid-cols-5 gap-1 rounded-xl bg-bg-secondary p-3 text-center">
                      {RESULTS.map(({ key, label, icon: Icon }) => (
                        <div key={key} className="min-w-0">
                          <dt className="flex flex-col items-center gap-1 text-xs text-text-secondary"><Icon size={15} />{label}</dt>
                          <dd className="truncate text-sm font-bold tabular-nums text-text-primary">{Number(post[key] ?? 0).toLocaleString(undefined, { notation: 'compact' })}</dd>
                        </div>
                      ))}
                    </dl>
                  )}

                  {(link || post.status === 'enrolled' || post.status === 'rejected') && (
                    <div className="mt-4 flex gap-2">
                      {link && <a href={link} target="_blank" rel="noopener noreferrer" className="btn btn-secondary flex-1"><ExternalLink size={16} /> Open my post</a>}
                      {(post.status === 'enrolled' || post.status === 'rejected') && <Button onClick={() => navigate(`/earning-tasks?send=${post.id}`)} className="flex-1"><Send size={16} /> {post.status === 'rejected' ? 'Send again' : 'Send the link'}</Button>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
