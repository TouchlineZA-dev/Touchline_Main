import React, { useState } from 'react';
import { RefreshControl, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';

import { SocialScreen, ReportSheet } from '@/src/components/social/SocialScreen';
import { PostCard } from '@/src/components/social/Threads';
import { BackLink, Button, Empty, ErrorNote, InlineRefusal, Loading, Pill, PillRow, social, VerifiedTick } from '@/src/components/social/ui';
import { useApi } from '@/src/lib/api/useApi';
import { getSocialToken, Post, ReportTarget, SocialApiError, socialApi } from '@/src/lib/social/api';
import { useSocialFeedback } from '@/src/lib/social/feedback';
import { Brand } from '@/src/theme/design';

/** A thread by id, or a match's (fixtureId) or team's (teamId) thread, opened from "Discuss". */
export default function ThreadRoute() {
  return (
    <SocialScreen>
      <ThreadScreen />
    </SocialScreen>
  );
}

async function loadThread(params: { id?: string; fixtureId?: string; teamId?: string }, sort: 'new' | 'top') {
  const thread = params.id
    ? await socialApi.thread(Number(params.id))
    : params.fixtureId
      ? await socialApi.fixtureThread(Number(params.fixtureId))
      : await socialApi.teamThread(Number(params.teamId));
  const posts = await socialApi.posts(thread.id, sort);
  const me = (await getSocialToken()) ? await socialApi.me().catch(() => null) : null;
  return { thread, posts: posts.items, myUserId: me?.userId ?? null };
}

function ThreadScreen() {
  const params = useLocalSearchParams<{ id?: string; fixtureId?: string; teamId?: string }>();
  const { run, ensureCanWrite } = useSocialFeedback();
  const [sort, setSort] = useState<'new' | 'top'>('new');
  const { data, error, loading, reload } = useApi(() => loadThread(params, sort), [params.id, params.fixtureId, params.teamId, sort]);
  const [added, setAdded] = useState<Post[]>([]);
  const [patches, setPatches] = useState<Record<number, Post>>({});
  const [body, setBody] = useState('');
  const [inline, setInline] = useState<SocialApiError | null>(null);
  const [sending, setSending] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ type: ReportTarget; id: number } | null>(null);

  const thread = data?.thread ?? null;
  const posts = [...added, ...(data?.posts ?? []).filter((p) => !added.some((a) => a.id === p.id))].map((p) => patches[p.id] ?? p);

  const submit = async () => {
    if (!thread || !(await ensureCanWrite())) return;
    setSending(true);
    setInline(null);
    const post = await run(() => socialApi.createPost(thread.id, body.trim()), { onInline: setInline });
    setSending(false);
    if (post) {
      setBody('');
      // The body the API returns: softened words may have been replaced.
      setAdded((current) => [post, ...current]);
    }
  };

  const notOpenedYet = error instanceof SocialApiError && error.code === 'thread_not_found' && !params.id;

  return (
    <ScrollView contentContainerStyle={social.scroll} refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} />} keyboardShouldPersistTaps="handled">
      <BackLink label="Back" />
      {error ? (
        <ErrorNote message={notOpenedYet ? 'No one has started this discussion yet. Sign in and be the first!' : error.message} onRetry={reload} />
      ) : loading && !data ? (
        <Loading label="Loading discussion…" />
      ) : thread ? (
        <>
          <View style={social.card}>
            <View style={social.kind}>
              <Text style={social.kindText}>{thread.kind}</Text>
            </View>
            <View style={[social.row, { marginTop: 8 }]}>
              <Text style={[social.title, { fontSize: 18, flexShrink: 1 }]}>{thread.isHidden ? 'Hidden by a moderator' : thread.title}</Text>
              <VerifiedTick verified={thread.verified} />
            </View>
            <View style={[social.row, { justifyContent: 'space-between', marginTop: 8 }]}>
              <Text style={social.meta}>{thread.postCount} posts</Text>
              <TouchableOpacity style={social.action} onPress={() => setReportTarget({ type: 'thread', id: thread.id })} accessibilityLabel="Report thread">
                <Ionicons name="flag-outline" size={15} color={Brand.inkSoft} />
                <Text style={social.actionText}>Report</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={social.card}>
            <TextInput value={body} onChangeText={setBody} multiline maxLength={4000} placeholder="Add your take" placeholderTextColor={Brand.muted} style={[social.input, social.multiline]} />
            <InlineRefusal error={inline} />
            <Button label={sending ? 'Posting…' : 'Post'} onPress={submit} disabled={!body.trim() || sending || thread.isHidden} style={{ alignSelf: 'flex-end', marginTop: 8 }} />
          </View>

          <PillRow>
            <Pill label="New" active={sort === 'new'} onPress={() => setSort('new')} />
            <Pill label="Top" active={sort === 'top'} onPress={() => setSort('top')} />
          </PillRow>

          {posts.length === 0 ? (
            <Empty text="No posts yet." />
          ) : (
            posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                myUserId={data?.myUserId ?? null}
                threadId={thread.id}
                onChanged={(p) => setPatches((current) => ({ ...current, [p.id]: { ...post, ...p } }))}
                onReport={(type, id) => setReportTarget({ type, id })}
              />
            ))
          )}
        </>
      ) : null}
      <ReportSheet target={reportTarget} onClose={() => setReportTarget(null)} />
    </ScrollView>
  );
}
