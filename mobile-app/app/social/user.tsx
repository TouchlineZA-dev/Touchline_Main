import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { UserCalls } from '@/src/components/social/Calls';
import { SocialScreen } from '@/src/components/social/SocialScreen';
import { BackLink, Button, ConfirmSheet, ErrorNote, Skeleton, social, TierBadge } from '@/src/components/social/ui';
import { useApi } from '@/src/lib/api/useApi';
import { getSocialToken, socialApi } from '@/src/lib/social/api';
import { useSocialFeedback } from '@/src/lib/social/feedback';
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
  const { run, ensureCanWrite } = useSocialFeedback();
  const [myUserId, setMyUserId] = useState<number | null>(null);
  const [blocked, setBlocked] = useState<boolean | null>(null);
  const [confirmBlock, setConfirmBlock] = useState(false);

  // Whether I've blocked this fan (blocks are private, so only with a token).
  useEffect(() => {
    let active = true;
    (async () => {
      if (!(await getSocialToken())) return;
      const me = await socialApi.me().catch(() => null);
      if (!active || !me) return;
      setMyUserId(me.userId);
      if (me.userId === Number(userId)) return;
      const list = await socialApi.blocks().catch(() => null);
      if (active && list) setBlocked(list.some((b) => b.userId === Number(userId)));
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const toggleBlock = async () => {
    setConfirmBlock(false);
    if (!(await ensureCanWrite())) return;
    const next = !blocked;
    setBlocked(next);
    const ok = await run(() => (next ? socialApi.block(Number(userId)).then(() => true) : socialApi.unblock(Number(userId)).then(() => true)));
    if (!ok) setBlocked(!next);
  };

  return (
    <ScrollView contentContainerStyle={social.scroll}>
      <BackLink label="Back" />
      {error ? (
        <ErrorNote message={`Could not load this fan: ${error.message}`} />
      ) : loading || !rep ? (
        <Skeleton rows={2} />
      ) : (
        <>
          <View style={social.card}>
            <View style={[social.row, { justifyContent: 'space-between' }]}>
              <Text style={[social.title, { fontSize: 20 }]}>{rep.username}</Text>
              <TierBadge tier={rep.season.tier} />
            </View>
            {myUserId !== null && myUserId !== Number(userId) && blocked !== null ? (
              <Button label={blocked ? 'Unblock' : 'Block'} ghost onPress={() => (blocked ? void toggleBlock() : setConfirmBlock(true))} style={{ alignSelf: 'flex-start', marginTop: 10 }} />
            ) : null}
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
      <ConfirmSheet
        visible={confirmBlock}
        title={`Block ${rep?.username ?? 'this fan'}?`}
        body="Their posts, Calls and messages are collapsed for you, with a Show option. It’s private: they aren’t told. You can unblock any time from Me."
        confirmLabel="Block"
        destructive
        onConfirm={() => void toggleBlock()}
        onCancel={() => setConfirmBlock(false)}
      />
    </ScrollView>
  );
}
