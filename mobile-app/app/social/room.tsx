import React, { useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';

import { InviteCode, phaseLabel } from '@/src/components/social/Rooms';
import { ReportSheet, SocialScreen } from '@/src/components/social/SocialScreen';
import { BackLink, BlockedCollapse, Button, ConfirmSheet, Empty, InlineRefusal, Loading, Pill, PillRow, social, VerifiedTick } from '@/src/components/social/ui';
import { FeedItem, getSocialToken, ReportTarget, Room, RoomMember, RoomMessage, SocialApiError, socialApi } from '@/src/lib/social/api';
import { useSocialFeedback } from '@/src/lib/social/feedback';
import { relativeTime } from '@/src/lib/social/format';
import { LiveMode, LiveRoomClient } from '@/src/lib/social/live';
import { Brand, Fonts } from '@/src/theme/design';

export default function RoomRoute() {
  return (
    <SocialScreen>
      <RoomScreen />
    </SocialScreen>
  );
}

function RoomScreen() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  const { run, ensureCanWrite } = useSocialFeedback();
  const [room, setRoom] = useState<Room | null>(null);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [mode, setMode] = useState<LiveMode>('connecting');
  const [hidden, setHidden] = useState(false);
  const [view, setView] = useState<'chat' | 'feed'>('chat');
  const [body, setBody] = useState('');
  const [inline, setInline] = useState<SocialApiError | null>(null);
  const [reportTarget, setReportTarget] = useState<{ type: ReportTarget; id: number } | null>(null);
  const client = useRef<LiveRoomClient | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [myUserId, setMyUserId] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<'reset' | 'close' | 'leave' | { removeId: number } | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState('');
  const [renameInline, setRenameInline] = useState<SocialApiError | null>(null);
  const [members, setMembers] = useState<RoomMember[] | null>(null);

  useEffect(() => {
    getSocialToken()
      .then((t) => (t ? socialApi.me() : null))
      .then((me) => setMyUserId(me?.userId ?? null))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const live = new LiveRoomClient(Number(roomId), {
      onSnapshot: ({ room: r, messages: m, feed: f }) => {
        setRoom(r);
        setMessages([...m].reverse());
        setFeed(f);
      },
      onMessage: (m) => setMessages((current) => (current.some((x) => x.id === m.id) ? current : [...current, m])),
      onFeed: (item, score) => {
        setFeed((current) => (current.some((x) => x.id === item.id) ? current : [...current, item]));
        if (score) setRoom((r) => (r ? { ...r, score } : r));
      },
      onMessageHidden: (id) => setMessages((current) => current.map((m) => (m.id === id ? { ...m, isHidden: true, body: null } : m))),
      onRoomHidden: () => setHidden(true),
      onMessageRemoved: (id) => setMessages((current) => current.map((m) => (m.id === id ? { ...m, removed: true, body: null } : m))),
      onRoomUpdated: (u) => setRoom((r) => (r ? { ...r, name: u.name ?? r.name, closedAt: u.closed ? r.closedAt ?? new Date().toISOString() : r.closedAt, phase: u.closed ? 'closed' : r.phase } : r)),
      onMode: setMode,
    });
    client.current = live;
    void live.start();
    return () => {
      void live.stop();
    };
  }, [roomId]);

  const send = async () => {
    const live = client.current;
    if (!live || !(await ensureCanWrite())) return;
    setInline(null);
    const message = await run(() => live.send(body.trim()), { onInline: setInline });
    if (message) {
      setBody('');
      setMessages((current) => (current.some((x) => x.id === message.id) ? current : [...current, message]));
    }
  };

  const ordered = [...feed].sort((a, b) => a.id - b.id);
  const closed = !!room?.closedAt;

  const doConfirm = async () => {
    const action = confirm;
    setConfirm(null);
    if (!room || !action) return;
    if (action === 'reset') {
      const updated = await run(() => socialApi.resetInviteCode(room.id));
      if (updated) setRoom(updated);
    } else if (action === 'close') {
      const updated = await run(() => socialApi.closeRoom(room.id));
      if (updated) setRoom(updated);
    } else if (action === 'leave') {
      const ok = await run(() => socialApi.leaveRoom(room.id).then(() => true));
      if (ok) {
        if (router.canGoBack()) router.back();
        else router.replace('/fanzone');
      }
    } else {
      const before = messages;
      setMessages((current) => current.map((m) => (m.id === action.removeId ? { ...m, removed: true, body: null } : m)));
      const removed = await run(() => socialApi.removeMessage(room.id, action.removeId));
      if (!removed) setMessages(before);
    }
  };

  const rename = async () => {
    if (!room) return;
    setRenameInline(null);
    const updated = await run(() => socialApi.renameRoom(room.id, newName.trim()), { onInline: setRenameInline });
    if (updated) {
      setRoom(updated);
      setRenaming(false);
    }
  };

  const showMembers = async () => {
    if (!room) return;
    const list = await run(() => socialApi.roomMembers(room.id));
    if (list) setMembers(list);
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={scroll} contentContainerStyle={social.scroll} onContentSizeChange={() => view === 'chat' && scroll.current?.scrollToEnd({ animated: true })}>
        <BackLink label="Rooms" />
        {hidden ? (
          <Empty text="A moderator closed this room." />
        ) : !room ? (
          <Loading label="Opening room…" />
        ) : (
          <>
            <View style={social.card}>
              <View style={[social.row, { justifyContent: 'space-between' }]}>
                <Text style={[social.kindText]}>{room.kind === 'public' ? 'Public room' : room.name}</Text>
                <Text style={[social.meta, mode === 'realtime' && { color: Brand.greenText, fontFamily: Fonts.bodyBold }]}>
                  {mode === 'realtime' ? '● Live' : mode === 'polling' ? 'Updating every few seconds' : 'Connecting…'}
                </Text>
              </View>
              <View style={[social.row, { marginTop: 10, gap: 8 }]}>
                <Text style={[social.metaStrong, { flex: 1, fontSize: 14 }]} numberOfLines={1}>
                  {room.homeTeam}
                </Text>
                <Text style={{ fontFamily: Fonts.headingBold, fontSize: 18, color: Brand.greenText }}>
                  {room.score.home ?? '-'} : {room.score.away ?? '-'}
                </Text>
                <Text style={[social.metaStrong, { flex: 1, fontSize: 14, textAlign: 'right' }]} numberOfLines={1}>
                  {room.awayTeam}
                </Text>
              </View>
              <Text style={[social.meta, { textAlign: 'center', marginTop: 4 }]}>{phaseLabel(room)}</Text>
              {!closed ? <InviteCode room={room} /> : null}
              {room.kind === 'private' ? (
                <View style={[social.row, { flexWrap: 'wrap', gap: 8, marginTop: 10 }]}>
                  <Button label="Members" ghost onPress={() => void showMembers()} />
                  {room.isOwner && !closed ? (
                    <>
                      <Button
                        label="Rename"
                        ghost
                        onPress={() => {
                          setNewName(room.name ?? '');
                          setRenaming(true);
                        }}
                      />
                      <Button label="New code" ghost onPress={() => setConfirm('reset')} />
                      <Button label="Close room" ghost onPress={() => setConfirm('close')} />
                    </>
                  ) : null}
                  {!room.isOwner && room.isMember ? <Button label="Leave" ghost onPress={() => setConfirm('leave')} /> : null}
                </View>
              ) : null}
              {closed ? <Text style={[social.meta, { textAlign: 'center', marginTop: 8 }]}>The owner closed this room. You can still read it.</Text> : null}
            </View>

            <PillRow>
              <Pill label="Chat" active={view === 'chat'} onPress={() => setView('chat')} />
              <Pill label="Match feed" active={view === 'feed'} onPress={() => setView('feed')} />
            </PillRow>

            {view === 'feed' ? (
              ordered.length === 0 ? (
                <Empty text="The feed fills up with goals, cards and more once the match starts." />
              ) : (
                <View style={social.card}>
                  {ordered.map((item) => (
                    <View key={item.id} style={[social.row, { alignItems: 'flex-start', gap: 10, paddingVertical: 6 }]}>
                      <Text style={{ width: 36, fontFamily: Fonts.bodyBold, fontSize: 12, color: Brand.greenText }}>
                        {item.minute !== null ? `${item.minute}${item.extraMinute ? `+${item.extraMinute}` : ''}'` : ''}
                      </Text>
                      <Text style={[social.body, { flex: 1 }]}>{item.text}</Text>
                    </View>
                  ))}
                </View>
              )
            ) : messages.length === 0 ? (
              <Empty text="No messages yet." />
            ) : (
              messages.map((m) => {
                const bubble = (
                <View key={m.id} style={[social.card, { paddingVertical: 8 }]}>
                  <View style={[social.row, { justifyContent: 'space-between' }]}>
                    <View style={social.row}>
                      <Text style={social.metaStrong}>{m.author?.username ?? 'Fan'}</Text>
                      <VerifiedTick verified={m.verified} />
                    </View>
                    <View style={[social.row, { gap: 10 }]}>
                      <Text style={social.meta}>{relativeTime(m.createdAt)}</Text>
                      {!m.isHidden && !m.removed && myUserId !== null && m.author?.userId === myUserId ? (
                        <TouchableOpacity onPress={() => setConfirm({ removeId: m.id })} accessibilityLabel="Remove message" hitSlop={10}>
                          <Text style={social.meta}>Remove</Text>
                        </TouchableOpacity>
                      ) : null}
                      {!m.isHidden && !m.removed ? (
                        <TouchableOpacity onPress={() => setReportTarget({ type: 'room_message', id: m.id })} accessibilityLabel="Report message">
                          <Ionicons name="flag-outline" size={14} color={Brand.muted} />
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>
                  <Text style={[social.body, { marginTop: 2 }, (m.isHidden || m.removed) && { fontStyle: 'italic', color: Brand.muted }]}>
                    {m.isHidden ? 'Hidden by a moderator' : m.removed ? 'Removed by the author' : m.body}
                  </Text>
                </View>
                );
                return m.blockedAuthor && !m.removed ? <BlockedCollapse key={m.id}>{bubble}</BlockedCollapse> : bubble;
              })
            )}
          </>
        )}
      </ScrollView>

      {room && !hidden && view === 'chat' ? (
        <View style={{ paddingHorizontal: 18, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#E1E8E3', backgroundColor: '#FFFFFF' }}>
          <View style={[social.row, { gap: 8 }]}>
            <TextInput
              value={body}
              onChangeText={setBody}
              maxLength={500}
              editable={room.phase === 'open' && !closed}
              placeholder={room.phase === 'open' && !closed ? 'Say something…' : 'Chat is closed'}
              accessibilityLabel="Message"
              placeholderTextColor={Brand.muted}
              style={[social.input, { flex: 1 }]}
              onSubmitEditing={() => body.trim() && void send()}
              returnKeyType="send"
            />
            <TouchableOpacity
              onPress={send}
              disabled={!body.trim() || room.phase !== 'open' || closed}
              accessibilityLabel="Send"
              style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: Brand.green, alignItems: 'center', justifyContent: 'center', opacity: !body.trim() || room.phase !== 'open' ? 0.45 : 1 }}
            >
              <Ionicons name="send" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          <InlineRefusal error={inline} />
        </View>
      ) : null}
      <ReportSheet target={reportTarget} onClose={() => setReportTarget(null)} />
      <ConfirmSheet
        visible={confirm !== null}
        title={confirm === 'reset' ? 'Make a new invite code?' : confirm === 'close' ? 'Close this room for good?' : confirm === 'leave' ? 'Leave this room?' : 'Remove your message?'}
        body={
          confirm === 'reset'
            ? 'The old code stops working at once. Everyone already in the room stays.'
            : confirm === 'close'
              ? 'Nobody can send messages after this, and it can’t be reopened. Everything stays readable.'
              : confirm === 'leave'
                ? 'You can come back later with the invite code.'
                : 'Everyone will see “Removed by the author” instead. The signed record stays in the public ledger.'
        }
        confirmLabel={confirm === 'reset' ? 'New code' : confirm === 'close' ? 'Close room' : confirm === 'leave' ? 'Leave' : 'Remove'}
        destructive={confirm !== 'reset'}
        onConfirm={() => void doConfirm()}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmSheet visible={renaming} title="Rename room" body="Up to 60 characters." confirmLabel="Save" onConfirm={() => void rename()} onCancel={() => setRenaming(false)}>
        <TextInput value={newName} onChangeText={setNewName} maxLength={60} style={[social.input, { marginTop: 10 }]} accessibilityLabel="Room name" />
        <InlineRefusal error={renameInline} />
      </ConfirmSheet>
      <Modal visible={members !== null} transparent animationType="fade" onRequestClose={() => setMembers(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(17,17,17,0.45)', justifyContent: 'center', padding: 22 }}>
          <View style={[social.card, { padding: 18 }]}>
            <Text style={[social.title, { fontSize: 18, marginBottom: 8 }]}>Members</Text>
            <ScrollView style={{ maxHeight: 360 }}>
              {(members ?? []).map((mm) => (
                <View key={mm.userId} style={[social.row, { justifyContent: 'space-between', paddingVertical: 6 }]}>
                  <Text style={social.metaStrong}>{mm.username}</Text>
                  <Text style={social.meta}>{mm.isOwner ? 'Owner' : `Joined ${relativeTime(mm.joinedAt)}`}</Text>
                </View>
              ))}
            </ScrollView>
            <Button label="Close" onPress={() => setMembers(null)} style={{ marginTop: 10 }} />
          </View>
        </View>
      </Modal>
    </View>
  );
}
