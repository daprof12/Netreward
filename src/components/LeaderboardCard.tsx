import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Trophy, ChevronRight, Clock } from 'lucide-react';
import { eventDates, formatScore, getLeaderboard, getLeaderboardEvents, SCORE_LABEL, totalPrizes, type LeaderboardEntry, type LeaderboardEvent } from '@/lib/leaderboard';
import { useAuthStore } from '@/stores/useAuthStore';

export default function LeaderboardCard() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [event, setEvent] = useState<LeaderboardEvent | null>(null);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let current = true;
    (async () => {
      try {
        const next = (await getLeaderboardEvents())[0] ?? null;
        const list = next ? await getLeaderboard(next.id) : [];
        if (!current) return;
        setEvent(next);
        setEntries(list);
      } catch (err) {
        console.error('Error fetching leaderboard data:', err);
      } finally {
        if (current) setLoading(false);
      }
    })();
    return () => { current = false; };
  }, [user?.id]);

  const me = entries.find(e => e.user_id === user?.id);

  if (loading) return null;

  if (!event) {
    return (
      <motion.div 
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-bg-card border border-glass-border rounded-2xl p-4 flex items-center justify-between mb-6 shadow-lg"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-accent-primary/20 flex items-center justify-center text-accent-primary">
            <Trophy size={20} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-text-primary">Leaderboard</h3>
            <p className="text-xs text-text-secondary">View rankings and past events</p>
          </div>
        </div>
        <button 
          onClick={() => navigate('/leaderboard')}
          className="text-xs font-bold text-accent-primary flex items-center gap-1 hover:underline"
        >
          Open <ChevronRight size={14} />
        </button>
      </motion.div>
    );
  }


  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-bg-card border border-glass-border rounded-2xl shadow-lg overflow-hidden relative mb-6"
    >
      <div className="p-4 relative z-10">
        <div className="flex items-center gap-1.5 text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-2">
          <span className={`flex items-center gap-1.5 px-2 py-1 rounded-md ${event.status === 'active' ? 'bg-accent-primary/20 text-accent-primary' : 'bg-bg-secondary'}`}>
            {event.status === 'active' ? <Trophy size={12} /> : <Clock size={12} />} {event.status === 'active' ? 'Active Event' : event.status === 'upcoming' ? 'Coming up' : 'Event ended'}
          </span>
        </div>
        
        <h2 className="text-xl font-black text-text-primary mb-1">{event.title}</h2>
        <p className="text-xs text-text-secondary leading-relaxed mb-4">{event.description && `${event.description} `}{eventDates(event)}</p>
        
        {/* 3 Columns */}
        <div className="grid grid-cols-3 gap-2 mb-4">
          <div className="bg-bg-secondary/50 rounded-xl p-3 flex flex-col items-center justify-center border border-glass-border">
            <div className="flex items-center gap-1 text-orange-400 font-black text-lg">
              <Trophy size={14} /> {me ? me.rank.toLocaleString() : '-'}
            </div>
            <span className="text-[10px] text-text-secondary font-medium">my rank</span>
          </div>
          <div className="bg-bg-secondary/50 rounded-xl p-3 flex flex-col items-center justify-center border border-glass-border">
            <div className="flex items-center gap-1 text-emerald-400 font-black text-lg">
              {formatScore(totalPrizes(event))}
            </div>
            <span className="text-[10px] text-text-secondary font-medium">NRT in prizes</span>
          </div>
          <div className="bg-bg-secondary/50 rounded-xl p-3 flex flex-col items-center justify-center border border-glass-border">
            <div className="flex items-center gap-1 text-accent-primary font-black text-lg">
              {me ? formatScore(me.score) : '-'}
            </div>
            <span className="text-[10px] text-text-secondary font-medium">{SCORE_LABEL[event.event_type]}</span>
          </div>
        </div>
        
        {/* Footer */}
        <div className="flex items-center justify-between border-t border-glass-border pt-4">
          <div className="flex items-center -space-x-2">
            {entries.slice(0, 5).map((e) => (
              <div key={e.id} title={e.display_name} className="w-8 h-8 rounded-full border-2 border-bg-card bg-bg-secondary flex items-center justify-center text-[10px] font-bold text-text-secondary overflow-hidden">
                {e.avatar_url ? <img src={e.avatar_url} alt="" className="w-full h-full object-cover" /> : e.display_name[0].toUpperCase()}
              </div>
            ))}
          </div>
          <button 
            onClick={() => navigate('/leaderboard')}
            className="flex items-center gap-1 text-sm font-bold text-text-secondary hover:text-accent-primary transition-colors"
          >
            Open Leaderboard <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
