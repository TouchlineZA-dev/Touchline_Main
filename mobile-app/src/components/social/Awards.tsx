import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import { Motw, recentGameweekIds, socialApi } from '@/src/lib/social/api';
import { useSocialFeedback } from '@/src/lib/social/feedback';
import { timeLeft } from '@/src/lib/social/helpers';
import { Brand, Fonts } from '@/src/theme/design';
import { CandidateRow } from './Match';
import { social, VerifiedTick } from './ui';

/** Fan Zone home: Touchline Man of the Weekend, shown while a round's vote is open (or just closed). */
export function MotwCard() {
  const { run, ensureCanWrite } = useSocialFeedback();
  const [motw, setMotw] = useState<Motw | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    void recentGameweekIds().then(async (ids) => {
      for (const id of ids) {
        try {
          const m = await socialApi.motw(id);
          if (active && m.available && (m.open || m.result)) {
            setMotw(m);
            return;
          }
        } catch {
          // Not live on this API yet, or no such round: no card.
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (!motw) return null;
  const vote = async (playerId: number) => {
    if (!motw.open || !(await ensureCanWrite())) return;
    const before = motw;
    setMotw({ ...motw, myVote: playerId });
    const updated = await run(() => socialApi.voteMotw(motw.gameweekId, playerId));
    setMotw(updated ?? before);
  };
  const winners = new Set(motw.result?.winners.map((w) => w.playerId) ?? []);

  return (
    <View style={social.card}>
      <View style={[social.row, { justifyContent: 'space-between' }]}>
        <View style={[social.row, { gap: 6, flexShrink: 1 }]}>
          <Ionicons name="trophy" size={16} color="#D97706" />
          <Text style={[social.title, { fontSize: 14, flexShrink: 1 }]} numberOfLines={1}>
            Man of the Weekend{motw.gameweekName ? ` · ${motw.gameweekName}` : ''}
          </Text>
        </View>
        <TouchableOpacity onPress={() => router.push('/social/awards')} style={{ minHeight: 44, justifyContent: 'center' }} accessibilityRole="link">
          <Text style={{ fontFamily: Fonts.bodySemi, fontSize: 12, color: Brand.greenText }}>Hall of Fame ›</Text>
        </TouchableOpacity>
      </View>
      <Text style={[social.meta, { marginBottom: 8 }]}>{motw.result ? 'Voting has closed.' : `This round’s Man of the Match winners · ${timeLeft(motw.closesAt, now)}`}</Text>
      {motw.candidates.map((c) => (
        <CandidateRow key={c.playerId} player={c} selected={motw.myVote === c.playerId} winner={winners.has(c.playerId)} showResults={motw.showResults} disabled={!motw.open} onPress={() => void vote(c.playerId)} />
      ))}
      {motw.result ? <VerifiedTick verified record={{ type: 'motw_result', id: motw.result.resultId }} /> : null}
    </View>
  );
}
