import React, { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import { Brand, Fonts, Shadow } from '@/src/theme/design';
import { useApi } from '@/src/lib/api/useApi';
import { EDIT_WINDOW_MS, Post, ReportTarget, Revision, SocialApiError, socialApi, ThreadKind } from '@/src/lib/social/api';
import { useSocialFeedback } from '@/src/lib/social/feedback';
import { relativeTime } from '@/src/lib/social/format';
import { Button, Empty, ErrorNote, InlineRefusal, Loading, Pill, PillRow, social, VerifiedTick } from './ui';

const KINDS: { key: ThreadKind | undefined; label: string }[] = [
  { key: undefined, label: 'All' },
  { key: 'match', label: 'Matches' },
  { key: 'team', label: 'Teams' },
  { key: 'player', label: 'Players' },
  { key: 'open', label: 'Open' },
];

/** Threads, newest activity first, with a filter and New. */
export function ThreadList() {
  const [kind, setKind] = useState<ThreadKind | undefined>(undefined);
  const { data, error, loading, reload } = useApi(() => socialApi.threads({ kind }), [kind]);

  return (
    <View>
      <View style={[social.row, { justifyContent: 'space-between', marginBottom: 4 }]}>
        <Text style={social.meta}>Newest activity first</Text>
        <TouchableOpacity onPress={() => router.push('/social/new-thread')} style={styles.newButton} accessibilityRole="button">
          <Ionicons name="add" size={16} color="#FFFFFF" />
          <Text style={styles.newText}>New</Text>
        </TouchableOpacity>
      </View>
      <PillRow style={{ marginTop: 8 }}>
        {KINDS.map((k) => (
          <Pill key={k.label} label={k.label} active={kind === k.key} onPress={() => setKind(k.key)} />
        ))}
      </PillRow>
      {error ? (
        <ErrorNote message={`Could not load threads: ${error.message}`} onRetry={reload} />
      ) : loading && !data ? (
        <Loading label="Loading threads…" />
      ) : !data || data.items.length === 0 ? (
        <Empty text="No threads here yet. Start one!" />
      ) : (
        data.items.map((thread) => (
          <TouchableOpacity key={thread.id} style={social.card} onPress={() => router.push({ pathname: '/social/thread', params: { id: String(thread.id) } })}>
            <View style={[social.row, { justifyContent: 'space-between' }]}>
              <View style={social.kind}>
                <Text style={social.kindText}>{thread.kind}</Text>
              </View>
              <Text style={social.meta}>{relativeTime(thread.lastPostAt ?? thread.createdAt)}</Text>
            </View>
            <View style={[social.row, { marginTop: 8 }]}>
              <Text style={[social.title, { flexShrink: 1 }]} numberOfLines={2}>
                {thread.isHidden ? 'Hidden by a moderator' : thread.title}
              </Text>
              <VerifiedTick verified={thread.verified} />
            </View>
            <Text style={[social.meta, { marginTop: 4 }]}>
              {thread.postCount} {thread.postCount === 1 ? 'post' : 'posts'}
              {thread.createdBy ? ` · by ${thread.createdBy.username}` : ''}
            </Text>
          </TouchableOpacity>
        ))
      )}
    </View>
  );
}

/** One post: upvote, one level of replies, edit within 15 minutes with history, Report. */
export function PostCard({
  post,
  myUserId,
  threadId,
  onChanged,
  onReport,
  isReply = false,
}: {
  post: Post;
  myUserId: number | null;
  threadId: number;
  onChanged: (post: Post) => void;
  onReport: (type: ReportTarget, id: number) => void;
  isReply?: boolean;
}) {
  const { run, ensureCanWrite } = useSocialFeedback();
  const [editing, setEditing] = useState(false);
  const [editBody, setEditBody] = useState(post.body ?? '');
  const [editInline, setEditInline] = useState<SocialApiError | null>(null);
  const [replies, setReplies] = useState<Post[] | null>(null);
  const [replying, setReplying] = useState(false);
  const [replyBody, setReplyBody] = useState('');
  const [replyInline, setReplyInline] = useState<SocialApiError | null>(null);
  const [revisions, setRevisions] = useState<Revision[] | null>(null);
  const [busy, setBusy] = useState(false);

  const mine = myUserId !== null && post.author?.userId === myUserId;
  // Read the clock when the fan taps Edit, not while rendering.
  const [canEditAtOpen] = useState(() => Date.now() - Date.parse(post.createdAt) < EDIT_WINDOW_MS);
  const canEdit = mine && !post.isHidden && post.kind !== 'call' && canEditAtOpen;

  if (post.isHidden) {
    return (
      <View style={[styles.hidden, isReply && styles.reply]}>
        <Text style={[social.meta, { fontStyle: 'italic' }]}>Hidden by a moderator</Text>
      </View>
    );
  }

  const vote = async () => {
    if (!(await ensureCanWrite())) return;
    const result = await run(() => socialApi.vote(post.id, !post.upvotedByMe));
    if (result) onChanged({ ...post, upvotes: result.upvotes, upvotedByMe: result.upvotedByMe });
  };

  const saveEdit = async () => {
    setBusy(true);
    setEditInline(null);
    const updated = await run(() => socialApi.editPost(post.id, editBody.trim()), { onInline: setEditInline });
    setBusy(false);
    if (updated) {
      onChanged(updated);
      setEditing(false);
    }
  };

  const toggleReplies = async () => {
    if (replies) {
      setReplies(null);
      return;
    }
    const result = await run(() => socialApi.replies(post.id));
    if (result) setReplies(result.items);
  };

  const sendReply = async () => {
    if (!(await ensureCanWrite())) return;
    setBusy(true);
    setReplyInline(null);
    const reply = await run(() => socialApi.createPost(threadId, replyBody.trim(), post.id), { onInline: setReplyInline });
    setBusy(false);
    if (reply) {
      setReplyBody('');
      setReplying(false);
      setReplies((current) => [...(current ?? []), reply]);
      onChanged({ ...post, replyCount: post.replyCount + 1 });
    }
  };

  const showRevisions = async () => {
    const result = await run(() => socialApi.revisions(post.id));
    if (result) setRevisions(result);
  };

  return (
    <View style={[social.card, isReply && styles.reply]}>
      <View style={[social.row, { justifyContent: 'space-between' }]}>
        <View style={social.row}>
          <Text style={social.metaStrong}>{post.author?.username ?? 'Fan'}</Text>
          <VerifiedTick verified={post.verified} />
        </View>
        <View style={social.row}>
          <Text style={social.meta}>{relativeTime(post.createdAt)}</Text>
          {post.editedAt ? (
            <TouchableOpacity onPress={showRevisions} accessibilityRole="button">
              <Text style={[social.meta, { textDecorationLine: 'underline' }]}> · edited</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {post.call ? (
        <View style={styles.call}>
          <Text style={[social.metaStrong, { color: Brand.greenText }]}>Call · {post.call.description}</Text>
          <Text style={social.meta}>
            {post.call.confidence}% confident · {post.call.agreeCount} agree · {post.call.disagreeCount} disagree · {post.call.status}
          </Text>
        </View>
      ) : null}

      {editing ? (
        <View style={{ marginTop: 8 }}>
          <TextInput value={editBody} onChangeText={setEditBody} multiline maxLength={4000} style={[social.input, social.multiline]} />
          <InlineRefusal error={editInline} />
          <View style={[social.row, { justifyContent: 'flex-end', gap: 8, marginTop: 8 }]}>
            <Button label="Cancel" ghost onPress={() => setEditing(false)} />
            <Button label="Save" onPress={saveEdit} disabled={!editBody.trim() || busy} />
          </View>
        </View>
      ) : post.body ? (
        <Text style={[social.body, { marginTop: 8 }]}>{post.body}</Text>
      ) : null}

      <View style={[social.row, { gap: 16, marginTop: 8, flexWrap: 'wrap' }]}>
        <TouchableOpacity style={social.action} onPress={vote} accessibilityLabel="Upvote">
          <Ionicons name={post.upvotedByMe ? 'arrow-up-circle' : 'arrow-up-circle-outline'} size={18} color={post.upvotedByMe ? Brand.green : Brand.inkSoft} />
          <Text style={[social.actionText, post.upvotedByMe && { color: Brand.greenText }]}>{post.upvotes}</Text>
        </TouchableOpacity>
        {!isReply ? (
          <TouchableOpacity style={social.action} onPress={toggleReplies}>
            <Ionicons name="chatbubble-outline" size={15} color={Brand.inkSoft} />
            <Text style={social.actionText}>{post.replyCount > 0 ? `${post.replyCount} ${post.replyCount === 1 ? 'reply' : 'replies'}` : 'Replies'}</Text>
          </TouchableOpacity>
        ) : null}
        {!isReply ? (
          <TouchableOpacity style={social.action} onPress={() => setReplying((v) => !v)}>
            <Text style={social.actionText}>Reply</Text>
          </TouchableOpacity>
        ) : null}
        {canEdit && !editing ? (
          <TouchableOpacity style={social.action} onPress={() => setEditing(true)}>
            <Ionicons name="create-outline" size={15} color={Brand.inkSoft} />
            <Text style={social.actionText}>Edit</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={[social.action, { marginLeft: 'auto' }]} onPress={() => onReport('post', post.id)} accessibilityLabel="Report">
          <Ionicons name="flag-outline" size={15} color={Brand.inkSoft} />
          <Text style={social.actionText}>Report</Text>
        </TouchableOpacity>
      </View>

      {replying ? (
        <View style={{ marginTop: 8 }}>
          <TextInput value={replyBody} onChangeText={setReplyBody} multiline maxLength={4000} placeholder={`Reply to ${post.author?.username ?? 'this post'}`} placeholderTextColor={Brand.muted} style={[social.input, { minHeight: 60 }]} />
          <InlineRefusal error={replyInline} />
          <Button label="Reply" onPress={sendReply} disabled={!replyBody.trim() || busy} style={{ alignSelf: 'flex-end', marginTop: 8 }} />
        </View>
      ) : null}

      {replies?.map((reply) => (
        <PostCard
          key={reply.id}
          post={reply}
          myUserId={myUserId}
          threadId={threadId}
          isReply
          onChanged={(p) => setReplies((current) => (current ?? []).map((r) => (r.id === p.id ? { ...r, ...p } : r)))}
          onReport={onReport}
        />
      ))}

      <Modal visible={revisions !== null} transparent animationType="fade" onRequestClose={() => setRevisions(null)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Edit history</Text>
            <ScrollView style={{ maxHeight: 360 }}>
              {(revisions ?? []).map((r) => (
                <View key={r.revisionNo} style={styles.revision}>
                  <Text style={social.meta}>
                    {r.revisionNo === 0 ? 'Original' : `Edit ${r.revisionNo}`} · {relativeTime(r.createdAt)}
                  </Text>
                  <Text style={[social.body, { marginTop: 4 }]}>{r.isHidden ? 'Hidden by a moderator' : r.body}</Text>
                </View>
              ))}
            </ScrollView>
            <Button label="Close" onPress={() => setRevisions(null)} style={{ marginTop: 12 }} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  newButton: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: Brand.green, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  newText: { fontFamily: Fonts.bodySemi, fontSize: 13, color: '#FFFFFF' },
  hidden: { borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: '#D6E6DC', padding: 12, marginBottom: 10 },
  reply: { marginLeft: 18, marginTop: 8, marginBottom: 0, backgroundColor: '#F7FAF8', shadowOpacity: 0, elevation: 0 },
  call: { marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: '#F2F8F4' },
  backdrop: { flex: 1, backgroundColor: 'rgba(17,17,17,0.45)', justifyContent: 'center', padding: 22 },
  sheet: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18, ...Shadow },
  sheetTitle: { fontFamily: Fonts.headingBold, fontSize: 20, color: Brand.ink, marginBottom: 8 },
  revision: { borderWidth: 1, borderColor: '#E3E3E3', borderRadius: 10, padding: 10, marginBottom: 8 },
});
