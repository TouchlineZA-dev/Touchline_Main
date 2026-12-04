import React, { useState } from 'react';
import { RefreshControl, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';

import { Crest } from '@/src/components/Common';
import { Discussion } from '@/src/components/social/Discussion';
import { FormPills, MotmCard, Section, SEGMENT, StatsPanel, WinPrediction } from '@/src/components/social/Match';
import { SocialScreen } from '@/src/components/social/SocialScreen';
import { BackLink, Button, ErrorNote, Skeleton, social } from '@/src/components/social/ui';
import { api } from '@/src/lib/api/client';
import { useApi } from '@/src/lib/api/useApi';
import { buildTeamLookup, computeStandings } from '@/src/lib/football';
import { Insight, SocialApiError, socialApi, STATS_INFO_LINE } from '@/src/lib/social/api';
import { appLink } from '@/src/lib/social/helpers';
import { Brand, Fonts } from '@/src/theme/design';

/** A match: win prediction, half-time switch, head to head and form, Man of the Match, stats, the live room and the discussion. */
export default function MatchRoute() {
  return (
    <SocialScreen>
      <MatchScreen />
    </SocialScreen>
  );
}

const FINISHED_STATES = [5, 7, 8];
const LIVE_STATES = [2, 3, 4, 6, 9, 21, 22];

async function loadContext() {
  // Crests and league positions come from the main API (the table is built from the season's fixtures).
  const [{ fixtures }, { teams }, record] = await Promise.all([
    api.getFixtures().catch(() => ({ fixtures: [] as Awaited<ReturnType<typeof api.getFixtures>>['fixtures'] })),
    api.getTeams().catch(() => ({ teams: [] as Awaited<ReturnType<typeof api.getTeams>>['teams'] })),
    socialApi.trackRecord().catch(() => null),
  ]);
  const lookup = buildTeamLookup(teams);
  return { standings: computeStandings(fixtures, lookup), lookup, resolved: record?.matches ?? 0 };
}

function MatchScreen() {
  const { fixtureId } = useLocalSearchParams<{ fixtureId: string }>();
  const id = Number(fixtureId);
  const { data, error, loading, reload } = useApi(() => socialApi.insight(id), [id]);
  const { data: context } = useApi(loadContext, []);
  // A pick or switch replaces the loaded insight until the next reload.
  const [override, setOverride] = useState<{ base: Insight | null; value: Insight } | null>(null);
  const insight = override && override.base === data ? override.value : data;
  const setInsight = (value: Insight) => setOverride({ base: data, value });
  const [now] = useState(() => Date.now());

  const position = (teamId: number | null) => context?.standings.find((s) => s.teamId === teamId)?.position ?? null;
  const crest = (teamId: number | null) => (teamId != null ? context?.lookup.get(teamId)?.crestUrl ?? null : null);
  const state = insight?.stateId ?? null;
  const finished = state !== null && FINISHED_STATES.includes(state);
  const live = state !== null && LIVE_STATES.includes(state);
  const beforeKickoff = !!insight?.kickoff && Date.parse(insight.kickoff) > now && !live && !finished;
  const openCalls = () =>
    insight && router.push({ pathname: '/social/calls', params: { fixtureId: String(id), home: insight.homeTeam, away: insight.awayTeam, kickoff: insight.kickoff ?? '' } });

  return (
    <ScrollView contentContainerStyle={social.scroll} refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} />} keyboardShouldPersistTaps="handled">
      <View style={[social.row, { justifyContent: 'space-between' }]}>
        <BackLink label="Matches" />
        <TouchableOpacity
          onPress={() => insight && Share.share({ message: `${insight.homeTeam} v ${insight.awayTeam} on Touchline Fan Zone: ${appLink(`match?fixtureId=${id}`)}` }).catch(() => undefined)}
          accessibilityLabel="Share match"
          style={styles.iconButton}
        >
          <Ionicons name="share-social-outline" size={20} color={Brand.inkSoft} />
        </TouchableOpacity>
      </View>

      {error ? (
        <ErrorNote message={error instanceof SocialApiError && error.code === 'schema_not_ready' ? 'Match Insight is coming soon.' : error.message} onRetry={reload} />
      ) : !insight ? (
        <Skeleton rows={4} />
      ) : (
        <>
          <View style={social.card}>
            <Text style={styles.meta}>
              {[insight.competition, insight.kickoff ? new Date(insight.kickoff).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <View style={[social.row, { marginTop: 10 }]}>
              <TeamHead name={insight.homeTeam} url={crest(insight.homeTeamId)} position={position(insight.homeTeamId)} />
              <View style={{ alignItems: 'center', minWidth: 70 }}>
                {live || finished ? (
                  <Text style={styles.score}>
                    {insight.result?.homeScore ?? '–'}–{insight.result?.awayScore ?? '–'}
                  </Text>
                ) : (
                  <Text style={[social.meta, { fontSize: 14 }]}>v</Text>
                )}
                <Text style={[styles.state, live && { color: '#DC2626' }]}>{live ? (state === 3 ? 'HALF-TIME' : 'LIVE') : finished ? 'FULL TIME' : ''}</Text>
              </View>
              <TeamHead name={insight.awayTeam} url={crest(insight.awayTeamId)} position={position(insight.awayTeamId)} />
            </View>
          </View>

          <WinPrediction
            insight={insight}
            onChange={setInsight}
            onOpenCalls={openCalls}
            onOpenTrackRecord={() => router.push('/social/track-record')}
            showAccuracy={(context?.resolved ?? 0) >= 20}
          />

          <Section title="HEAD TO HEAD">
            {insight.headToHead.meetings.length === 0 ? (
              <Text style={social.meta}>These teams haven’t met recently.</Text>
            ) : (
              <>
                <Text style={social.body}>
                  <Text style={{ color: SEGMENT.home }}>
                    {insight.homeTeam} {insight.headToHead.homeWins}
                  </Text>
                  {' · '}
                  <Text style={{ color: SEGMENT.draw }}>Draws {insight.headToHead.draws}</Text>
                  {' · '}
                  <Text style={{ color: SEGMENT.away }}>
                    {insight.awayTeam} {insight.headToHead.awayWins}
                  </Text>
                </Text>
                {insight.headToHead.meetings.map((m) => (
                  <View key={m.fixtureId} style={[social.row, { justifyContent: 'space-between', paddingVertical: 4 }]}>
                    <Text style={[social.meta, { color: Brand.ink, flexShrink: 1 }]} numberOfLines={1}>
                      {m.homeTeam} {m.homeScore}–{m.awayScore} {m.awayTeam}
                    </Text>
                    <Text style={social.meta}>{m.kickoff ? new Date(m.kickoff).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: '2-digit' }) : ''}</Text>
                  </View>
                ))}
              </>
            )}
            <Text style={[styles.smallCaps, { marginTop: 10 }]}>FORM</Text>
            <View style={[social.row, { justifyContent: 'space-between', marginTop: 4 }]}>
              <Text style={[social.body, { flexShrink: 1 }]} numberOfLines={1}>
                {insight.homeTeam}
              </Text>
              <FormPills form={insight.form.home} />
            </View>
            <View style={[social.row, { justifyContent: 'space-between', marginTop: 6 }]}>
              <Text style={[social.body, { flexShrink: 1 }]} numberOfLines={1}>
                {insight.awayTeam}
              </Text>
              <FormPills form={insight.form.away} />
            </View>
            <Text style={[social.meta, { fontSize: 11, marginTop: 8 }]}>{STATS_INFO_LINE}</Text>
          </Section>

          {finished ? <MotmCard fixtureId={id} /> : null}
          <StatsPanel fixtureId={id} />

          <TouchableOpacity
            style={styles.liveRoom}
            onPress={() => router.push({ pathname: '/social/rooms', params: { fixtureId: String(id), title: `${insight.homeTeam} v ${insight.awayTeam}` } })}
            accessibilityRole="button"
          >
            <Ionicons name="radio-outline" size={22} color="#15803D" />
            <View style={{ flex: 1 }}>
              <Text style={social.metaStrong}>Live room</Text>
              <Text style={social.meta}>Chat with fans during the match, or make a private room for friends.</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={Brand.inkSoft} />
          </TouchableOpacity>

          <Text style={[styles.smallCaps, { marginTop: 6, marginBottom: 8 }]}>DISCUSSION</Text>
          <Discussion source={{ fixtureId: id }} composerExtra={beforeKickoff ? <Button label="Make a Call" ghost onPress={openCalls} style={{ marginBottom: 8 }} /> : null} />
        </>
      )}
    </ScrollView>
  );
}

