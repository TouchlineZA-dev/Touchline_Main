import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, PanResponder, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import { SOCIAL_ENABLED } from '@/src/lib/social/api';
import { Ionicons } from '@expo/vector-icons';
import { TouchlineHeader } from '@/src/components/TouchlineHeader';
import { api } from '@/src/lib/api/client';
import { useApi } from '@/src/lib/api/useApi';
import { ApiFixture, Gameweek } from '@/src/lib/api/types';
import { ScreenState } from '@/src/components/ScreenState';
import { Crest } from '@/src/components/Common';
import { buildTeamLookup, dayKey, formatDayHeader, formatKickoffTime, TeamLookup } from '@/src/lib/football';
import { Brand, Fonts, Shadow } from '@/src/theme/design';

interface GroupedFixtures {
  key: string;
  dateHeader: string;
  fixtures: ApiFixture[];
}

function groupByDay(fixtures: ApiFixture[]): GroupedFixtures[] {
  const groups = new Map<string, GroupedFixtures>();
  for (const f of fixtures) {
    const key = dayKey(f.kickoffUtc!);
    if (!groups.has(key)) groups.set(key, { key, dateHeader: formatDayHeader(f.kickoffUtc!), fixtures: [] });
    groups.get(key)!.fixtures.push(f);
  }
  return [...groups.values()];
}

function statusLabel(f: ApiFixture): string {
  switch (f.status) {
    case 'Live': return 'LIVE';
    case 'Finished': return 'FT';
    case 'NoResult': return 'PPD';
    default: return f.kickoffUtc ? formatKickoffTime(f.kickoffUtc) : 'TBC';
  }
}

async function loadFixtures() {
  const [{ fixtures }, { teams }, { gameweeks }] = await Promise.all([
    api.getFixtures(), api.getTeams(), api.getGameweeks(),
  ]);
  const datedFixtures = fixtures.filter((fixture) => fixture.kickoffUtc);
  const weeks = gameweeks
    .map((week) => {
      const assignedFixtures = week.fixtureIds == null ? null : new Set(week.fixtureIds);
      return {
        ...week,
        fixtures: datedFixtures.filter((fixture) => {
          if (assignedFixtures) return assignedFixtures.has(fixture.id);
          const day = dayKey(fixture.kickoffUtc!);
          return day >= week.startDate && day <= week.endDate;
        }),
      };
    })
    .filter((week) => week.fixtures.length > 0)
    .sort((a, b) => (a.number ?? Number.MAX_SAFE_INTEGER) - (b.number ?? Number.MAX_SAFE_INTEGER));
  return { weeks, teams: buildTeamLookup(teams) };
}

function defaultWeekIndex(weeks: Array<Gameweek & { fixtures: ApiFixture[] }>) {
  if (weeks.length === 0) return 0;
  const today = dayKey(new Date().toISOString());
  const byDate = weeks.findIndex((week) => today >= week.startDate && today <= week.endDate);
  if (byDate >= 0) return byDate;
  const active = weeks.findIndex((week) => week.isActive);
  if (active >= 0) return active;
  const previous = weeks.reduce((last, week, index) => week.endDate < today ? index : last, -1);
  return previous >= 0 ? previous : 0;
}

function weekDateRange(week: Gameweek) {
  const start = new Date(`${week.startDate}T12:00:00+02:00`);
  const end = new Date(`${week.endDate}T12:00:00+02:00`);
  const dateOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', timeZone: 'Africa/Johannesburg' };
  return `${start.toLocaleDateString('en-ZA', dateOptions)} – ${end.toLocaleDateString('en-ZA', dateOptions)}`;
}

const crestUrl = (teams: TeamLookup, id: number | null) => (id != null ? teams.get(id)?.crestUrl ?? null : null);

