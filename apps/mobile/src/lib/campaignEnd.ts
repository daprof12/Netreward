/**
 * When a campaign stops: the last day counts in full (UTC), and a recurring one runs until it is stopped.
 * The database decides (campaign_stops in security-fixes/46_campaigns_end.sql); this only keeps ended ones out of the lists.
 */
export function campaignIsOver(c: { end_date?: string | null; is_recurring?: boolean | null }) {
  if (!c.end_date || c.is_recurring) return false;
  const end = new Date(c.end_date), wholeDay = end.toISOString().slice(11, 19) === '00:00:00';
  return end.getTime() + (wholeDay ? 864e5 : 0) <= Date.now();
}
export const endHint = (recurring: boolean) => recurring
  ? 'Runs until you stop it or the budget is used up.'
  : 'The last day counts in full. What is left of the budget is back in your wallet one day later.';
