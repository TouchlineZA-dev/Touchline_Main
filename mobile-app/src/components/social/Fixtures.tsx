import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

import { Crest } from '@/src/components/Common';
import { ApiFixture } from '@/src/lib/api/types';
import { formatDayHeader, formatKickoffTime } from '@/src/lib/football';
import { Fonts } from '@/src/theme/design';
import { Empty, social } from './ui';

/** Fixtures worth a room or a Call: live now, or kicking off / finished within three days. */
export function nearbyFixtures(fixtures: ApiFixture[], now: number): ApiFixture[] {
  const window = 3 * 24 * 60 * 60 * 1000;
  return fixtures
    .filter((f) => f.kickoffUtc && (f.status === 'Live' || Math.abs(Date.parse(f.kickoffUtc) - now) < window))
    .sort((a, b) => Number(b.status === 'Live') - Number(a.status === 'Live') || Date.parse(a.kickoffUtc ?? '') - Date.parse(b.kickoffUtc ?? ''));
}

export function FixturePicker({ fixtures, onPick, emptyText }: { fixtures: ApiFixture[]; onPick: (fixture: ApiFixture) => void; emptyText: string }) {
  if (fixtures.length === 0) return <Empty text={emptyText} />;
  return (
    <View>
      {fixtures.map((f) => {
        const live = f.status === 'Live';
        const finished = f.status === 'Finished';
        return (
          <TouchableOpacity key={f.id} style={[social.card, social.row, { gap: 10 }, live && { borderWidth: 1, borderColor: '#9ED9B3' }]} onPress={() => onPick(f)}>
            <Crest name={f.homeTeam} size={26} />
            <View style={{ flex: 1 }}>
              <Text style={social.metaStrong} numberOfLines={1}>
                {f.homeTeam} v {f.awayTeam}
              </Text>
              <Text style={[social.meta, live && { color: '#DC2626', fontFamily: Fonts.bodyBold }]}>
                {live
                  ? `LIVE · ${f.homeScore ?? 0}-${f.awayScore ?? 0}`
                  : finished
                    ? `FT · ${f.homeScore ?? 0}-${f.awayScore ?? 0}`
                    : f.kickoffUtc
                      ? `${formatDayHeader(f.kickoffUtc)} · ${formatKickoffTime(f.kickoffUtc)}`
                      : 'TBC'}
              </Text>
            </View>
            <Crest name={f.awayTeam} size={26} />
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export const fixtureTitle = (f: Pick<ApiFixture, 'homeTeam' | 'awayTeam'>) => `${f.homeTeam} v ${f.awayTeam}`;
