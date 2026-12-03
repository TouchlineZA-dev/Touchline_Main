import React, { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import { Leaderboard } from '@/src/components/social/Calls';
import { FixturePicker, nearbyFixtures } from '@/src/components/social/Fixtures';
import { SocialScreen } from '@/src/components/social/SocialScreen';
import { ThreadList } from '@/src/components/social/Threads';
import { ErrorNote, Loading, social } from '@/src/components/social/ui';
import { api } from '@/src/lib/api/client';
import { useApi } from '@/src/lib/api/useApi';
import { checkSocialAvailability, getSocialToken } from '@/src/lib/social/api';
import { Brand, Fonts } from '@/src/theme/design';

type Tab = 'threads' | 'live' | 'calls' | 'leaderboard';

const TABS: { key: Tab; label: string }[] = [
  { key: 'threads', label: 'Threads' },
  { key: 'live', label: 'Live' },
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
  if (availability !== 'available') return { availability, fixtures: [], signedIn: false, now: Date.now() };
  const [{ fixtures }, token] = await Promise.all([api.getFixtures().catch(() => ({ fixtures: [] })), getSocialToken()]);
  return { availability, fixtures, signedIn: Boolean(token), now: Date.now() };
}

function FanZoneHome() {
  const [tab, setTab] = useState<Tab>('threads');
  const { data, error, loading, reload } = useApi(loadHome, []);

  if (loading && !data) return <Loading label="Opening Fan Zone…" />;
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

  const nearby = nearbyFixtures(data?.fixtures ?? [], data?.now ?? 0);
  const upcoming = nearby.filter((f) => f.status !== 'Finished' && f.status !== 'Live' && Date.parse(f.kickoffUtc ?? '') > (data?.now ?? 0));

  return (
    <ScrollView contentContainerStyle={social.scroll} refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} />}>
      <Text style={social.pageTitle}>Fan Zone</Text>
      <View style={styles.segment}>
        {TABS.map((t) => (
          <TouchableOpacity key={t.key} onPress={() => setTab(t.key)} style={[styles.segmentItem, tab === t.key && styles.segmentActive]} accessibilityState={{ selected: tab === t.key }}>
            <Text style={[styles.segmentText, tab === t.key && styles.segmentTextActive]} numberOfLines={1}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === 'threads' ? <ThreadList /> : null}
      {tab === 'live' ? (
        <FixturePicker
          fixtures={nearby}
          emptyText="No matches around right now. Rooms open three hours before kickoff."
          onPick={(f) => router.push({ pathname: '/social/rooms', params: { fixtureId: String(f.id), title: `${f.homeTeam} v ${f.awayTeam}` } })}
        />
      ) : null}
      {tab === 'calls' ? (
        <View>
          {data?.signedIn ? (
            <TouchableOpacity style={styles.myCalls} onPress={() => router.push('/social/my-calls')}>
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
      {tab === 'leaderboard' ? <Leaderboard /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', backgroundColor: '#F2F8F4', borderRadius: 999, padding: 4, marginBottom: 14, borderWidth: 1, borderColor: '#D6E6DC' },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 999 },
  segmentActive: { backgroundColor: Brand.green },
  segmentText: { fontFamily: Fonts.bodySemi, fontSize: 12, color: Brand.inkSoft },
  segmentTextActive: { color: '#FFFFFF' },
  myCalls: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#B7DDC6', backgroundColor: '#F2F8F4', marginBottom: 10 },
  myCallsText: { fontFamily: Fonts.bodySemi, fontSize: 14, color: Brand.greenText },
  soon: { alignItems: 'center', paddingTop: 48 },
  soonIcon: { width: 72, height: 72, borderRadius: 20, backgroundColor: '#E8F5EC', alignItems: 'center', justifyContent: 'center' },
  soonTitle: { fontFamily: Fonts.headingBold, fontSize: 22, color: Brand.ink, marginTop: 16, textAlign: 'center' },
  soonText: { fontFamily: Fonts.body, fontSize: 14, lineHeight: 21, color: Brand.inkSoft, textAlign: 'center', marginTop: 8, maxWidth: 300 },
});
