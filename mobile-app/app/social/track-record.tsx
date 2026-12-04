import React from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import { SocialScreen } from '@/src/components/social/SocialScreen';
import { BackLink, ErrorNote, Skeleton, social } from '@/src/components/social/ui';
import { useApi } from '@/src/lib/api/useApi';
import { socialApi, STATS_INFO_LINE } from '@/src/lib/social/api';
import { Brand, Fonts } from '@/src/theme/design';

/** How accurate are fans? Each view of a match scored over finished matches, frozen at kickoff. */
export default function TrackRecordRoute() {
  return (
    <SocialScreen>
      <TrackRecordScreen />
    </SocialScreen>
  );
}

function TrackRecordScreen() {
  const { data, error, loading, reload } = useApi(() => socialApi.trackRecord(), []);
  return (
    <ScrollView contentContainerStyle={social.scroll} refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} />}>
      <BackLink label="Match" />
      <View style={social.card}>
        <Text style={[social.title, { fontSize: 18 }]}>How accurate are fans?</Text>
        <Text style={[social.meta, { marginTop: 4 }]}>
          Hit rate: how often the side a view leaned to happened. Lower Brier scores are better (0 is perfect; picking a third each scores 0.67).
        </Text>
      </View>
      {error ? (
        <ErrorNote message={error.message} onRetry={reload} />
      ) : !data ? (
        <Skeleton rows={3} />
      ) : (
        data.sources.map((s) => (
          <View key={s.name} style={social.card}>
            <View style={[social.row, { justifyContent: 'space-between' }]}>
              <Text style={social.metaStrong}>{s.label}</Text>
              <Text style={[social.meta, { fontSize: 11 }]}>Based on {s.matches} matches</Text>
            </View>
            {s.matches === 0 ? (
              <Text style={[social.meta, { marginTop: 6 }]}>Not enough finished matches yet.</Text>
            ) : (
              <View style={[social.row, { gap: 8, marginTop: 8 }]}>
                <Stat label="Hit rate" value={s.hitRate !== null ? `${Math.round(s.hitRate * 100)}%` : '–'} />
                <Stat label="Brier score" value={s.brier !== null ? s.brier.toFixed(3) : '–'} />
              </View>
            )}
          </View>
        ))
      )}
      <Text style={[social.meta, { fontSize: 11 }]}>{STATS_INFO_LINE}</Text>
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, padding: 8, borderRadius: 10, backgroundColor: '#F2F8F4' }}>
      <Text style={[social.meta, { fontSize: 11 }]}>{label}</Text>
      <Text style={{ fontFamily: Fonts.headingBold, fontSize: 18, color: Brand.ink }}>{value}</Text>
    </View>
  );
}