export default function LiveGamesScreen() {
  const { data, error, loading, reload } = useApi(loadFixtures, []);
  const weeks = data?.weeks ?? [];
  const [requestedIndex, setRequestedIndex] = useState<number | null>(null);
  const selectedIndex = requestedIndex == null
    ? defaultWeekIndex(weeks)
    : Math.max(0, Math.min(requestedIndex, weeks.length - 1));
  const selectedWeek = weeks[selectedIndex];
  const groups = useMemo(() => groupByDay(selectedWeek?.fixtures ?? []), [selectedWeek]);
  const panResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dx) > 18 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.2,
    onPanResponderRelease: (_event, gesture) => {
      if (gesture.dx > 50 && selectedIndex > 0) setRequestedIndex(selectedIndex - 1);
      else if (gesture.dx < -50 && selectedIndex < weeks.length - 1) setRequestedIndex(selectedIndex + 1);
    },
  }), [selectedIndex, weeks.length]);

  return (
    <View style={styles.container}>
      <TouchlineHeader />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} />}
      >
        <Text style={styles.pageTitle}>Matches</Text>

        {loading && !data ? (
          <ScreenState type="loading" light message="Loading fixtures..." />
        ) : error ? (
          <ScreenState type="error" light message={error.message} onRetry={reload} />
        ) : weeks.length === 0 ? (
          <ScreenState type="empty" light message="No matchweeks or fixtures are available yet." onRetry={reload} retryLabel="Refresh" />
        ) : (
          <>
          <View style={styles.weekNavigator} {...panResponder.panHandlers}>
            <TouchableOpacity
              accessibilityLabel="Previous matchweek"
              disabled={selectedIndex === 0}
              style={[styles.weekArrow, selectedIndex === 0 && styles.weekArrowDisabled]}
              onPress={() => setRequestedIndex(selectedIndex - 1)}
            >
              <Ionicons name="chevron-back" size={20} color={selectedIndex === 0 ? '#A7B4AD' : Brand.greenText} />
            </TouchableOpacity>
            <View style={styles.weekHeading}>
              <Text style={styles.weekEyebrow}>MATCHWEEK {selectedWeek.number ?? selectedIndex + 1}</Text>
              <Text style={styles.weekTitle}>{selectedWeek.name}</Text>
              <Text style={styles.weekDates}>{weekDateRange(selectedWeek)}</Text>
              <Text style={styles.weekCount}>{selectedWeek.fixtures.length} {selectedWeek.fixtures.length === 1 ? 'match' : 'matches'}</Text>
              <Text style={styles.swipeHint}>Swipe left for newer · right for older</Text>
            </View>
            <TouchableOpacity
              accessibilityLabel="Next matchweek"
              disabled={selectedIndex >= weeks.length - 1}
              style={[styles.weekArrow, selectedIndex >= weeks.length - 1 && styles.weekArrowDisabled]}
              onPress={() => setRequestedIndex(selectedIndex + 1)}
            >
              <Ionicons name="chevron-forward" size={20} color={selectedIndex >= weeks.length - 1 ? '#A7B4AD' : Brand.greenText} />
            </TouchableOpacity>
          </View>
          {groups.map((group) => (
            <View key={group.key} style={styles.dayGroup}>
              <View style={styles.datePill}>
                <Text style={styles.datePillText}>{group.dateHeader}</Text>
              </View>

              {group.fixtures.map((match) => {
                const hasScore = (match.status === 'Live' || match.status === 'Finished')
                  && match.homeScore != null && match.awayScore != null;
                return (
                  <React.Fragment key={match.id}>
                  <View style={styles.matchCard}>
                    <View style={styles.teamCol}>
                      <Text style={styles.teamNameText} numberOfLines={2}>{match.homeTeam}</Text>
                      <Text style={styles.scoreText}>{hasScore ? match.homeScore : '–'}</Text>
                    </View>

                    <View style={styles.crestCol}>
                      <Crest name={match.homeTeam} url={crestUrl(data!.teams, match.homeTeamId)} size={40} />
                    </View>

                    <View style={styles.centerCol}>
                      <Text style={styles.vsText}>VS</Text>
                      <Text style={[styles.timeText, match.status === 'Live' && styles.liveText]}>{statusLabel(match)}</Text>
                    </View>

                    <View style={styles.crestCol}>
                      <Crest name={match.awayTeam} url={crestUrl(data!.teams, match.awayTeamId)} size={40} />
                    </View>

                    <View style={styles.teamCol}>
                      <Text style={styles.teamNameText} numberOfLines={2}>{match.awayTeam}</Text>
                      <Text style={styles.scoreText}>{hasScore ? match.awayScore : '–'}</Text>
                    </View>
                  </View>
                  {SOCIAL_ENABLED ? (
                    // Fan Zone on: open this match's thread.
                    <TouchableOpacity
                      style={styles.discuss}
                      accessibilityLabel={`Discuss ${match.homeTeam} v ${match.awayTeam}`}
                      onPress={() => router.push({ pathname: '/social/thread', params: { fixtureId: String(match.id) } })}
                    >
                      <Ionicons name="chatbubbles-outline" size={14} color={Brand.greenText} />
                      <Text style={styles.discussText}>Discuss</Text>
                    </TouchableOpacity>
                  ) : null}
                  </React.Fragment>
                );
              })}
            </View>
          ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 24,
  },
  pageTitle: {
    fontFamily: Fonts.headingBold,
    fontSize: 32,
    color: Brand.ink,
    marginBottom: 16,
  },
  weekNavigator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F2F8F4',
    borderColor: '#B7DDC6',
    borderWidth: 1,
    borderRadius: 20,
    padding: 10,
    marginBottom: 20,
    ...Shadow,
  },
  weekArrow: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D6E6DC',
  },
  weekArrowDisabled: {
    opacity: 0.55,
  },
  weekHeading: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  weekEyebrow: {
    fontFamily: Fonts.bodyBold,
    fontSize: 11,
    letterSpacing: 2,
    color: Brand.greenText,
  },
  weekTitle: {
    fontFamily: Fonts.headingBold,
    fontSize: 20,
    color: Brand.ink,
    textAlign: 'center',
    marginTop: 3,
  },
  weekDates: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: Brand.inkSoft,
    marginTop: 2,
  },
  weekCount: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 12,
    color: Brand.greenText,
    marginTop: 5,
  },
  swipeHint: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: Brand.muted,
    marginTop: 5,
  },
  dayGroup: {
    marginBottom: 4,
  },
  datePill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Brand.green,
    borderRadius: 6,
    paddingVertical: 4,
    paddingHorizontal: 8,
    alignSelf: 'flex-start',
    marginBottom: 8,
  },
  datePillText: {
    fontFamily: Fonts.bodyMedium,
    color: Brand.greenText,
    fontSize: 14,
  },
  matchCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    ...Shadow,
  },
  teamCol: {
    flex: 1,
    alignItems: 'center',
  },
  teamNameText: {
    fontFamily: Fonts.body,
    fontSize: 12,
    lineHeight: 15,
    color: Brand.ink,
    textAlign: 'center',
  },
  scoreText: {
    fontFamily: Fonts.body,
    fontSize: 14,
    color: Brand.ink,
    marginTop: 2,
  },
  crestCol: {
    width: 48,
    alignItems: 'center',
  },
  centerCol: {
    width: 48,
    alignItems: 'center',
  },
  vsText: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: Brand.inkSoft,
  },
  timeText: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: Brand.inkSoft,
    marginTop: 2,
  },
  discuss: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 4,
    marginTop: -4,
    marginBottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#F2F8F4',
  },
  discussText: {
    fontFamily: Fonts.bodySemi,
    fontSize: 12,
    color: Brand.greenText,
  },
  liveText: {
    color: '#DC2626',
    fontFamily: Fonts.bodyBold,
  },
});
