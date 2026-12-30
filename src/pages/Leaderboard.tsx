import Trophy3D from '@/components/Trophy3D';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronLeft, Crown, Trophy } from 'lucide-react';
import { eventDates, formatScore, getLeaderboard, getLeaderboardEvents, HOW_TO_RANK, prizeFor, SCORE_LABEL, totalPrizes, type LeaderboardEntry, type LeaderboardEvent } from '@/lib/leaderboard';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePageTitle } from '@/hooks/usePageTitle';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';

const STATUS = { active: 'Running now', upcoming: 'Coming up', ended: 'Ended' } as const;
const CLIMB = {
  campaign_earned: { label: 'See campaigns', to: '/campaigns' },
  referrals: { label: 'Invite friends', to: '/wallet/referral' },
  nrt_spent: { label: 'Go to your wallet', to: '/wallet' },
} as const;
const MEDAL: Record<number, string> = { 1: '#F5C542', 2: '#C3CCD6', 3: '#E0935A' };

function Avatar({ entry, className = 'h-11 w-11 text-base' }: { entry: LeaderboardEntry; className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-[#d9f2d0] font-black text-[#07380a] ${className}`}>
      {entry.avatar_url ? <img src={entry.avatar_url} alt="" className="h-full w-full object-cover" /> : (entry.display_name[0] ?? '?').toUpperCase()}
    </span>
  );
}

/** Time left in days, hours, minutes and seconds. */
function Countdown({ to, onEnd }: { to: string; onEnd: () => void }) {
  const [left, setLeft] = useState(() => new Date(to).getTime() - Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      const next = new Date(to).getTime() - Date.now();
      setLeft(next);
      if (next <= 0) { clearInterval(timer); onEnd(); }
    }, 1000);
    return () => clearInterval(timer);
  }, [to, onEnd]);
  const s = Math.max(0, Math.floor(left / 1000));
  const parts: [number, string][] = [[Math.floor(s / 86400), 'days'], [Math.floor(s / 3600) % 24, 'hours'], [Math.floor(s / 60) % 60, 'min'], [s % 60, 'sec']];
  return (
    <div className="flex gap-2" role="timer">
      {parts.map(([n, unit]) => (
        <span key={unit} className="min-w-14 rounded-xl bg-white/10 px-2 py-2 text-center">
          <b className="block text-xl font-black leading-none tabular-nums">{String(n).padStart(2, '0')}</b>
          <span className="text-xs text-white/80">{unit}</span>
        </span>
      ))}
    </div>
  );
}

