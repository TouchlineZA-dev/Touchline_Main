import React, { useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { SocialScreen } from '@/src/components/social/SocialScreen';
import { BackLink, Empty, ErrorNote, Pill, PillRow, Skeleton, social, TimeAgo } from '@/src/components/social/ui';
import { api } from '@/src/lib/api/client';
import { useApi } from '@/src/lib/api/useApi';
import { SocialApiError, socialApi } from '@/src/lib/social/api';

/** The Hall of Fame: every Touchline Man of the Match and Man of the Weekend winner, with a season filter. */
export default function AwardsRoute() {
  return (
    <SocialScreen>
      <AwardsScreen />
    </SocialScreen>
  );
}

function AwardsScreen() {
  const { data: season } = useApi(() => api.getCurrentSeason().catch(() => null), []);
  const [seasonId, setSeasonId] = useState<number | undefined>(undefined);
  const [view, setView] = useState<'winners' | 'players'>('winners');
  const { data, error, loading, reload } = useApi(() => socialApi.awards(seasonId), [seasonId]);
  const current = season ? { id: season.id, name: season.name } : null;

  return (
    <ScrollView contentContainerStyle={social.scroll} refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} />}>
      <BackLink label="Fan Zone" />
      <Text style={social.pageTitle}>Hall of Fame</Text>
      <PillRow>
        <Pill label="All seasons" active={seasonId === undefined} onPress={() => setSeasonId(undefined)} />
        {current ? <Pill label={current.name} active={seasonId === current.id} onPress={() => setSeasonId(current.id)} /> : null}
      </PillRow>
      <PillRow>
        <Pill label="Winners" active={view === 'winners'} onPress={() => setView('winners')} />
        <Pill label="Most awards" active={view === 'players'} onPress={() => setView('players')} />
      </PillRow>
      {error ? (
        <ErrorNote message={error instanceof SocialApiError && error.code === 'schema_not_ready' ? 'Awards are coming soon.' : error.message} onRetry={reload} />
      ) : !data ? (
        <Skeleton rows={4} />
      ) : data.winners.length === 0 ? (
        <Empty text="No winners yet. Vote for Man of the Match after full time." />
      ) : view === 'winners' ? (
        data.winners.map((w, i) => (
          <View key={`${w.award}-${w.playerId}-${i}`} style={[social.card, social.row, { gap: 10 }]}>
            <Ionicons name="trophy" size={18} color={w.award === 'motw' ? '#D97706' : '#2E9E4F'} />
            <View style={{ flex: 1 }}>
              <Text style={social.metaStrong} numberOfLines={1}>
                {w.name}
                {w.shared ? ' (shared)' : ''}
              </Text>
              <Text style={social.meta} numberOfLines={1}>
                {w.award === 'motw' ? 'Man of the Weekend' : 'Man of the Match'} · {w.label} · {w.teamName}
              </Text>
            </View>
            <TimeAgo iso={w.closedAt} />
          </View>
        ))
      ) : (
        data.players.map((p) => (
          <View key={p.playerId} style={[social.card, social.row, { justifyContent: 'space-between' }]}>
            <View style={{ flexShrink: 1 }}>
              <Text style={social.metaStrong}>{p.name}</Text>
              <Text style={social.meta}>{p.teamName}</Text>
            </View>
            <Text style={social.meta}>
              {p.motw} weekend · {p.motm} match
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}
