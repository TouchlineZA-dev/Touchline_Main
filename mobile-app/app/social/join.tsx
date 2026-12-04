import React, { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { SocialScreen } from '@/src/components/social/SocialScreen';
import { BackLink, Button, ErrorNote, Loading, social } from '@/src/components/social/ui';
import { getSocialToken, SocialApiError, socialApi } from '@/src/lib/social/api';

/** A private room invite link: touchlinesa://social/join?code=ABCD2345. Joins, then opens the room. */
export default function JoinRoute() {
  return (
    <SocialScreen>
      <JoinScreen />
    </SocialScreen>
  );
}

function JoinScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [error, setError] = useState<string | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!code) {
        setError('This invite link has no code.');
        return;
      }
      if (!(await getSocialToken())) {
        if (active) setNeedsSignIn(true);
        return;
      }
      try {
        const room = await socialApi.joinRoom(code);
        if (active) router.replace({ pathname: '/social/room', params: { roomId: String(room.id) } });
      } catch (e) {
        if (!active) return;
        setError(
          e instanceof SocialApiError && e.code === 'room_not_found'
            ? 'That invite code doesn’t match a room. Ask for a new link.'
            : e instanceof SocialApiError && e.code === 'room_closed'
              ? 'This room has been closed by its owner.'
              : (e as Error).message,
        );
      }
    })();
    return () => {
      active = false;
    };
  }, [code]);

  return (
    <ScrollView contentContainerStyle={social.scroll}>
      <BackLink label="Fan Zone" />
      {needsSignIn ? (
        <>
          <ErrorNote message="Sign in to join this private room." />
          <Button label="Sign in" onPress={() => router.push('/modal')} />
        </>
      ) : error ? (
        <ErrorNote message={error} />
      ) : (
        <Loading label="Joining the room…" />
      )}
    </ScrollView>
  );
}
