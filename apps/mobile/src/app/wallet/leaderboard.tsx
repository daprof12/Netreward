import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight, Trophy, Clock, Medal } from 'lucide-react-native';
import { eventDates, formatScore, getLeaderboard, getLeaderboardEvents, HOW_TO_RANK, prizeFor, SCORE_LABEL, totalPrizes, type LeaderboardEntry, type LeaderboardEvent } from '@/lib/leaderboard';
import { useAuthStore } from '@/stores/useAuthStore';
import { useThemeColors, shadows } from '@/theme';

export default function LeaderboardScreen() {
  const router = useRouter();
  const colors = useThemeColors();
  const styles = createStyles(colors);
  
  const { user } = useAuthStore();
  const [events, setEvents] = useState<LeaderboardEvent[]>([]);
  const [currentEventIndex, setCurrentEventIndex] = useState(0);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const myEntry = entries.find(e => e.user_id === user?.id);

  useEffect(() => {
    getLeaderboardEvents()
      .then(list => { setEvents(list); if (!list.length) setLoading(false); })
      .catch(() => { setFailed(true); setLoading(false); });
  }, []);

  useEffect(() => {
    const selected = events[currentEventIndex];
    if (!selected) return;
    let current = true;
    setLoading(true);
    setFailed(false);
    getLeaderboard(selected.id)
      .then(list => { if (current) setEntries(list); })
      .catch(() => { if (current) { setEntries([]); setFailed(true); } })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [currentEventIndex, events]);

  const handlePrev = () => setCurrentEventIndex(i => Math.max(0, i - 1));
  const handleNext = () => setCurrentEventIndex(i => Math.min(events.length - 1, i + 1));

  if (loading && events.length === 0) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accentText} />
        </View>
      </SafeAreaView>
    );
  }

  const event = events[currentEventIndex];

  if (!event) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.backBtn}>
            <ChevronLeft size={24} color={colors.textPrimary} />
          </Pressable>
          <Text style={styles.headerTitle}>Leaderboard</Text>
        </View>
        <View style={styles.center}>
          <Trophy size={48} color={colors.glassBorder} />
          <Text style={styles.emptyText}>{failed ? 'Could not load the leaderboard.' : 'No leaderboard events yet.'}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.backBtn}>
          <ChevronLeft size={24} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>Leaderboard</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Event Navigator */}
      <View style={styles.navRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={handlePrev} disabled={currentEventIndex === 0} style={[styles.navBtn, currentEventIndex === 0 && styles.navBtnDisabled]}>
          <ChevronLeft size={20} color={currentEventIndex === 0 ? colors.textTertiary : colors.textPrimary} />
        </Pressable>
        
        <View style={styles.navCenter}>
          <Text style={styles.eventTitle}>{event.title}</Text>
          <View style={styles.badgeRow}>
            {event.status !== 'active' ? (
              <View style={styles.badgeEnded}>
                <Clock size={12} color={colors.textSecondary} />
                <Text style={styles.badgeTextEnded}>{event.status.toUpperCase()}</Text>
              </View>
            ) : (
              <View style={styles.badgeActive}>
                <Trophy size={12} color={colors.accentText} />
                <Text style={styles.badgeTextActive}>ACTIVE</Text>
              </View>
            )}
          </View>
        </View>

        <Pressable accessibilityRole="button" accessibilityLabel="Next" onPress={handleNext} disabled={currentEventIndex === events.length - 1} style={[styles.navBtn, currentEventIndex === events.length - 1 && styles.navBtnDisabled]}>
          <ChevronRight size={20} color={currentEventIndex === events.length - 1 ? colors.textTertiary : colors.textPrimary} />
        </Pressable>
      </View>

      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 100 }}>
        {/* Top 3 Podium (Optional, just listing for now) */}
        <View style={styles.podiumContainer}>
          <Image source={require('../../../assets/leaderboard-trophy.jpg')} style={styles.podiumBg} contentFit="contain" />
          <Text style={styles.eventDesc}>{event.description ? `${event.description}\n` : ''}{HOW_TO_RANK[event.event_type]}{'\n'}{eventDates(event)}{'\n'}{formatScore(totalPrizes(event))} NRT in prizes</Text>
        </View>

        <View style={styles.listContainer}>
          <View style={styles.listHeader}>
             <Text style={[styles.listColRank, { color: colors.textSecondary }]}>Rank</Text>
             <Text style={[styles.listColUser, { color: colors.textSecondary }]}>User</Text>
             <Text style={[styles.listColScore, { color: colors.textSecondary }]}>{SCORE_LABEL[event.event_type]}</Text>
          </View>
          
          {loading ? (
             <ActivityIndicator style={{ marginTop: 40 }} color={colors.accentText} />
          ) : entries.length === 0 ? (
             <Text style={styles.noEntries}>{failed ? 'Could not load the ranking.' : event.status === 'upcoming' ? 'This event has not started yet.' : 'No participants yet.'}</Text>
          ) : (
            entries.map((entry, idx) => (
              <View key={entry.id} style={[styles.entryRow, entry.user_id === user?.id && styles.entryRowMe]}>
                <View style={styles.listColRank}>
                  {entry.rank === 1 ? <Medal size={20} color="#fbbf24" /> :
                   entry.rank === 2 ? <Medal size={20} color="#9ca3af" /> :
                   entry.rank === 3 ? <Medal size={20} color="#b45309" /> :
                   <Text style={styles.rankText}>{entry.rank}</Text>}
                </View>
                <View style={styles.listColUser}>
                  <Image source={entry.avatar_url ? { uri: entry.avatar_url } : undefined} style={styles.userAvatar} />
                  <Text style={styles.userName} numberOfLines={1}>{entry.display_name}</Text>
                </View>
                <View style={styles.listColScore}>
                  <Text style={styles.scoreText}>{formatScore(entry.score)}</Text>
                  {(entry.reward_amount ?? prizeFor(event, entry.rank)) > 0 && <Text style={{ fontSize: 12, color: colors.textSecondary }}>{formatScore(entry.reward_amount ?? prizeFor(event, entry.rank))} NRT</Text>}
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Sticky Bottom Bar for Current User if not in Top 50 */}
      {myEntry && (myEntry.rank > 50) && (
        <View style={styles.stickyBar}>
           <Text style={styles.stickyRank}>Your Rank: #{myEntry.rank}</Text>
           <Text style={styles.stickyScore}>{formatScore(myEntry.score)} {SCORE_LABEL[event.event_type]}</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bgPrimary },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { marginTop: 16, color: colors.textSecondary },
  
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bgSecondary, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: colors.textPrimary },
  
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 16 },
  navBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.glass, ...shadows.glass, alignItems: 'center', justifyContent: 'center' },
  navBtnDisabled: { opacity: 0.5 },
  navCenter: { alignItems: 'center', flex: 1 },
  eventTitle: { fontSize: 16, fontWeight: '900', color: colors.textPrimary, marginBottom: 4 },
  badgeRow: { flexDirection: 'row' },
  badgeEnded: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.bgSecondary, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 14 },
  badgeTextEnded: { fontSize: 12, fontWeight: 'bold', color: colors.textSecondary },
  badgeActive: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(5, 150, 105, 0.1)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 14 },
  badgeTextActive: { fontSize: 12, fontWeight: 'bold', color: colors.accentText },

  container: { flex: 1 },
  podiumContainer: { alignItems: 'center', paddingVertical: 20, paddingHorizontal: 20 },
  podiumBg: { width: 120, height: 120, opacity: 0.8, marginBottom: 16 },
  eventDesc: { textAlign: 'center', color: colors.textSecondary, fontSize: 13, lineHeight: 20 },

  listContainer: { backgroundColor: colors.bgCard, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40, minHeight: 400, borderWidth: 1, borderColor: colors.glassBorder },
  listHeader: { flexDirection: 'row', paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.glassBorder, marginBottom: 12 },
  listColRank: { width: 50, alignItems: 'center', fontSize: 12, fontWeight: 'bold' },
  listColUser: { flex: 1, flexDirection: 'row', alignItems: 'center', fontSize: 12, fontWeight: 'bold' },
  listColScore: { width: 80, alignItems: 'flex-end', fontSize: 12, fontWeight: 'bold' },

  noEntries: { textAlign: 'center', marginTop: 40, color: colors.textSecondary },

  entryRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.03)' },
  entryRowMe: { backgroundColor: 'rgba(5, 150, 105, 0.05)', borderRadius: 20 },
  rankText: { fontSize: 14, fontWeight: 'bold', color: colors.textSecondary },
  userAvatar: { width: 32, height: 32, borderRadius: 16, marginRight: 12, backgroundColor: colors.bgSecondary },
  userName: { fontSize: 14, fontWeight: 'bold', color: colors.textPrimary, flex: 1 },
  scoreText: { fontSize: 14, fontWeight: '900', color: colors.accentText },

  stickyBar: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: colors.glass, ...shadows.glass, paddingHorizontal: 24, paddingVertical: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.glassBorder },
  stickyRank: { fontSize: 14, fontWeight: 'bold', color: colors.textPrimary },
  stickyScore: { fontSize: 16, fontWeight: '900', color: colors.accentText }
});
