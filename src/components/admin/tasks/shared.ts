import { byIds, loadAll } from '@/lib/adminList';
import { supabase } from '@/lib/supabase';
import type { Tone } from '@/components/admin/list';

export const METRICS = [['views', 'Views', 'rewardPerView'], ['likes', 'Likes', 'rewardPerLike'], ['comments', 'Comments', 'rewardPerComment'], ['shares', 'Shares', 'rewardPerShare'], ['referrals', 'Friends invited', 'rewardPerReferral']] as const;
export const CHANNELS = ['instagram', 'tiktok', 'youtube', 'facebook', 'whatsapp', 'twitter', 'snapchat', 'telegram', 'wechat', 'line', 'blog'];
export interface Resource { name: string; url: string; type: string }
export interface Task {
  id: string; title: string; description: string | null; script_example: string | null; instructions: string | null; cover_image_url: string | null; cover_video_url: string | null; logo_url: string | null; resources: Resource[] | null;
  price_nrt: number; bonus_24h_nrt: number | null; bonus_7d_nrt: number | null; start_date: string; end_date: string | null; status: string; promotion_channels: string[] | null; target_countries: string[] | null; max_submissions: number | null; payout_cap_nrt: number | null;
  performance_config: Record<string, number> | null; created_at: string;
}
export interface Post {
  id: string; task_id: string; user_id: string; country: string | null; promotion_channel: string | null; channel_link: string | null; status: string; submission_url: string | null; nrt_earned: number | null; enrolled_at: string; submitted_at: string | null; reviewed_at: string | null; review_note?: string | null;
  views: number | null; likes: number | null; comments: number | null; shares: number | null; referrals: number | null; person?: { id: string; display_name: string | null; email: string; country: string | null };
}
export interface Paid { enrollment_id: string; task_id: string; kind: 'base' | '24h' | '7d'; amount_nrt: number; paid_at: string }

export const TASK: Record<string, [string, Tone]> = { draft: ['Draft', 'plain'], active: ['Open', 'good'], paused: ['Paused', 'warn'], completed: ['Closed', 'info'] };
export const POST: Record<string, [string, Tone]> = { enrolled: ['Joined, no post yet', 'plain'], submitted: ['Waiting for you', 'warn'], approved: ['Approved, not paid', 'info'], rejected: ['Refused', 'bad'], paid: ['Paid', 'good'] };

export const loadTasks = () => loadAll<Task>((a, b) => supabase.from('earning_tasks').select('*').order('created_at', { ascending: false }).order('id').range(a, b));
export const loadPaid = () => loadAll<Paid>((a, b) => supabase.from('earning_task_payouts').select('enrollment_id, task_id, kind, amount_nrt, paid_at').order('enrollment_id').order('kind').range(a, b));
export async function loadPosts(): Promise<Post[]> {
  const rows = await loadAll<Post>((a, b) => supabase.from('earning_task_enrollments').select('*').order('enrolled_at', { ascending: false }).order('id').range(a, b));
  const who = await byIds<NonNullable<Post['person']>>(rows.map(r => r.user_id), ids => supabase.from('users').select('id, display_name, email, country').in('id', ids));
  return rows.map(r => ({ ...r, person: who.get(r.user_id) }));
}
/** What the post itself pays: the saved amount, or the price when no results were filled in. The server uses the same rule. */
export const toPay = (p: Post, t?: Task) => Number(p.nrt_earned) || Number(t?.price_nrt ?? 0);
export const withResults = (t: Task, r: Record<string, number>) => Math.round((Number(t.price_nrt) + METRICS.reduce((s, [k, , c]) => s + (r[k] || 0) * Number(t.performance_config?.[c] ?? 0), 0)) * 1e6) / 1e6;
export const name = (p: Post) => p.person?.display_name || p.person?.email || 'Deleted account';
