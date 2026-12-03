import React from 'react';
import { ScrollView, Text } from 'react-native';

import { UserCalls } from '@/src/components/social/Calls';
import { SocialScreen } from '@/src/components/social/SocialScreen';
import { BackLink, ErrorNote, Loading, social } from '@/src/components/social/ui';
import { useApi } from '@/src/lib/api/useApi';
import { socialApi } from '@/src/lib/social/api';

/** My Calls: open, won, lost and void, with points. */
export default function MyCallsRoute() {
  return (
    <SocialScreen>
      <MyCallsScreen />
    </SocialScreen>
  );
}

function MyCallsScreen() {
  const { data: me, error, loading } = useApi(() => socialApi.me(), []);
  return (
    <ScrollView contentContainerStyle={social.scroll}>
      <BackLink label="Calls" />
      <Text style={social.pageTitle}>My Calls</Text>
      {error ? (
        <ErrorNote message="Sign in to see your Calls." />
      ) : loading || !me ? (
        <Loading label="Loading…" />
      ) : (
        <UserCalls userId={me.userId} emptyText="You haven't made any Calls yet." />
      )}
    </ScrollView>
  );
}
