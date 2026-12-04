import React from 'react';
import { Share, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Room } from '@/src/lib/social/api';
import { Brand, Fonts } from '@/src/theme/design';
import { appLink } from '@/src/lib/social/helpers';
import { social } from './ui';

export function phaseLabel(room: Room): string {
  if (room.phase === 'open') return 'Chat is open';
  if (room.phase === 'not_open') {
    const opens = room.opensAt ? new Date(room.opensAt).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : 'before kickoff';
    return `Chat opens ${opens}`;
  }
  return 'Chat has closed';
}

export async function shareInvite(room: Room) {
  await Share.share({ message: `Join my Touchline watch party "${room.name}" with code ${room.inviteCode}: ${appLink(`join?code=${room.inviteCode}`)}` });
}

export function InviteCode({ room }: { room: Room }) {
  if (!room.inviteCode) return null;
  return (
    <View style={[social.row, { justifyContent: 'space-between', marginTop: 10, padding: 10, borderRadius: 10, backgroundColor: '#F2F8F4' }]}>
      <View>
        <Text style={social.meta}>Invite code</Text>
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 20, letterSpacing: 3, color: Brand.greenText }} selectable>
          {room.inviteCode}
        </Text>
      </View>
      <TouchableOpacity onPress={() => void shareInvite(room)} style={[social.row, { gap: 4, padding: 8 }]} accessibilityLabel="Share invite code">
        <Ionicons name="share-social-outline" size={20} color={Brand.greenText} />
        <Text style={[social.metaStrong, { color: Brand.greenText }]}>Share</Text>
      </TouchableOpacity>
    </View>
  );
}
