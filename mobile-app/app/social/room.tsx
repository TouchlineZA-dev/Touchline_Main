import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';

import { InviteCode, phaseLabel } from '@/src/components/social/Rooms';
import { ReportSheet, SocialScreen } from '@/src/components/social/SocialScreen';
import { BackLink, Empty, InlineRefusal, Loading, Pill, PillRow, social, VerifiedTick } from '@/src/components/social/ui';
import { FeedItem, ReportTarget, Room, RoomMessage, SocialApiError } from '@/src/lib/social/api';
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
              <InviteCode room={room} />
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
              messages.map((m) => (
                <View key={m.id} style={[social.card, { paddingVertical: 8 }]}>
                  <View style={[social.row, { justifyContent: 'space-between' }]}>
                    <View style={social.row}>
                      <Text style={social.metaStrong}>{m.author?.username ?? 'Fan'}</Text>
                      <VerifiedTick verified={m.verified} />
                    </View>
                    <View style={[social.row, { gap: 10 }]}>
                      <Text style={social.meta}>{relativeTime(m.createdAt)}</Text>
                      {!m.isHidden ? (
                        <TouchableOpacity onPress={() => setReportTarget({ type: 'room_message', id: m.id })} accessibilityLabel="Report message">
                          <Ionicons name="flag-outline" size={14} color={Brand.muted} />
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>
                  <Text style={[social.body, { marginTop: 2 }, m.isHidden && { fontStyle: 'italic', color: Brand.muted }]}>
                    {m.isHidden ? 'Hidden by a moderator' : m.body}
                  </Text>
                </View>
              ))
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
              editable={room.phase === 'open'}
              placeholder={room.phase === 'open' ? 'Say something…' : 'Chat is closed'}
              placeholderTextColor={Brand.muted}
              style={[social.input, { flex: 1 }]}
              onSubmitEditing={() => body.trim() && void send()}
              returnKeyType="send"
            />
            <TouchableOpacity
              onPress={send}
              disabled={!body.trim() || room.phase !== 'open'}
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
    </View>
  );
}