function TeamHead({ name, url, position }: { name: string; url: string | null; position: number | null }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 4 }}>
      <Crest name={name} url={url} size={40} />
      <Text style={[social.metaStrong, { textAlign: 'center' }]} numberOfLines={2}>
        {name}
      </Text>
      {position !== null ? (
        <View style={styles.position}>
          <Text style={styles.positionText}>{ordinal(position)} in the league</Text>
        </View>
      ) : null}
    </View>
  );
}

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

const styles = StyleSheet.create({
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  meta: { fontFamily: Fonts.bodySemi, fontSize: 11, letterSpacing: 0.6, color: Brand.muted, textAlign: 'center', textTransform: 'uppercase' },
  score: { fontFamily: Fonts.headingBold, fontSize: 26, color: Brand.ink },
  state: { fontFamily: Fonts.bodyBold, fontSize: 10, color: Brand.muted },
  position: { borderRadius: 999, backgroundColor: '#F2F4F3', paddingHorizontal: 8, paddingVertical: 2 },
  positionText: { fontFamily: Fonts.bodySemi, fontSize: 10, color: Brand.muted },
  smallCaps: { fontFamily: Fonts.bodyBold, fontSize: 11, letterSpacing: 1.2, color: Brand.muted },
  liveRoom: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#9ED9B3', backgroundColor: '#F0FBF4', marginBottom: 10 },
});
