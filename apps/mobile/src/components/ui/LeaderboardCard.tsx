import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Trophy, ChevronRight, Clock } from 'lucide-react-native';
import { eventDates, formatScore, getLeaderboard, getLeaderboardEvents, SCORE_LABEL, totalPrizes, type LeaderboardEntry, type LeaderboardEvent } from '@/lib/leaderboard';
import { useAuthStore } from '@/stores/useAuthStore';
import { useThemeColors } from '@/theme';

export default function LeaderboardCard() {
  const router = useRouter();
  const colors = useThemeColors();
  const styles = createStyles(colors);
  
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
      <View style={styles.fallbackCard}>
        <View style={styles.fallbackRow}>
          <View style={styles.fallbackIconWrapper}>
            <Trophy size={20} color={colors.accentText} />
          </View>
          <View style={styles.fallbackTextWrapper}>
            <Text style={styles.fallbackTitle}>Leaderboard</Text>
            <Text style={styles.fallbackSubtitle}>View rankings and past events</Text>
          </View>
        </View>
        <Pressable 
          style={styles.fallbackBtn} 
          onPress={() => router.push('/wallet/leaderboard')}
        >
          <Text style={styles.fallbackBtnText}>Open</Text>
          <ChevronRight size={14} color={colors.accentText} />
        </Pressable>
      </View>
    );
  }


  return (
    <View style={styles.card}>
      <Image 
        source={require('../../../assets/leaderboard-trophy.jpg')} 
        style={styles.bgIcon}
        contentFit="contain"
      />
      <View style={styles.content}>
        <View style={styles.badgeRow}>
          {event.status !== 'active' ? (
            <View style={styles.badgeEnded}>
              <Clock size={12} color={colors.textSecondary} />
              <Text style={styles.badgeTextEnded}>{event.status === 'upcoming' ? 'COMING UP' : 'EVENT ENDED'}</Text>
            </View>
          ) : (
            <View style={styles.badgeActive}>
              <Trophy size={12} color={colors.accentText} />
              <Text style={styles.badgeTextActive}>ACTIVE EVENT</Text>
            </View>
          )}
        </View>

        <Text style={styles.title}>{event.title}</Text>
        <Text style={styles.description}>{event.description ? `${event.description} ` : ''}{eventDates(event)}</Text>

        <View style={styles.grid}>
          <View style={styles.gridBox}>
            <View style={styles.gridValueRow}>
              <Trophy size={14} color="#fb923c" />
              <Text style={styles.gridValueRank}>{me ? me.rank.toLocaleString() : '-'}</Text>
            </View>
            <Text style={styles.gridLabel}>MY RANK</Text>
          </View>

          <View style={styles.gridBox}>
             <View style={styles.gridValueRow}>
              <Text style={styles.gridValuePrize}>{formatScore(totalPrizes(event))}</Text>
            </View>
            <Text style={styles.gridLabel}>NRT IN PRIZES</Text>
          </View>

          <View style={styles.gridBox}>
            <View style={styles.gridValueRow}>
              <Text style={styles.gridValueScore}>{me ? formatScore(me.score) : '-'}</Text>
            </View>
            <Text style={styles.gridLabel}>{SCORE_LABEL[event.event_type].toUpperCase()}</Text>
          </View>
        </View>

        <View style={styles.footer}>
          <View style={styles.avatarRow}>
            {entries.slice(0, 5).map((e, idx) => (
              <View key={e.id} style={[styles.avatarWrapper, { zIndex: 10 - idx, marginLeft: idx > 0 ? -8 : 0, alignItems: 'center', justifyContent: 'center' }]}>
                {e.avatar_url ? <Image source={{ uri: e.avatar_url }} style={styles.avatar} contentFit="cover" /> : <Text style={styles.gridLabel}>{e.display_name[0].toUpperCase()}</Text>}
              </View>
            ))}
          </View>
          <Pressable 
            style={styles.openBtn}
            onPress={() => router.push('/wallet/leaderboard')}
          >
            <Text style={styles.openBtnText}>Open Leaderboard</Text>
            <ChevronRight size={16} color={colors.textSecondary} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  fallbackCard: { backgroundColor: colors.bgCard, borderRadius: 16, padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, borderWidth: 1, borderColor: colors.glassBorder },
  fallbackRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fallbackIconWrapper: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(5, 150, 105, 0.1)', alignItems: 'center', justifyContent: 'center' },
  fallbackTextWrapper: { },
  fallbackTitle: { fontSize: 14, fontWeight: 'bold', color: colors.textPrimary },
  fallbackSubtitle: { fontSize: 12, color: colors.textSecondary },
  fallbackBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fallbackBtnText: { fontSize: 12, fontWeight: 'bold', color: colors.accentText },

  card: { backgroundColor: colors.bgCard, borderRadius: 24, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 12, elevation: 5, overflow: 'hidden', marginBottom: 24, borderWidth: 1, borderColor: colors.glassBorder },
  bgIcon: { position: 'absolute', right: -20, top: 20, width: 140, height: 140, opacity: 0.15 },
  content: { padding: 16, zIndex: 10 },
  
  badgeRow: { flexDirection: 'row', marginBottom: 12 },
  badgeEnded: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.bgSecondary, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 16 },
  badgeTextEnded: { fontSize: 12, fontWeight: 'bold', color: colors.textSecondary, letterSpacing: 0.5 },
  badgeActive: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(5, 150, 105, 0.15)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 16 },
  badgeTextActive: { fontSize: 12, fontWeight: 'bold', color: colors.accentText, letterSpacing: 0.5 },

  title: { fontSize: 20, fontWeight: '900', color: colors.textPrimary, marginBottom: 4 },
  description: { fontSize: 12, color: colors.textSecondary, lineHeight: 18, marginBottom: 20 },

  grid: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  gridBox: { flex: 1, backgroundColor: 'rgba(0,0,0,0.02)', borderRadius: 20, padding: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.glassBorder },
  gridValueRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  gridValueRank: { fontSize: 18, fontWeight: '900', color: '#fb923c' },
  gridValuePrize: { fontSize: 18, fontWeight: '900', color: '#34d399' },
  gridValueScore: { fontSize: 18, fontWeight: '900', color: colors.accentText },
  gridLabel: { fontSize: 12, fontWeight: 'bold', color: colors.textSecondary },

  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.glassBorder, paddingTop: 16 },
  avatarRow: { flexDirection: 'row', alignItems: 'center' },
  avatarWrapper: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.bgSecondary, borderWidth: 2, borderColor: colors.bgCard, overflow: 'hidden' },
  avatar: { width: '100%', height: '100%' },
  openBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  openBtnText: { fontSize: 13, fontWeight: 'bold', color: colors.textSecondary },
});
