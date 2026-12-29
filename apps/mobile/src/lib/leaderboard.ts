import { supabase } from '@/lib/supabase';

export interface LeaderboardEvent {
  id: string;
  title: string;
  description: string | null;
  event_type: 'campaign_earned' | 'referrals' | 'nrt_spent';
  start_time: string;
  end_time: string;
  status: 'upcoming' | 'active' | 'ended';
  prizes: { startRank: number; endRank: number; reward: number | string }[] | null;
  is_distributed?: boolean;
}

export interface LeaderboardEntry {
  id: string;
  user_id: string;
  rank: number;
  score: number;
  reward_amount: number | null;
  display_name: string;
  avatar_url: string | null;
  /** Only filled in for admins. */
  email: string | null;
  role: string | null;
}

const ORDER = { active: 0, upcoming: 1, ended: 2 };

/** All events, running ones first. Brings scores and statuses up to date before reading. */
export async function getLeaderboardEvents(): Promise<LeaderboardEvent[]> {
  // Old scores are better than none, so a failed refresh doesn't stop the page.
  const { error: refreshError } = await supabase.rpc('refresh_leaderboards');
  if (refreshError) console.warn('Leaderboard refresh failed:', refreshError.message);
  const { data, error } = await supabase.from('leaderboard_events').select('*').order('end_time', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as LeaderboardEvent[]).sort((a, b) => ORDER[a.status] - ORDER[b.status]);
}

/** The top 100 and the signed-in user, by rank. */
export async function getLeaderboard(eventId: string): Promise<LeaderboardEntry[]> {
  const { data, error } = await supabase.rpc('get_leaderboard', { p_event_id: eventId });
  if (error) throw new Error(error.message);
  return (data ?? []).map((e: any) => ({ ...e, score: Number(e.score), reward_amount: e.reward_amount == null ? null : Number(e.reward_amount) }));
}

export function prizeFor(event: LeaderboardEvent, rank: number): number {
  return Number(event.prizes?.find(p => rank >= Number(p.startRank) && rank <= Number(p.endRank))?.reward ?? 0);
}

export function totalPrizes(event: LeaderboardEvent): number {
  return (event.prizes ?? []).reduce((sum, p) => sum + Number(p.reward) * (Number(p.endRank) - Number(p.startRank) + 1), 0);
}

export const SCORE_LABEL = { campaign_earned: 'NRT earned', referrals: 'referrals', nrt_spent: 'NRT spent' } as const;

export const HOW_TO_RANK = {
  campaign_earned: 'Earn NRT from campaigns. Influencer payouts count too.',
  referrals: 'Invite friends. A friend counts once they are active.',
  nrt_spent: 'Pay with NRT at partner stores and services.',
} as const;

export const formatScore = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });

export function eventDates(event: LeaderboardEvent): string {
  const at = (d: string) => new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  return event.status === 'upcoming' ? `Starts ${at(event.start_time)}` : event.status === 'active' ? `Ends ${at(event.end_time)}` : `Ended ${at(event.end_time)}`;
}
