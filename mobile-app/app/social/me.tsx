import React, { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';

import { CallCard } from '@/src/components/social/Calls';
import { SocialScreen } from '@/src/components/social/SocialScreen';
import { BackLink, Button, Empty, ErrorNote, Pill, PillRow, Skeleton, social, TimeAgo } from '@/src/components/social/ui';
import { useApi } from '@/src/lib/api/useApi';
import { BlockedFan, Call, Post, socialApi } from '@/src/lib/social/api';
import { useSocialFeedback } from '@/src/lib/social/feedback';

type Tab = 'replies' | 'posts' | 'calls' | 'rooms' | 'blocked';

/** Me: replies to me (marked seen when opened), my posts, my Calls, my rooms and the fans I've blocked. */
export default function MeRoute() {
  return (
    <SocialScreen>
      <MeScreen />
    </SocialScreen>
  );
}

function MeScreen() {
  const [tab, setTab] = useState<Tab>('replies');
  return (
    <ScrollView contentContainerStyle={social.scroll}>
      <BackLink label="Fan Zone" />
      <Text style={social.pageTitle}>Me</Text>
      <PillRow>
        {(
          [
            ['replies', 'Replies to me'],
            ['posts', 'My posts'],
            ['calls', 'My Calls'],
            ['rooms', 'My rooms'],
            ['blocked', 'Blocked fans'],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <Pill key={key} label={label} active={tab === key} onPress={() => setTab(key)} />
        ))}
      </PillRow>
      {tab === 'replies' ? <Replies /> : null}
      {tab === 'posts' ? <MyPosts /> : null}
      {tab === 'calls' ? <MyCalls /> : null}
      {tab === 'rooms' ? <MyRooms /> : null}
      {tab === 'blocked' ? <Blocked /> : null}
    </ScrollView>
  );
}

function PostRow({ post }: { post: Post }) {
  return (
    <TouchableOpacity style={social.card} onPress={() => router.push({ pathname: '/social/thread', params: { id: String(post.threadId) } })}>
      <View style={[social.row, { justifyContent: 'space-between' }]}>
        <Text style={social.metaStrong}>{post.removed ? 'Removed by the author' : post.author?.username ?? 'Fan'}</Text>
        <TimeAgo iso={post.createdAt} />
      </View>
      <Text style={[social.body, { marginTop: 4 }]} numberOfLines={3}>
        {post.isHidden ? 'Hidden by a moderator' : post.removed ? 'Removed by the author' : post.blockedAuthor ? 'Hidden: you blocked this fan' : post.body}
      </Text>
      <Text style={[social.meta, { marginTop: 4 }]}>
        {post.upvotes} up · {post.replyCount} replies{post.parentId ? ' · a reply' : ''}
      </Text>
    </TouchableOpacity>
  );
}

function Replies() {
  const { data, error, loading, reload } = useApi(() => socialApi.myReplies(1), []);
  // Opening the list marks everything in it as seen.
  useEffect(() => {
    if (data && data.items.length > 0 && data.unseenCount > 0) socialApi.markRepliesSeen().catch(() => undefined);
  }, [data]);
  if (error) return <ErrorNote message={error.message} onRetry={reload} />;
  if (loading && !data) return <Skeleton rows={3} />;
  if (!data || data.items.length === 0) return <Empty text="No replies yet. Post a take and fans will reply here." />;
  return (
    <View>
      {data.unseenCount > 0 ? <Text style={[social.metaStrong, { marginBottom: 8 }]}>{data.unseenCount} new</Text> : null}
      {data.items.map((p) => (
        <PostRow key={p.id} post={p} />
      ))}
    </View>
  );
}

function MyPosts() {
  const { data, error, loading, reload } = useApi(() => socialApi.myPosts(1), []);
  if (error) return <ErrorNote message={error.message} onRetry={reload} />;
  if (loading && !data) return <Skeleton rows={3} />;
  if (!data || data.items.length === 0) return <Empty text="You haven’t posted yet. Open a match or thread and share your take." />;
  return (
    <View>
      {data.items.map((p) => (
        <PostRow key={p.id} post={p} />
      ))}
    </View>
  );
}

function MyCalls() {
  const [status, setStatus] = useState<string | undefined>(undefined);
  const { data, error, loading, reload } = useApi(() => socialApi.myCalls(status), [status]);
  const [patches, setPatches] = useState<Record<number, Call>>({});
  const [now] = useState(() => Date.now());
  return (
    <View>
      <PillRow>
        {[undefined, 'open', 'won', 'lost', 'void'].map((s) => (
          <Pill key={s ?? 'all'} label={s ?? 'All'} active={status === s} onPress={() => setStatus(s)} />
        ))}
      </PillRow>
      {error ? (
        <ErrorNote message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <Skeleton rows={2} />
      ) : !data || data.items.length === 0 ? (
        <Empty text="No Calls here. Make one on an upcoming match." />
      ) : (
        data.items.map((c) => {
          const call = patches[c.id] ?? c;
          return <CallCard key={c.id} call={call} locked={Date.parse(call.locksAt) <= now} onChanged={(nc) => setPatches((p) => ({ ...p, [nc.id]: nc }))} />;
        })
      )}
    </View>
  );
}

function MyRooms() {
  const { data, error, loading, reload } = useApi(() => socialApi.myRooms(), []);
  if (error) return <ErrorNote message={error.message} onRetry={reload} />;
  if (loading && !data) return <Skeleton rows={2} />;
  if (!data || data.length === 0) return <Empty text="You’re not in any private rooms. Make one from a match’s live room, or join with a code." />;
  return (
    <View>
      {data.map((r) => (
        <TouchableOpacity key={r.id} style={social.card} onPress={() => router.push({ pathname: '/social/room', params: { roomId: String(r.id) } })}>
          <Text style={social.metaStrong}>{r.name}</Text>
          <Text style={social.meta}>
            {r.homeTeam} v {r.awayTeam} · {r.closedAt ? 'Closed' : r.phase === 'open' ? 'Open now' : r.phase === 'closed' ? 'Closed' : 'Opens before kickoff'}
            {r.isOwner ? ' · you own it' : ''}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function Blocked() {
  const { run } = useSocialFeedback();
  const { data, error, loading, reload } = useApi(() => socialApi.blocks(), []);
  const [removed, setRemoved] = useState<number[]>([]);
  const unblock = async (fan: BlockedFan) => {
    setRemoved((r) => [...r, fan.userId]);
    const ok = await run(() => socialApi.unblock(fan.userId).then(() => true));
    if (!ok) setRemoved((r) => r.filter((id) => id !== fan.userId));
  };
  if (error) return <ErrorNote message={error.message} onRetry={reload} />;
  if (loading && !data) return <Skeleton rows={2} />;
  const fans = (data ?? []).filter((f) => !removed.includes(f.userId));
  if (fans.length === 0) return <Empty text="You haven’t blocked anyone. Blocking is private: the fan isn’t told." />;
  return (
    <ScrollView refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}>
      {fans.map((f) => (
        <View key={f.userId} style={[social.card, social.row, { justifyContent: 'space-between' }]}>
          <View>
            <Text style={social.metaStrong}>{f.username}</Text>
            <TimeAgo iso={f.blockedAt} />
          </View>
          <Button label="Unblock" ghost onPress={() => void unblock(f)} />
        </View>
      ))}
    </ScrollView>
  );
}
