import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';

import { MotwCard } from '@/src/components/social/Awards';
import { Leaderboard } from '@/src/components/social/Calls';
import { FixturePicker, nearbyFixtures } from '@/src/components/social/Fixtures';
import { SocialScreen } from '@/src/components/social/SocialScreen';
import { ThreadList } from '@/src/components/social/Threads';
import { Empty, ErrorNote, Skeleton, social } from '@/src/components/social/ui';
import { api } from '@/src/lib/api/client';
import { ApiFixture } from '@/src/lib/api/types';
import { useApi } from '@/src/lib/api/useApi';
import { checkSocialAvailability, getSocialToken, socialApi } from '@/src/lib/social/api';
import { Brand, Fonts } from '@/src/theme/design';

type Tab = 'matches' | 'threads' | 'calls' | 'leaderboard';

const TABS: { key: Tab; label: string }[] = [
  { key: 'matches', label: 'Matches' },
  { key: 'threads', label: 'Threads' },
  { key: 'calls', label: 'Calls' },
  { key: 'leaderboard', label: 'Leaderboard' },
];

/** Fan Zone home. Only reachable when EXPO_PUBLIC_SOCIAL_ENABLED=true (the tab is hidden otherwise). */
export default function FanZoneTab() {
  return (
    <SocialScreen>
      <FanZoneHome />
    </SocialScreen>
  );
}

async function loadHome() {
  const availability = await checkSocialAvailability();
  if (availability !== 'available') return { availability, fixtures: [] as ApiFixture[], clubs: [], me: null, now: Date.now() };
  const [{ fixtures }, { teams }, token] = await Promise.all([
    api.getFixtures().catch(() => ({ fixtures: [] as ApiFixture[] })),
    api.getTeams().catch(() => ({ teams: [] as { id: number; name: string }[] })),
    getSocialToken(),
  ]);
  const me = token ? await socialApi.me().catch(() => null) : null;
  return { availability, fixtures, clubs: teams.map((t) => ({ id: t.id, name: t.name })), me, now: Date.now() };
}

