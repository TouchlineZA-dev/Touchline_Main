import React, { useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';

import { SocialScreen } from '@/src/components/social/SocialScreen';
import { BackLink, Button, Empty, ErrorNote, InlineRefusal, Loading, social } from '@/src/components/social/ui';
import { useApi } from '@/src/lib/api/useApi';
import { Room, SocialApiError, socialApi } from '@/src/lib/social/api';
import { useSocialFeedback } from '@/src/lib/social/feedback';
import { Brand } from '@/src/theme/design';
import { InviteCode, phaseLabel } from '@/src/components/social/Rooms';

/** A fixture's public room and my private rooms; create a watch party or join one by code. */
export default function RoomsRoute() {
  return (
    <SocialScreen>
      <RoomsScreen />
    </SocialScreen>
  );
}

function RoomsScreen() {
  const { fixtureId, title } = useLocalSearchParams<{ fixtureId: string; title?: string }>();
  const { run, ensureCanWrite } = useSocialFeedback();
  const { data, error, loading, reload } = useApi(() => socialApi.rooms(Number(fixtureId)), [fixtureId]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [inline, setInline] = useState<SocialApiError | null>(null);
  const [created, setCreated] = useState<Room | null>(null);

  const open = (roomId: number) => router.push({ pathname: '/social/room', params: { roomId: String(roomId) } });

  const create = async () => {
    if (!(await ensureCanWrite())) return;
    setInline(null);
    const room = await run(() => socialApi.createRoom(Number(fixtureId), name.trim()), { onInline: setInline });
    if (room) {
      setName('');
      setCreated(room);
      reload();
    }
  };

  const join = async () => {
    if (!(await ensureCanWrite())) return;
    const room = await run(() => socialApi.joinRoom(code.trim()));
    if (room) open(room.id);
  };

  return (
    <ScrollView contentContainerStyle={social.scroll} keyboardShouldPersistTaps="handled">
      <BackLink label="Live" />
      <Text style={[social.pageTitle, { fontSize: 24 }]}>{title ?? 'Match rooms'}</Text>
      {error ? (
        <ErrorNote message={`Could not load rooms: ${error.message}`} onRetry={reload} />
      ) : loading && !data ? (
        <Loading label="Loading rooms…" />
      ) : !data || data.length === 0 ? (
        <Empty text="The public room opens when a signed-in fan visits. Sign in to open it." />
      ) : (
        data.map((room) => (
          <TouchableOpacity key={room.id} style={[social.card, social.row, { gap: 10 }]} onPress={() => open(room.id)}>
            <Ionicons name={room.kind === 'public' ? 'radio-outline' : 'people-outline'} size={22} color={Brand.greenText} />
            <View style={{ flex: 1 }}>
              <Text style={social.metaStrong}>{room.kind === 'public' ? 'Public room' : room.name}</Text>
              <Text style={social.meta}>{phaseLabel(room)}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Brand.muted} />
          </TouchableOpacity>
        ))
      )}

      <View style={social.card}>
        <Text style={[social.metaStrong, { marginBottom: 8 }]}>Watch party</Text>
        <View style={[social.row, { gap: 8 }]}>
          <TextInput value={name} onChangeText={setName} maxLength={60} placeholder="Room name" placeholderTextColor={Brand.muted} style={[social.input, { flex: 1 }]} />
          <Button label="Create" onPress={create} disabled={!name.trim()} />
        </View>
        <InlineRefusal error={inline} />
        {created ? <InviteCode room={created} /> : null}
        <View style={[social.row, { gap: 8, marginTop: 10 }]}>
          <TextInput value={code} onChangeText={setCode} autoCapitalize="characters" maxLength={12} placeholder="Invite code" placeholderTextColor={Brand.muted} style={[social.input, { flex: 1 }]} />
          <Button label="Join" ghost onPress={join} disabled={code.trim().length < 8} />
        </View>
      </View>
    </ScrollView>
  );
}
