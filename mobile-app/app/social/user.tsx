import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { UserCalls } from '@/src/components/social/Calls';
import { SocialScreen } from '@/src/components/social/SocialScreen';
import { BackLink, ErrorNote, Loading, social, TierBadge } from '@/src/components/social/ui';
import { useApi } from '@/src/lib/api/useApi';
import { socialApi } from '@/src/lib/social/api';
import { accuracyText } from '@/src/lib/social/format';
import { Brand, Fonts } from '@/src/theme/design';

/** A fan's reputation (season, week, all time) and their Calls. */
export default function UserRoute() {
  return (
    <SocialScreen>
      <UserScreen />
    </SocialScreen>
  );
}

function UserScreen() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const { data: rep, error, loading } = useApi(() => socialApi.reputation(Number(userId)), [userId]);

  return (
    <ScrollView contentContainerStyle={social.scroll}>
      <BackLink label="Leaderboard" />
      {error ? (
        <ErrorNote message={`Could not load this fan: ${error.message}`} />
      ) : loading || !rep ? (
        <Loading label="Loading fan…" />
      ) : (
        <>
          <View style={social.card}>
            <View style={[social.row, { justifyContent: 'space-between' }]}>
              <Text style={[social.title, { fontSize: 20 }]}>{rep.username}</Text>
              <TierBadge tier={rep.season.tier} />
            </View>
            <View style={[social.row, { gap: 8, marginTop: 12 }]}>
              {([
                ['Season', rep.season],
                ['Week', rep.week],
                ['All time', rep.allTime],
              ] as const).map(([label, record]) => (
                <View key={label} style={{ flex: 1, alignItems: 'center', padding: 8, borderRadius: 10, backgroundColor: '#F2F8F4' }}>
                  <Text style={[social.meta, { fontSize: 10, textTransform: 'uppercase' }]}>{label}</Text>
                  <Text style={{ fontFamily: Fonts.headingBold, fontSize: 18, color: Brand.ink }}>{Number(record.score).toFixed(1)}</Text>
                  <Text style={[social.meta, { fontSize: 11 }]}>
                    {record.won}W {record.lost}L · {accuracyText(record.accuracy)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
          <UserCalls userId={Number(userId)} emptyText="No Calls yet." />
        </>
      )}
    </ScrollView>
  );
}