function Podium({ entries, event, me }: { entries: LeaderboardEntry[]; event: LeaderboardEvent; me?: string }) {
  const order = [entries[1], entries[0], entries[2]];
  return (
    <ol className="grid grid-cols-3 items-end gap-2" aria-label="Top three">
      {order.map((e, i) => {
        const place = [2, 1, 3][i];
        const height = ['h-20', 'h-28', 'h-16'][i];
        if (!e) return <li key={place} aria-hidden="true" className={`${height} rounded-t-2xl border border-b-0 border-dashed border-glass-border`} />;
        const prize = e.reward_amount ?? prizeFor(event, e.rank);
        return (
          <li key={e.id} style={{ order: i }} className="min-w-0 text-center">
            <div className="relative mx-auto mb-2 w-fit rounded-full p-1" style={{ background: MEDAL[e.rank] ?? 'transparent' }}>
              {e.rank === 1 && <Crown size={22} className="absolute -top-5 left-1/2 -translate-x-1/2" style={{ color: MEDAL[1], fill: MEDAL[1] }} />}
              <Avatar entry={e} className={place === 1 ? 'h-16 w-16 text-2xl' : 'h-12 w-12 text-lg'} />
            </div>
            <p className="truncate text-sm font-bold text-text-primary">{e.user_id === me ? 'You' : e.display_name}</p>
            <p className="truncate text-xs tabular-nums text-text-secondary">{formatScore(e.score)} {SCORE_LABEL[event.event_type]}</p>
            <div className={`mt-2 flex flex-col items-center justify-center rounded-t-2xl bg-[#07380a] text-white ${height}`}>
              <span className="text-2xl font-black" style={{ color: MEDAL[e.rank] }}>{e.rank}</span>
              {prize > 0 && <span className="px-1 text-xs font-bold">{formatScore(prize)} NRT</span>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function Leaderboard() {
  usePageTitle('Leaderboard');
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [events, setEvents] = useState<LeaderboardEvent[] | null>(null);
  const [eventId, setEventId] = useState<string | null>(null);
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  const loadEvents = useCallback(async () => {
    setFailed(false);
    try {
      const list = await getLeaderboardEvents();
      setEvents(list);
      setEventId(id => (list.some(e => e.id === id) ? id : list[0]?.id ?? null));
    } catch { setFailed(true); }
  }, []);
  useEffect(() => { void loadEvents(); }, [loadEvents]);

  const event = events?.find(e => e.id === eventId);
  useEffect(() => {
    if (!event) return;
    let current = true;
    getLeaderboard(event.id)
      .then(list => { if (current) { setEntries(list); setFailed(false); } })
      .catch(() => { if (current) { setEntries([]); setFailed(true); } });
    return () => { current = false; };
  }, [event]);

  // While an event runs the ranking keeps itself up to date.
  const running = event?.status === 'active';
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => { if (!document.hidden) void loadEvents(); }, 60_000);
    return () => clearInterval(timer);
  }, [running, loadEvents]);

  const choose = (id: string) => { if (id !== eventId) { setEntries(null); setEventId(id); } };

  const back = <button aria-label="Back" onClick={() => navigate(-1)} className="grid h-11 w-11 place-items-center rounded-full bg-white/10 hover:bg-white/20"><ChevronLeft size={22} /></button>;

  if (!event) {
    return (
      <div className="min-h-screen bg-bg-primary pb-24">
        <div className="flex items-center gap-3 bg-[#07380a] px-4 py-5 text-white">{back}<h1 className="text-xl font-black">Leaderboard</h1></div>
        <div className="mx-auto max-w-3xl p-4">
          {failed ? <EmptyState icon={<Trophy size={28} />} title="The leaderboard did not load" message="Check your connection, then try again." action={{ label: 'Try again', onClick: loadEvents }} />
            : events ? <EmptyState icon={<Trophy size={28} />} title="No events yet" message="When an event starts you can compete for NRT prizes here." action={{ label: 'See campaigns', onClick: () => navigate('/campaigns') }} />
              : <div className="space-y-3" role="status" aria-label="Loading the leaderboard">{[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-20 w-full rounded-2xl" />)}</div>}
        </div>
      </div>
    );
  }

  const list = entries ?? [];
  const me = list.find(e => e.user_id === user?.id);
  const ahead = me && list.filter(e => e.rank < me.rank).at(-1);
  const myPrize = me ? me.reward_amount ?? prizeFor(event, me.rank) : 0;
  const top = list.slice(0, 3);
  const rest = list.slice(3);
  const climb = CLIMB[event.event_type];
  const prizes = [...(event.prizes ?? [])].sort((a, b) => Number(a.startRank) - Number(b.startRank));

  return (
    <div className="min-h-screen bg-bg-primary pb-28">
      <header className="bg-[radial-gradient(70%_90%_at_85%_10%,rgba(111,212,28,.35),transparent_70%)] bg-[#07380a] text-white">
        <div className="mx-auto max-w-3xl px-4 pb-8 pt-5">
          <div className="flex items-center gap-3">
            {back}
            <span className="text-sm font-bold">Leaderboard</span>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <span className={`inline-block rounded-md px-2 py-1 text-xs font-bold ${running ? 'bg-[#6fd835] text-[#07380a]' : 'bg-white/15'}`}>{STATUS[event.status]}</span>
              <h1 className="mt-2 text-3xl font-black leading-tight [overflow-wrap:anywhere]">{event.title}</h1>
              <p className="mt-2 text-sm leading-relaxed text-white/85">{event.description || HOW_TO_RANK[event.event_type]}</p>
            </div>
            <Trophy3D className="-my-5 -mr-3 h-44 w-36 shrink-0 sm:-my-10 sm:h-72 sm:w-64" />
          </div>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-2xl font-black tabular-nums">{formatScore(totalPrizes(event))} NRT</p>
              <p className="text-xs text-white/80">in prizes</p>
            </div>
            {event.status === 'ended'
              ? <p className="text-sm text-white/85">{eventDates(event)}</p>
              : <div><p className="mb-1.5 text-xs text-white/80">{running ? 'Ends in' : 'Starts in'}</p><Countdown to={running ? event.end_time : event.start_time} onEnd={loadEvents} /></div>}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-6 px-4 pt-5">
        {events!.length > 1 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Event">
            {events!.map(e => (
              <button key={e.id} aria-pressed={e.id === event.id} onClick={() => choose(e.id)}
                className={`min-h-10 max-w-full truncate rounded-full px-4 text-xs font-bold ${e.id === event.id ? 'bg-accent-primary text-white' : 'border border-glass-border bg-bg-card text-text-primary'}`}>
                {e.title}{e.status !== 'active' && <span className="font-medium"> ({STATUS[e.status].toLowerCase()})</span>}
              </button>
            ))}
          </div>
        )}

        {entries && (
          <section aria-label="Your place" className="rounded-2xl border border-glass-border bg-bg-card p-4 sm:p-5">
            <div className="flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-lg font-black text-text-primary">{me ? `You are number ${me.rank.toLocaleString()}` : event.status === 'ended' ? 'You did not take part' : 'You are not on the list yet'}</p>
                <p className="mt-0.5 text-sm text-text-secondary">
                  {me
                    ? `${formatScore(me.score)} ${SCORE_LABEL[event.event_type]}. ${event.status !== 'ended'
                      ? ahead ? `${formatScore(Math.max(ahead.score - me.score, 0))} more to catch number ${ahead.rank}.` : 'Nobody is ahead of you.'
                      : myPrize > 0 ? '' : 'No prize this time.'}`
                    : event.status === 'ended' ? 'The next event is a new chance.' : HOW_TO_RANK[event.event_type]}
                </p>
              </div>
              {myPrize > 0 && <div className="shrink-0 text-right"><p className="text-xl font-black tabular-nums text-accent-primary">{formatScore(myPrize)} NRT</p><p className="text-xs text-text-secondary">{me?.reward_amount != null || event.is_distributed ? 'paid' : event.status === 'ended' ? 'your prize' : 'if you stay here'}</p></div>}
            </div>
            {me && ahead && event.status !== 'ended' && ahead.score > 0 && (
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-bg-secondary" aria-hidden="true"><div className="h-full rounded-full bg-accent-primary" style={{ width: `${Math.min(100, (me.score / ahead.score) * 100)}%` }} /></div>
            )}
            {event.status !== 'ended' && <Button onClick={() => navigate(climb.to)} className="mt-4 w-full sm:w-auto">{climb.label} <ArrowRight size={16} /></Button>}
          </section>
        )}

        {failed ? (
          <EmptyState icon={<Trophy size={28} />} title="The ranking did not load" message="Check your connection, then try again." action={{ label: 'Try again', onClick: loadEvents }} />
        ) : !entries ? (
          <div className="space-y-3" role="status" aria-label="Loading the ranking">{[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-16 w-full rounded-2xl" />)}</div>
        ) : !list.length ? (
          <EmptyState icon={<Trophy size={28} />} title={event.status === 'upcoming' ? 'This event has not started' : 'Nobody is on the list yet'} message={event.status === 'ended' ? 'This event ended without any entries.' : 'The first place is free.'} />
        ) : (
          <section aria-label="Ranking">
            <div className="pt-6"><Podium entries={top} event={event} me={user?.id} /></div>
            {rest.length > 0 && (
              <ol start={4} className="divide-y divide-glass-border overflow-hidden rounded-b-2xl border border-glass-border bg-bg-card">
                {rest.map(e => {
                  const mine = e.user_id === user?.id;
                  const prize = e.reward_amount ?? prizeFor(event, e.rank);
                  return (
                    <li key={e.id} className={`flex items-center gap-3 px-4 py-3 ${mine ? 'bg-accent-primary/10' : ''}`}>
                      <span className="w-8 shrink-0 text-center text-sm font-black tabular-nums text-text-secondary">{e.rank.toLocaleString()}</span>
                      <Avatar entry={e} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-text-primary">{e.display_name}{mine && ' (you)'}</p>
                        <p className="text-xs tabular-nums text-text-secondary">{formatScore(e.score)} {SCORE_LABEL[event.event_type]}</p>
                      </div>
                      {prize > 0 && <span className="shrink-0 text-sm font-bold tabular-nums text-accent-primary">{formatScore(prize)} NRT</span>}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        )}

        <section className="grid gap-6 sm:grid-cols-2">
          {prizes.length > 0 && (
            <div>
              <h2 className="mb-2 text-base font-bold text-text-primary">Prizes</h2>
              <ul className="divide-y divide-glass-border">
                {prizes.map((p, i) => (
                  <li key={i} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="text-text-secondary">{Number(p.startRank) === Number(p.endRank) ? `Place ${p.startRank}` : `Places ${p.startRank} to ${p.endRank}`}</span>
                    <span className="font-bold tabular-nums text-text-primary">{formatScore(Number(p.reward))} NRT{Number(p.startRank) !== Number(p.endRank) && ' each'}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <h2 className="mb-2 text-base font-bold text-text-primary">How it works</h2>
            <p className="text-sm leading-relaxed text-text-secondary">{HOW_TO_RANK[event.event_type]} The team checks the final list after the event, then prizes go to your NRT balance.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
