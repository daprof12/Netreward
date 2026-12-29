/** What the pages for creators (influencers) share: names of channels, states of a post, and the campaign maths. */
export interface CreatorTask {
  id: string;
  title: string;
  description: string | null;
  script_example: string | null;
  instructions: string | null;
  cover_image_url: string | null;
  resources: { name: string; url: string; type: string }[] | null;
  price_nrt: number;
  bonus_24h_nrt: number | null;
  bonus_7d_nrt: number | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  promotion_channels: string[] | null;
  target_countries: string[] | null;
  payout_cap_nrt: number | null;
}

export type PostStatus = 'enrolled' | 'submitted' | 'approved' | 'rejected' | 'paid';

const CHANNELS: Record<string, string> = {
  instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', facebook: 'Facebook', whatsapp: 'WhatsApp', twitter: 'X (Twitter)',
  snapchat: 'Snapchat', telegram: 'Telegram', wechat: 'WeChat', line: 'Line', blog: 'Blog',
};
export const channelName = (key: string) => CHANNELS[key] ?? key;

export const POST_STATUS: Record<PostStatus, { label: string; next: string; badge: string }> = {
  enrolled: { label: 'To post', next: 'Publish your post, then send us the link.', badge: 'bg-blue-500/15 text-blue-500' },
  submitted: { label: 'In review', next: 'We are looking at your post.', badge: 'bg-amber-500/15 text-amber-500' },
  approved: { label: 'Approved', next: 'Approved. Your payment is on its way.', badge: 'bg-green-500/15 text-green-500' },
  rejected: { label: 'Not approved', next: 'Change your post to match the brief, then send the link again.', badge: 'bg-red-500/15 text-red-500' },
  paid: { label: 'Paid', next: 'Paid to your NetReward balance.', badge: 'bg-green-500/15 text-green-500' },
};
export const postStatus = (status: string) => POST_STATUS[status as PostStatus] ?? POST_STATUS.enrolled;

export const nrt = (n: number | null | undefined) => Number(n ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
export const bonuses = (t: Pick<CreatorTask, 'bonus_24h_nrt' | 'bonus_7d_nrt'>) => Number(t.bonus_24h_nrt ?? 0) + Number(t.bonus_7d_nrt ?? 0);

const DAY = 86_400_000;
/** The last day still counts. */
export const hasEnded = (t: Pick<CreatorTask, 'end_date'>) => !!t.end_date && new Date(t.end_date).getTime() + DAY < Date.now();

export function taskDates(t: Pick<CreatorTask, 'start_date' | 'end_date'>): string | null {
  const day = (d: string) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  if (t.start_date && new Date(t.start_date).getTime() > Date.now()) return `Starts ${day(t.start_date)}`;
  if (!t.end_date) return null;
  const left = Math.ceil((new Date(t.end_date).getTime() - Date.now()) / DAY);
  if (left < 0) return 'Ended';
  return left <= 1 ? 'Last day' : left <= 14 ? `${left} days left` : `Until ${day(t.end_date)}`;
}

/** Null means everywhere. */
export function taskCountries(t: Pick<CreatorTask, 'target_countries'>): string[] | null {
  const list = t.target_countries ?? [];
  return !list.length || list.some(c => c.toLowerCase() === 'global') ? null : list;
}
export const countriesText = (t: Pick<CreatorTask, 'target_countries'>) => {
  const list = taskCountries(t);
  return !list ? 'All countries' : list.length > 2 ? `${list.slice(0, 2).join(', ')} +${list.length - 2}` : list.join(', ');
};