function FanZoneHome() {
  const [tab, setTab] = useState<Tab>('matches');
  const { data, error, loading, reload } = useApi(loadHome, []);
  const [unseen, setUnseen] = useState(0);

  // The reply badge refreshes whenever Fan Zone comes back into view (e.g. after reading replies in Me).
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getSocialToken().then((t) => {
        if (!t) return;
        socialApi
          .myReplies(1)
          .then((r) => active && setUnseen(r.unseenCount))
          .catch(() => undefined);
      });
      return () => {
        active = false;
      };
    }, []),
  );

  if (loading && !data) {
    return (
      <View style={social.scroll}>
        <Skeleton rows={5} />
      </View>
    );
  }
  if (error || data?.availability === 'unreachable') {
    return (
      <View style={social.scroll}>
        <ErrorNote message="Fan Zone can’t be reached right now. Please try again in a moment." onRetry={reload} />
      </View>
    );
  }
  if (data?.availability === 'coming_soon') {
    return (
      <View style={[social.scroll, styles.soon]}>
        <View style={styles.soonIcon}>
          <Ionicons name="chatbubbles-outline" size={34} color={Brand.greenText} />
        </View>
        <Text style={styles.soonTitle}>Fan Zone is coming soon</Text>
        <Text style={styles.soonText}>Threads, match Calls and live chat with other fans are on their way. Check back soon.</Text>
      </View>
    );
  }

  const now = data?.now ?? 0;
  const nearby = nearbyFixtures(data?.fixtures ?? [], now);
  const upcoming = nearby.filter((f) => f.status !== 'Finished' && f.status !== 'Live' && Date.parse(f.kickoffUtc ?? '') > now);
  const week = (data?.fixtures ?? []).filter((f) => f.kickoffUtc && Math.abs(Date.parse(f.kickoffUtc) - now) < 7 * 24 * 60 * 60 * 1000);
  const groups = [
    { label: 'LIVE NOW', items: week.filter((f) => f.status === 'Live') },
    { label: 'UPCOMING', items: week.filter((f) => f.status !== 'Live' && f.status !== 'Finished').sort((a, b) => Date.parse(a.kickoffUtc!) - Date.parse(b.kickoffUtc!)) },
    { label: 'RESULTS', items: week.filter((f) => f.status === 'Finished').sort((a, b) => Date.parse(b.kickoffUtc!) - Date.parse(a.kickoffUtc!)) },
  ].filter((g) => g.items.length > 0);
  const openMatch = (f: ApiFixture) => router.push({ pathname: '/social/match', params: { fixtureId: String(f.id) } });

  return (
    <ScrollView contentContainerStyle={social.scroll} refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} />}>
      <View style={[social.row, { justifyContent: 'space-between' }]}>
        <Text style={social.pageTitle}>Fan Zone</Text>
        <View style={[social.row, { gap: 4, marginBottom: 12 }]}>
          <TouchableOpacity onPress={() => router.push('/social/awards')} style={styles.iconButton} accessibilityLabel="Hall of Fame">
            <Ionicons name="trophy-outline" size={22} color={Brand.inkSoft} />
          </TouchableOpacity>
          {data?.me?.isModerator ? (
            <TouchableOpacity onPress={() => router.push('/social/mod')} style={styles.iconButton} accessibilityLabel="Moderation">
              <Ionicons name="shield-outline" size={22} color={Brand.inkSoft} />
            </TouchableOpacity>
          ) : null}
          {data?.me ? (
            <TouchableOpacity onPress={() => router.push('/social/me')} style={styles.meButton} accessibilityLabel={unseen > 0 ? `Me, ${unseen} new replies` : 'Me'}>
              <Ionicons name="person-circle-outline" size={20} color={Brand.ink} />
              <Text style={styles.meText}>Me</Text>
              {unseen > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{unseen > 99 ? '99+' : unseen}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
      <View style={styles.segment} accessibilityRole="tablist">
        {TABS.map((t) => (
          <TouchableOpacity key={t.key} onPress={() => setTab(t.key)} style={[styles.segmentItem, tab === t.key && styles.segmentActive]} accessibilityRole="tab" accessibilityState={{ selected: tab === t.key }}>
            <Text style={[styles.segmentText, tab === t.key && styles.segmentTextActive]} numberOfLines={1}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === 'matches' ? (
        <View>
          <MotwCard />
          {groups.length === 0 ? (
            <Empty text="No matches this week. Check back closer to the weekend." />
          ) : (
            groups.map((g) => (
              <View key={g.label}>
                <Text style={styles.groupLabel}>{g.label}</Text>
                <FixturePicker fixtures={g.items} onPick={openMatch} emptyText="" />
              </View>
            ))
          )}
        </View>
      ) : null}
      {tab === 'threads' ? <ThreadList /> : null}
      {tab === 'calls' ? (
        <View>
          {data?.me ? (
            <TouchableOpacity style={styles.myCalls} onPress={() => router.push('/social/me')}>
              <Ionicons name="trophy-outline" size={18} color={Brand.greenText} />
              <Text style={styles.myCallsText}>My Calls</Text>
              <Ionicons name="chevron-forward" size={16} color={Brand.greenText} style={{ marginLeft: 'auto' }} />
            </TouchableOpacity>
          ) : null}
          <FixturePicker
            fixtures={upcoming}
            emptyText="No upcoming matches to make a Call on right now."
            onPick={(f) => router.push({ pathname: '/social/calls', params: { fixtureId: String(f.id), home: f.homeTeam, away: f.awayTeam, kickoff: f.kickoffUtc ?? '' } })}
          />
        </View>
      ) : null}
      {tab === 'leaderboard' ? <Leaderboard clubs={data?.clubs ?? []} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', backgroundColor: '#F2F8F4', borderRadius: 999, padding: 4, marginBottom: 14, borderWidth: 1, borderColor: '#D6E6DC' },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 999, minHeight: 36 },
  segmentActive: { backgroundColor: Brand.green },
  segmentText: { fontFamily: Fonts.bodySemi, fontSize: 12, color: Brand.inkSoft },
  segmentTextActive: { color: '#FFFFFF' },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  meButton: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: '#D6E6DC' },
  meText: { fontFamily: Fonts.bodySemi, fontSize: 13, color: Brand.ink },
  badge: { position: 'absolute', top: -2, right: -4, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: Brand.green, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeText: { fontFamily: Fonts.bodyBold, fontSize: 10, color: '#FFFFFF' },
  groupLabel: { fontFamily: Fonts.bodyBold, fontSize: 11, letterSpacing: 1.2, color: Brand.muted, marginBottom: 6, marginTop: 4 },
  myCalls: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#B7DDC6', backgroundColor: '#F2F8F4', marginBottom: 10, minHeight: 44 },
  myCallsText: { fontFamily: Fonts.bodySemi, fontSize: 14, color: Brand.greenText },
  soon: { alignItems: 'center', paddingTop: 48 },
  soonIcon: { width: 72, height: 72, borderRadius: 20, backgroundColor: '#E8F5EC', alignItems: 'center', justifyContent: 'center' },
  soonTitle: { fontFamily: Fonts.headingBold, fontSize: 22, color: Brand.ink, marginTop: 16, textAlign: 'center' },
  soonText: { fontFamily: Fonts.body, fontSize: 14, lineHeight: 21, color: Brand.inkSoft, textAlign: 'center', marginTop: 8, maxWidth: 300 },
});
