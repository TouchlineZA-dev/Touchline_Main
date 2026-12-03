import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { CallCard, MakeCall } from '@/src/components/social/Calls';
import { SocialScreen } from '@/src/components/social/SocialScreen';
import { BackLink, Button, Empty, ErrorNote, Loading, Pill, PillRow, social } from '@/src/components/social/ui';
import { useApi } from '@/src/lib/api/useApi';
import { formatDayHeader, formatKickoffTime } from '@/src/lib/football';
import { Call, socialApi } from '@/src/lib/social/api';

/** A fixture's Calls (new / contrarian), agree or disagree once, and making a Call before kickoff. */
export default function CallsRoute() {
  return (
    <SocialScreen>
      <CallsScreen />
    </SocialScreen>
  );
}

function CallsScreen() {
  const { fixtureId, home, away, kickoff } = useLocalSearchParams<{ fixtureId: string; home: string; away: string; kickoff?: string }>();
  const [sort, setSort] = useState<'new' | 'contrarian'>('new');
  const { data, error, loading, reload } = useApi(() => socialApi.fixtureCalls(Number(fixtureId), sort), [fixtureId, sort]);
  const [made, setMade] = useState<Call[]>([]);
  const [patches, setPatches] = useState<Record<number, Call>>({});
  const [making, setMaking] = useState(false);
  // Captured when the screen opens: whether this match still takes Calls.
  const [openedAt] = useState(() => Date.now());
  const beforeKickoff = kickoff ? Date.parse(kickoff) > openedAt : false;

  const calls = [...made, ...(data?.items ?? []).filter((c) => !made.some((m) => m.id === c.id))].map((c) => patches[c.id] ?? c);

  return (
    <ScrollView contentContainerStyle={social.scroll} keyboardShouldPersistTaps="handled">
      <BackLink label="Calls" />
      <View style={social.card}>
        <Text style={social.title}>
          {home} v {away}
        </Text>
        <Text style={social.meta}>
          {kickoff ? `${formatDayHeader(kickoff)} · ${formatKickoffTime(kickoff)}` : 'Kickoff TBC'} · {beforeKickoff ? 'Calls lock at kickoff' : 'Calls are locked'}
        </Text>
        {beforeKickoff && !making ? <Button label="Make a Call" onPress={() => setMaking(true)} style={{ marginTop: 10 }} /> : null}
      </View>

      {making ? (
        <MakeCall
          fixtureId={Number(fixtureId)}
          homeTeam={home}
          awayTeam={away}
          onCancel={() => setMaking(false)}
          onMade={(call) => {
            setMaking(false);
            setMade((current) => [call, ...current]);
          }}
        />
      ) : null}

      <PillRow>
        <Pill label="New" active={sort === 'new'} onPress={() => setSort('new')} />
        <Pill label="Contrarian" active={sort === 'contrarian'} onPress={() => setSort('contrarian')} />
      </PillRow>

      {error ? (
        <ErrorNote message={`Could not load Calls: ${error.message}`} onRetry={reload} />
      ) : loading && !data ? (
        <Loading label="Loading Calls…" />
      ) : calls.length === 0 ? (
        <Empty text="No Calls on this match yet." />
      ) : (
        calls.map((call) => (
          <CallCard key={call.id} call={call} locked={!beforeKickoff} onChanged={(c) => setPatches((cur) => ({ ...cur, [c.id]: c }))} />
        ))
      )}
    </ScrollView>
  );
}
