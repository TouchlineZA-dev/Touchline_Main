import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import { useApi } from '@/src/lib/api/useApi';
import { getSocialToken, Post, ReportTarget, SocialApiError, socialApi, Thread } from '@/src/lib/social/api';
import { useSocialFeedback } from '@/src/lib/social/feedback';
import { Brand } from '@/src/theme/design';
import { ReportSheet } from './SocialScreen';
import { PostCard } from './Threads';
import { Button, CharCount, Empty, ErrorNote, InlineRefusal, Pill, PillRow, Skeleton, social } from './ui';

export type DiscussionSource = { threadId: number } | { fixtureId: number } | { teamId: number };

async function load(source: DiscussionSource, sort: 'new' | 'top') {
  const thread: Thread =
    'threadId' in source
      ? await socialApi.thread(source.threadId)
      : 'fixtureId' in source
        ? await socialApi.fixtureThread(source.fixtureId)
        : await socialApi.teamThread(source.teamId);
  const first = await socialApi.posts(thread.id, sort);
  const me = (await getSocialToken()) ? await socialApi.me().catch(() => null) : null;
  return { thread, posts: first.items, hasMore: first.hasMore, myUserId: me?.userId ?? null };
}

/**
 * A thread's discussion: the write box (with a counter), Top/New, posts with inline Calls, load more. Used by the thread
 * screen and under a match. `header` renders above the write box (the thread card); `composerExtra` inside it.
 */
export function Discussion({
  source,
  header,
  composerExtra,
}: {
  source: DiscussionSource;
  header?: (thread: Thread) => React.ReactNode;
  composerExtra?: React.ReactNode;
}) {
  const { run, ensureCanWrite } = useSocialFeedback();
  const [sort, setSort] = useState<'new' | 'top'>('new');
  const key = JSON.stringify(source);
  const { data, error, loading, reload } = useApi(() => load(source, sort), [key, sort]);
  const [added, setAdded] = useState<Post[]>([]);
  const [more, setMore] = useState<{ items: Post[]; page: number; hasMore: boolean | null }>({ items: [], page: 1, hasMore: null });
  const [patches, setPatches] = useState<Record<number, Post>>({});
  const [body, setBody] = useState('');
  const [inline, setInline] = useState<SocialApiError | null>(null);
  const [sending, setSending] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ type: ReportTarget; id: number } | null>(null);

  const thread = data?.thread ?? null;
  const base = [...(data?.posts ?? []), ...more.items];
  const posts = [...added, ...base.filter((p) => !added.some((a) => a.id === p.id))].map((p) => patches[p.id] ?? p);
  const hasMore = more.hasMore ?? data?.hasMore ?? false;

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

  const loadMore = async () => {
    if (!thread) return;
    const next = await run(() => socialApi.posts(thread.id, sort, more.page + 1));
    if (next) setMore((m) => ({ items: [...m.items, ...next.items], page: m.page + 1, hasMore: next.hasMore }));
  };

  const notOpenedYet = error instanceof SocialApiError && error.code === 'thread_not_found' && !('threadId' in source);

  if (error) return <ErrorNote message={notOpenedYet ? 'No one has started this discussion yet. Sign in and be the first!' : error.message} onRetry={reload} />;
  if (loading && !data) return <Skeleton rows={3} />;
  if (!thread) return null;

  return (
    <View>
      {header?.(thread)}
      <View style={social.card}>
        {composerExtra}
        <TextInput
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={4000}
          placeholder="Add your take"
          placeholderTextColor={Brand.muted}
          style={[social.input, social.multiline]}
          accessibilityLabel="Your take"
        />
        <CharCount value={body} max={4000} />
        <InlineRefusal error={inline} />
        <Button label={sending ? 'Posting…' : 'Post'} onPress={submit} disabled={!body.trim() || sending || thread.isHidden} style={{ alignSelf: 'flex-end', marginTop: 8 }} />
      </View>

      <PillRow>
        <Pill label="New" active={sort === 'new'} onPress={() => setSort('new')} />
        <Pill label="Top" active={sort === 'top'} onPress={() => setSort('top')} />
      </PillRow>

      {posts.length === 0 ? (
        <Empty text="No posts yet. Be the first to share your take." />
      ) : (
        posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            myUserId={data?.myUserId ?? null}
            threadId={thread.id}
            onChanged={(p) => setPatches((current) => ({ ...current, [p.id]: { ...post, ...p } }))}
            onReport={(type, id) => setReportTarget({ type, id })}
            onOpenUser={(userId) => router.push({ pathname: '/social/user', params: { userId: String(userId) } })}
          />
        ))
      )}
      {hasMore ? <Button label="Load more" ghost onPress={loadMore} /> : null}
      {thread.postCount > 0 && posts.length > 0 ? <Text style={[social.meta, { textAlign: 'center', marginTop: 8 }]}>{thread.postCount} posts</Text> : null}
      <ReportSheet target={reportTarget} onClose={() => setReportTarget(null)} />
    </View>
  );
}
