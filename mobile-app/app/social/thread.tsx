import React, { useState } from 'react';
import { ScrollView, Share, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';

import { Discussion } from '@/src/components/social/Discussion';
import { ReportSheet, SocialScreen } from '@/src/components/social/SocialScreen';
import { BackLink, social, VerifiedTick } from '@/src/components/social/ui';
import { ReportTarget } from '@/src/lib/social/api';
import { appLink } from '@/src/lib/social/helpers';
import { Brand } from '@/src/theme/design';

/**
 * A thread by id, or a match's (fixtureId) or team's (teamId) thread, opened from "Discuss". Deep link:
 * touchlinesa://social/thread?id=12 (a shared post adds &post=345).
 */
export default function ThreadRoute() {
  return (
    <SocialScreen>
      <ThreadScreen />
    </SocialScreen>
  );
}

function ThreadScreen() {
  const params = useLocalSearchParams<{ id?: string; fixtureId?: string; teamId?: string }>();
  const [reportTarget, setReportTarget] = useState<{ type: ReportTarget; id: number } | null>(null);
  const source = params.id ? { threadId: Number(params.id) } : params.fixtureId ? { fixtureId: Number(params.fixtureId) } : { teamId: Number(params.teamId) };

  return (
    <ScrollView contentContainerStyle={social.scroll} keyboardShouldPersistTaps="handled">
      <BackLink label="Back" />
      <Discussion
        source={source}
        header={(thread) => (
          <View style={social.card}>
            <View style={social.kind}>
              <Text style={social.kindText}>{thread.kind}</Text>
            </View>
            <View style={[social.row, { marginTop: 8 }]}>
              <Text style={[social.title, { fontSize: 18, flexShrink: 1 }]}>{thread.isHidden ? 'Hidden by a moderator' : thread.title}</Text>
              <VerifiedTick verified={thread.verified} record={{ type: 'thread', id: thread.id }} />
            </View>
            <View style={[social.row, { justifyContent: 'space-between', marginTop: 8 }]}>
              <Text style={social.meta}>{thread.postCount} posts</Text>
              <View style={[social.row, { gap: 14 }]}>
                <TouchableOpacity
                  style={[social.action, { minHeight: 44 }]}
                  onPress={() => Share.share({ message: `${thread.title ?? 'A Fan Zone thread'}: ${appLink(`thread?id=${thread.id}`)}` }).catch(() => undefined)}
                  accessibilityLabel="Share thread"
                >
                  <Ionicons name="share-social-outline" size={15} color={Brand.inkSoft} />
                  <Text style={social.actionText}>Share</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[social.action, { minHeight: 44 }]} onPress={() => setReportTarget({ type: 'thread', id: thread.id })} accessibilityLabel="Report thread">
                  <Ionicons name="flag-outline" size={15} color={Brand.inkSoft} />
                  <Text style={social.actionText}>Report</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      />
      <ReportSheet target={reportTarget} onClose={() => setReportTarget(null)} />
    </ScrollView>
  );
}
